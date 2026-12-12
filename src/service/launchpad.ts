// src/service/launchpad.ts
// Launchpad tokens (Uniswap v4 direct pools created by HexLauncher) and swaps through HexV4Router.

import { useEffect, useState } from "react";
import { ethers } from "ethers";
import type { Chain } from "../config/chain";

export type PoolKeyTuple = [string, string, number, number, string];

export type TokenMeta = {
    image?: string;
    description?: string;
    website?: string;
    twitter?: string;
};

export type LaunchedToken = {
    /** Unique id used by the swap UI: SYMBOL·abcd (last 4 hex of the address). Never just the symbol. */
    id: string;
    symbol: string;
    name: string;
    address: string;
    decimals: number;
    creator: string;
    key: PoolKeyTuple;
    supply: number;
    meta: TokenMeta;
    antiSniper: boolean;
    /** unix seconds (from the hook config), 0 if unknown */
    launchedAt: number;
    /** seconds the high anti-sniper fee lasts */
    sniperDuration: number;
    /** swap fee in hundredths of a bip: base, and the anti-sniper starting fee */
    baseFee: number;
    startFee: number;
    /** locked position: liquidity and tick range (the pool starts at tickUpper) */
    liquidity: number;
    tickLower: number;
    tickUpper: number;
    /** market cap in native coin units, from the live pool price */
    marketCap: number;
    /** price of 1 token in native coin units */
    priceNative: number;
    /** position in the launcher list (higher = newer) */
    index: number;
    /** marked Official by HEX (listed in chain.launchpad.official) */
    official: boolean;
};

const LAUNCHER_ABI = [
    "function protocolFeeBps() view returns (uint16)",
    "function launch(string name, string symbol, uint256 supply, string imageURI, int24 startTick, bool antiSniper) returns (address tokenAddr)",
    "function collectFees(address token)",
    "event Launched(address indexed token, address indexed creator, string name, string symbol, uint256 supply, int24 startTick, bool antiSniper)",
    "function allTokensLength() view returns (uint256)",
    "function allTokens(uint256) view returns (address)",
    "function launches(address) view returns (address creator, tuple(address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, int24 tickLower, int24 tickUpper, uint128 liquidity)"
];

const ROUTER_ABI = [
    "function quote(tuple(address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, bool buyToken, uint256 amountIn) returns (uint256 out)",
    "function buy(tuple(address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, uint256 minOut, uint256 deadline, address to) payable returns (uint256 out)",
    "function sell(tuple(address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks) key, uint256 amountIn, uint256 minOut, uint256 deadline, address to) returns (uint256 out)"
];

const TOKEN_ABI = [
    "function symbol() view returns (string)",
    "function name() view returns (string)",
    "function decimals() view returns (uint8)",
    "function totalSupply() view returns (uint256)",
    "function imageURI() view returns (string)"
];

const POOL_MANAGER_ABI = ["function extsload(bytes32 slot) view returns (bytes32)"];
const HOOK_ABI = [
    "function config(bytes32 poolId) view returns (bool registered, bool antiSniper, uint24 baseFee, uint24 startFee, uint32 duration, uint40 startTime)"
];

const POOLS_SLOT = 6; // PoolManager `_pools` mapping slot (Uniswap v4-core)
const MAX_TOKENS = 100; // newest N launches

export function isLaunchId(id: string): boolean {
    return id.includes("·");
}

// The id (SYMBOL·abcd) is only used internally to tell tokens apart. The UI shows the plain symbol;
// tokens HEX lists as Official are flagged so the UI can mark them.
const images = new Map<string, string>();
const officialIds = new Set<string>();

export function tokenLabel(id: string): string {
    const i = id.indexOf("·");
    return i === -1 ? id : id.slice(0, i);
}

export function tokenIsOfficial(id: string): boolean {
    return officialIds.has(id);
}

export function tokenImage(id: string): string | undefined {
    return images.get(id);
}

function clean(text: string, max: number): string {
    // launches are permissionless: strip control / bidi characters and cap the length
    return text
        .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, "")
        .trim()
        .slice(0, max);
}

// ------------------------------------------------------------
// metadata stored on-chain in LaunchToken.imageURI
// ------------------------------------------------------------

const DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const META_PREFIX = "data:application/json;base64,";

function safeImage(v: unknown): string | undefined {
    if (typeof v !== "string") return undefined;
    if (v.length <= 24_000 && DATA_IMAGE.test(v)) return v;
    if (/^https:\/\/\S{1,300}$/.test(v)) return v;
    if (/^ipfs:\/\/\S{1,200}$/.test(v)) return "https://ipfs.io/ipfs/" + v.slice(7);
    return undefined;
}

function safeLink(v: unknown): string | undefined {
    return typeof v === "string" && /^https:\/\/\S{1,200}$/.test(v) ? v : undefined;
}

export function encodeMeta(meta: TokenMeta): string {
    const clean: Record<string, string | number> = { v: 1 };
    if (meta.image) clean.image = meta.image;
    if (meta.description) clean.description = meta.description;
    if (meta.website) clean.website = meta.website;
    if (meta.twitter) clean.twitter = meta.twitter;
    if (Object.keys(clean).length === 1) return "";
    const json = JSON.stringify(clean);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return META_PREFIX + btoa(bin);
}

export function parseMeta(uri: string): TokenMeta {
    try {
        if (!uri) return {};
        if (uri.startsWith(META_PREFIX)) {
            const bin = atob(uri.slice(META_PREFIX.length));
            const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
            const j = JSON.parse(new TextDecoder().decode(bytes));
            return {
                image: safeImage(j.image),
                description:
                    typeof j.description === "string" ? clean(j.description, 600) : undefined,
                website: safeLink(j.website),
                twitter: safeLink(j.twitter)
            };
        }
        const img = safeImage(uri);
        return img ? { image: img } : {};
    } catch {
        return {};
    }
}

// ------------------------------------------------------------
// contracts
// ------------------------------------------------------------

export function getLauncher(
    signerOrProvider: ethers.Signer | ethers.Provider,
    launcherAddress: string
) {
    return new ethers.Contract(launcherAddress, LAUNCHER_ABI, signerOrProvider);
}

export function getV4Router(
    signerOrProvider: ethers.Signer | ethers.Provider,
    routerAddress: string
) {
    return new ethers.Contract(routerAddress, ROUTER_ABI, signerOrProvider);
}

// ------------------------------------------------------------
// token list
// ------------------------------------------------------------

type StaticInfo = Omit<LaunchedToken, "marketCap" | "priceNative" | "index" | "official">;

const staticCache = new Map<string, StaticInfo>(); // immutable data, keyed by token address
const listCache = new Map<string, { at: number; list: LaunchedToken[] }>();

export async function fetchLaunchedTokens(
    provider: ethers.Provider,
    chain: Chain,
    force = false
): Promise<LaunchedToken[]> {
    const lp = chain.launchpad;
    if (!lp || !ethers.isAddress(lp.launcher)) return [];

    const cacheKey = `${chain.chainId}:${lp.launcher}`;
    const hit = listCache.get(cacheKey);
    if (!force && hit && Date.now() - hit.at < 20_000) return hit.list;

    const launcher = new ethers.Contract(lp.launcher, LAUNCHER_ABI, provider);
    const pm = new ethers.Contract(lp.poolManager, POOL_MANAGER_ABI, provider);
    const hook = new ethers.Contract(lp.hook, HOOK_ABI, provider);
    const abi = ethers.AbiCoder.defaultAbiCoder();
    const officialSet = new Set((lp.official ?? []).map((a) => a.toLowerCase()));

    const total = Number(await launcher.allTokensLength());
    const from = Math.max(0, total - MAX_TOKENS);

    const indexes: number[] = [];
    for (let i = total - 1; i >= from; i--) indexes.push(i);

    const items = await Promise.all(
        indexes.map(async (i): Promise<LaunchedToken | null> => {
            try {
                const addr: string = await launcher.allTokens(i);
                const poolKeyId = (k: PoolKeyTuple) =>
                    ethers.keccak256(
                        abi.encode(["address", "address", "uint24", "int24", "address"], k)
                    );

                let base = staticCache.get(addr.toLowerCase());

                if (!base) {
                    const t = new ethers.Contract(addr, TOKEN_ABI, provider);
                    const info = await launcher.launches(addr);
                    const key: PoolKeyTuple = [
                        info.key.currency0,
                        info.key.currency1,
                        Number(info.key.fee),
                        Number(info.key.tickSpacing),
                        info.key.hooks
                    ];
                    const [symbol, name, decimals, supply, uri, cfg] = await Promise.all([
                        t.symbol(),
                        t.name(),
                        t.decimals(),
                        t.totalSupply(),
                        t.imageURI().catch(() => ""),
                        hook.config(poolKeyId(key)).catch(() => null)
                    ]);
                    const sym = clean(String(symbol), 16) || "TOKEN";
                    base = {
                        id: `${sym}·${addr.slice(-4).toLowerCase()}`,
                        symbol: sym,
                        name: clean(String(name), 48) || sym,
                        address: addr,
                        decimals: Number(decimals),
                        creator: info.creator,
                        key,
                        supply: Number(ethers.formatUnits(supply, Number(decimals))),
                        meta: parseMeta(String(uri)),
                        antiSniper: cfg ? Boolean(cfg.antiSniper) : false,
                        launchedAt: cfg ? Number(cfg.startTime) : 0,
                        sniperDuration: cfg ? Number(cfg.duration) : 0,
                        baseFee: cfg ? Number(cfg.baseFee) : 10000,
                        startFee: cfg ? Number(cfg.startFee) : 10000,
                        liquidity: Number(info.liquidity),
                        tickLower: Number(info.tickLower),
                        tickUpper: Number(info.tickUpper)
                    };
                    staticCache.set(addr.toLowerCase(), base);
                }

                // live pool price: slot0 of the pool in the PoolManager (sqrtPriceX96 = low 160 bits)
                let marketCap = 0;
                let priceNative = 0;
                try {
                    const poolId = poolKeyId(base.key);
                    const slot = ethers.keccak256(
                        abi.encode(["bytes32", "uint256"], [poolId, POOLS_SLOT])
                    );
                    const raw = BigInt(await pm.extsload(slot));
                    const sqrt = raw & ((1n << 160n) - 1n);
                    if (sqrt > 0n) {
                        const tokensPerNative = (Number(sqrt) / 2 ** 96) ** 2;
                        priceNative = 1 / tokensPerNative;
                        marketCap = base.supply * priceNative;
                    }
                } catch { /* leave zeros */ }

                const official = officialSet.has(addr.toLowerCase());
                if (official) officialIds.add(base.id);
                else officialIds.delete(base.id);
                if (base.meta.image) images.set(base.id, base.meta.image);

                return { ...base, marketCap, priceNative, index: i, official };
            } catch {
                return null;
            }
        })
    );

    const list = items.filter((x): x is LaunchedToken => x !== null);
    listCache.set(cacheKey, { at: Date.now(), list });
    return list;
}

export function useLaunchedTokens(
    chain: Chain | undefined,
    provider: ethers.Provider | null | undefined
): LaunchedToken[] {
    const [list, setList] = useState<LaunchedToken[]>([]);

    useEffect(() => {
        let off = false;
        setList([]);
        if (!chain?.launchpad || !provider) return;

        const load = () =>
            fetchLaunchedTokens(provider, chain)
                .then((l) => { if (!off) setList(l); })
                .catch(() => {});

        load();
        const t = setInterval(load, 30_000);
        return () => { off = true; clearInterval(t); };
    }, [chain?.key, provider]);

    return list;
}

// ------------------------------------------------------------
// token detail: pool reserves, live fee, trade history
// ------------------------------------------------------------

export function poolIdOf(key: PoolKeyTuple): string {
    return ethers.keccak256(
        ethers.AbiCoder.defaultAbiCoder().encode(
            ["address", "address", "uint24", "int24", "address"],
            key
        )
    );
}

/** Fee currently charged by the hook, in hundredths of a bip (1_000_000 = 100%). */
export function currentFeeOf(t: LaunchedToken, nowSec = Date.now() / 1000): number {
    if (!t.antiSniper || !t.launchedAt || t.sniperDuration <= 0) return t.baseFee;
    const elapsed = nowSec - t.launchedAt;
    if (elapsed >= t.sniperDuration) return t.baseFee;
    return t.startFee - ((t.startFee - t.baseFee) * Math.max(0, elapsed)) / t.sniperDuration;
}

/** Reserves of the single locked position at the given price. Native coin and tokens, human units. */
export function poolReserves(t: LaunchedToken): { native: number; token: number } {
    if (!(t.priceNative > 0) || !(t.liquidity > 0)) return { native: 0, token: 0 };
    const sqrtP = Math.sqrt(1 / t.priceNative); // sqrt(tokens per native)
    const sqrtPa = Math.pow(1.0001, t.tickLower / 2);
    const sqrtPb = Math.pow(1.0001, t.tickUpper / 2);
    const p = Math.min(Math.max(sqrtP, sqrtPa), sqrtPb);
    return {
        native: (t.liquidity * (1 / p - 1 / sqrtPb)) / 1e18,
        token: (t.liquidity * (p - sqrtPa)) / 1e18
    };
}

export type SwapPoint = {
    time: number; // unix seconds
    block: number;
    txHash: string;
    isBuy: boolean;
    native: number;
    tokens: number;
    marketCap: number; // native units, after the trade
};

const SWAP_EVENT =
    "event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)";

/** Trades of one pool, oldest first. Best effort: some RPCs limit the block range of getLogs. */
export async function fetchSwaps(
    provider: ethers.Provider,
    chain: Chain,
    t: LaunchedToken
): Promise<{ swaps: SwapPoint[]; partial: boolean; debug: string[] }> {
    const debug: string[] = [];
    const lp = chain.launchpad;
    if (!lp) return { swaps: [], partial: false, debug };

    const iface = new ethers.Interface([SWAP_EVENT]);
    const topics = [iface.getEvent("Swap")!.topicHash, poolIdOf(t.key)];
    const latest = await provider.getBlockNumber();

    type Raw = { block: number; txHash: string; topics: string[]; data: string; time?: number };
    let raw: Raw[] = [];
    let partial = false;
    const fromLogs = (ls: ethers.Log[]): Raw[] =>
        ls.map((l) => ({ block: l.blockNumber, txHash: l.transactionHash, topics: [...l.topics], data: l.data }));

    // 1) one RPC call for the whole history
    let ok = false;
    try {
        raw = fromLogs(await provider.getLogs({ address: lp.poolManager, topics, fromBlock: 0, toBlock: latest }));
        ok = true;
        // some RPCs answer a huge range with an empty list instead of an error: do not trust "0 logs" if the price has moved
        const startMcap = t.supply / Math.pow(1.0001, t.tickUpper);
        if (raw.length === 0 && t.marketCap > 0 && Math.abs(t.marketCap / startMcap - 1) > 0.0005) {
            ok = false;
            debug.push("rpc: returned 0 logs although the price moved");
        }
    } catch (e: any) { debug.push(`rpc: ${String(e?.shortMessage ?? e?.message ?? e).slice(0, 90)}`); }

    // 2) explorer (Blockscout, etherscan-style getLogs): no block range limit
    if (!ok) {
        try {
            const u =
                `${chain.explorer.replace(/\/$/, "")}/api?module=logs&action=getLogs&fromBlock=0&toBlock=latest` +
                `&address=${lp.poolManager}&topic0=${topics[0]}&topic1=${topics[1]}&topic0_1_opr=and`;
            const r = await fetch(u);
            if (r.ok) {
                const j = await r.json();
                if (Array.isArray(j.result)) {
                    raw = j.result.map((x: any) => ({
                        block: Number(x.blockNumber),
                        txHash: x.transactionHash,
                        topics: (x.topics as (string | null)[]).filter((v): v is string => typeof v === "string"), // Blockscout pads with null
                        data: x.data,
                        time: x.timeStamp ? Number(x.timeStamp) : undefined
                    }));
                    ok = true;
                } else {
                    debug.push(`explorer: ${String(j.message ?? "no result").slice(0, 60)}`);
                }
            } else {
                debug.push(`explorer: HTTP ${r.status}`);
            }
        } catch (e: any) { debug.push(`explorer: ${String(e?.message ?? e).slice(0, 60)} (CORS/blocked?)`); }
    }

    // 3) walk back in chunks, halving the chunk when the RPC refuses
    if (!ok) {
        partial = true;
        let chunk = 5_000;
        let to = latest;
        let tries = 0;
        let empty = 0;
        while (to >= 0 && tries < 150 && raw.length < 1500) {
            const from = Math.max(0, to - chunk + 1);
            try {
                const part = fromLogs(await provider.getLogs({ address: lp.poolManager, topics, fromBlock: from, toBlock: to }));
                raw = part.concat(raw);
                empty = part.length === 0 ? empty + 1 : 0;
                if (from === 0) { partial = false; break; }
                // found the trades and then 3 empty chunks in a row: we are before the launch
                if (raw.length > 0 && empty >= 3) { partial = false; break; }
                to = from - 1;
            } catch {
                if (chunk <= 100) { debug.push("rpc chunks: refused even at 100 blocks"); break; }
                chunk = Math.floor(chunk / 2);
            }
            tries++;
        }
        if (raw.length === 0) debug.push("rpc chunks: no Swap logs found in the last ~750k blocks");
    }

    raw = raw.slice(-1500);

    const blocks = Array.from(new Set(raw.filter((l) => l.time === undefined).map((l) => l.block)));
    const times = new Map<number, number>();
    raw.forEach((l) => { if (l.time !== undefined) times.set(l.block, l.time); });
    await Promise.all(
        blocks.map(async (b) => {
            try {
                const blk = await provider.getBlock(b);
                if (blk) times.set(b, Number(blk.timestamp));
            } catch { /* estimated below */ }
        })
    );

    // some RPCs refuse getBlock for many blocks at once: estimate those from the latest block
    if (blocks.some((b) => !times.has(b))) {
        try {
            const lb = await provider.getBlock(latest);
            const ref = await provider.getBlock(Math.max(0, latest - 1000));
            if (lb) {
                const dt = ref ? (Number(lb.timestamp) - Number(ref.timestamp)) / Math.max(1, latest - Math.max(0, latest - 1000)) : 1;
                blocks.forEach((b) => {
                    if (!times.has(b)) times.set(b, Math.round(Number(lb.timestamp) - (latest - b) * dt));
                });
            }
        } catch { /* leave unknown */ }
    }

    const swaps: SwapPoint[] = [];
    for (const l of raw) {
        try {
            const p = iface.parseLog({ topics: l.topics, data: l.data })!;
            // amounts are from the trader's point of view: native < 0 means the trader paid native (a buy)
            const a0 = Number(ethers.formatUnits(p.args.amount0, 18));
            const a1 = Number(ethers.formatUnits(p.args.amount1, t.decimals));
            const tokensPerNative = (Number(p.args.sqrtPriceX96) / 2 ** 96) ** 2;
            swaps.push({
                time: times.get(l.block) ?? 0,
                block: l.block,
                txHash: l.txHash,
                isBuy: a0 < 0,
                native: Math.abs(a0),
                tokens: Math.abs(a1),
                marketCap: tokensPerNative > 0 ? t.supply / tokensPerNative : 0
            });
        } catch {
            debug.push("one log could not be decoded");
        }
    }

    return { swaps, partial, debug };
}


// ---------------------------------------------------------------
// holders: replay every Transfer of the token and count balances > 0.
// The pool and the launcher are not counted (they hold the locked liquidity).
// If the RPC cannot serve the full history the count would be wrong, so we say so.
// ---------------------------------------------------------------

// Blockscout-style explorer API (the LitVM testnet explorer is one). Fast path for holders.
async function holdersFromExplorer(chain: Chain, t: LaunchedToken): Promise<number | null> {
    const lp = chain.launchpad;
    if (!lp) return null;
    const base = `${chain.explorer.replace(/\/$/, "")}/api/v2/tokens/${t.address}`;
    try {
        const c = await fetch(`${base}/counters`);
        if (!c.ok) return null;
        const cj = await c.json();
        let n = Number(cj.token_holders_count);
        if (!isFinite(n)) return null;

        // the locked pool (and helper contracts) show up as holders: do not count them
        const h = await fetch(`${base}/holders`);
        if (h.ok) {
            const hj = await h.json();
            const skip = new Set([lp.poolManager, lp.launcher, lp.router].map(a => a.toLowerCase()));
            for (const it of hj.items ?? []) {
                if (skip.has(String(it.address?.hash ?? "").toLowerCase())) n--;
            }
        }
        return Math.max(0, n);
    } catch {
        return null;
    }
}

export async function fetchHolders(
    provider: ethers.Provider,
    chain: Chain,
    t: LaunchedToken
): Promise<{ holders: number | null }> {
    const lp = chain.launchpad;
    if (!lp) return { holders: null };

    const iface = new ethers.Interface(["event Transfer(address indexed from, address indexed to, uint256 value)"]);
    const topic = iface.getEvent("Transfer")!.topicHash;
    const latest = await provider.getBlockNumber();

    type L = { topics: string[]; data: string };
    let logs: L[] | null = null;

    // 1) one RPC call (an empty answer is not trusted: every token has at least its mint)
    try {
        const r = await provider.getLogs({ address: t.address, topics: [topic], fromBlock: 0, toBlock: latest });
        if (r.length > 0) logs = r.map(l => ({ topics: [...l.topics], data: l.data }));
    } catch { /* try the explorer */ }

    // 2) explorer getLogs (no block range limit)
    if (!logs) {
        try {
            const u = `${chain.explorer.replace(/\/$/, "")}/api?module=logs&action=getLogs&fromBlock=0&toBlock=latest&address=${t.address}&topic0=${topic}`;
            const r = await fetch(u);
            if (r.ok) {
                const j = await r.json();
                if (Array.isArray(j.result) && j.result.length > 0) {
                    logs = j.result.map((x: any) => ({
                        topics: (x.topics as (string | null)[]).filter((v): v is string => typeof v === "string"),
                        data: x.data
                    }));
                }
            }
        } catch { /* try chunks */ }
    }

    // 3) chunked RPC walk
    if (!logs) {
        const acc: L[] = [];
        let chunk = 5_000;
        let to = latest;
        let tries = 0;
        let complete = false;
        while (to >= 0 && tries < 150) {
            const from = Math.max(0, to - chunk + 1);
            try {
                const r = await provider.getLogs({ address: t.address, topics: [topic], fromBlock: from, toBlock: to });
                acc.unshift(...r.map(l => ({ topics: [...l.topics], data: l.data })));
                if (from === 0) { complete = true; break; }
                // the mint is the first Transfer: once we have seen it and then nothing before, we are done
                if (r.some(l => l.topics[1] === ethers.zeroPadValue(ethers.ZeroAddress, 32))) { complete = true; break; }
                to = from - 1;
            } catch {
                if (chunk <= 100) break;
                chunk = Math.floor(chunk / 2);
            }
            tries++;
        }
        if (complete && acc.length > 0) logs = acc;
    }

    if (logs) {
        const bal = new Map<string, bigint>();
        for (const l of logs) {
            try {
                const p = iface.parseLog(l)!;
                const from = String(p.args.from).toLowerCase();
                const to = String(p.args.to).toLowerCase();
                const v = p.args.value as bigint;
                if (from !== ethers.ZeroAddress) bal.set(from, (bal.get(from) ?? 0n) - v);
                if (to !== ethers.ZeroAddress) bal.set(to, (bal.get(to) ?? 0n) + v);
            } catch { /* skip */ }
        }
        const skip = new Set([lp.poolManager, lp.launcher, lp.router].map(a => a.toLowerCase()));
        let n = 0;
        bal.forEach((v, a) => { if (v > 0n && !skip.has(a)) n++; });
        return { holders: n };
    }

    // 4) last resort: the explorer's own counter (can lag behind for new tokens)
    const c = await holdersFromExplorer(chain, t);
    return { holders: c !== null && c > 0 ? c : null };
}