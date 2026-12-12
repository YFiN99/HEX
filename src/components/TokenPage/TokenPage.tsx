// src/components/TokenPage/TokenPage.tsx
// One launchpad token: stats, market cap chart, recent trades and a Buy / Sell box (Uniswap v4 pool).

import "./TokenPage.css";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { ArrowLeft, Copy, ExternalLink } from "lucide-react";

import { CHAINS } from "../../config/chain";
import { useWallet } from "../../context/WalletContext";
import { useNavigation } from "../../hooks/useNavigation";
import {
    currentFeeOf,
    fetchLaunchedTokens,
    fetchHolders,
    fetchSwaps,
    getLauncher,
    getV4Router,
    poolReserves,
    type LaunchedToken,
    type SwapPoint
} from "../../service/launchpad";

type Interval = "1s" | "1m" | "1h" | "24h" | "All";
const INTERVAL_SECONDS: Record<Exclude<Interval, "All">, number> = { "1s": 1, "1m": 60, "1h": 3600, "24h": 86400 };
const INTERVALS: Interval[] = ["1s", "1m", "1h", "24h", "All"];
type Candle = { t: number; o: number; h: number; l: number; c: number; vol: number };

// swaps -> OHLC candles + volume (native). Empty intervals are filled flat so time stays honest.
function buildCandles(swaps: { time: number; price: number; vol: number }[], start: { t: number; price: number }, nowTs: number, step: number): Candle[] {
    const pts = [{ time: start.t, price: start.price, vol: 0 }, ...swaps.filter(s => s.time > 0)].sort((a, b) => a.time - b.time);
    const out: Candle[] = [];
    const first = Math.floor(pts[0].time / step) * step;
    const last = Math.floor(nowTs / step) * step;
    const maxBars = 120;
    let from = Math.max(first, last - (maxBars - 1) * step);
    let prev = pts[0].price;
    let i = 0;
    while (i < pts.length && pts[i].time < from) { prev = pts[i].price; i++; }
    for (let t = from; t <= last; t += step) {
        const c: Candle = { t, o: prev, h: prev, l: prev, c: prev, vol: 0 };
        while (i < pts.length && pts[i].time < t + step) {
            const p = pts[i];
            c.h = Math.max(c.h, p.price); c.l = Math.min(c.l, p.price); c.c = p.price; c.vol += p.vol;
            i++;
        }
        prev = c.c;
        out.push(c);
    }
    return out;
}

function Candles({ candles, unit, label }: { candles: Candle[]; unit: string; label: string }) {
    const W = 800, H = 300, VH = 60;
    const PAD = { l: 6, r: 78, t: 12, b: 22 };
    if (candles.length < 2) return <div className="tp-chart-empty">Not enough trades to draw a chart yet.</div>;

    let lo = Math.min(...candles.map(c => c.l));
    let hi = Math.max(...candles.map(c => c.h));
    if (hi - lo < hi * 0.001) { lo = lo * 0.99; hi = hi * 1.01 + 1e-18; }
    const vmax = Math.max(...candles.map(c => c.vol), 1e-18);
    const plotH = H - PAD.t - PAD.b - VH;
    const bw = (W - PAD.l - PAD.r) / candles.length;
    const x = (i: number) => PAD.l + i * bw + bw / 2;
    const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * plotH;
    const lastC = candles[candles.length - 1];
    const col = (c: Candle) => (c.c >= c.o ? "#2fd38a" : "#ff6b6b");

    return (
        <svg className="tp-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <line x1={PAD.l} x2={W - PAD.r} y1={y(hi)} y2={y(hi)} className="tp-grid" />
            <line x1={PAD.l} x2={W - PAD.r} y1={y(lo)} y2={y(lo)} className="tp-grid" />
            {candles.map((c, i) => (
                <g key={c.t} stroke={col(c)} fill={col(c)}>
                    <line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                    <rect x={x(i) - bw * 0.35} width={bw * 0.7} y={Math.min(y(c.o), y(c.c))} height={Math.max(1.5, Math.abs(y(c.o) - y(c.c)))} />
                    {c.vol > 0 && <rect x={x(i) - bw * 0.35} width={bw * 0.7} y={H - PAD.b - (c.vol / vmax) * VH} height={(c.vol / vmax) * VH} opacity="0.35" stroke="none" />}
                </g>
            ))}
            <line x1={PAD.l} x2={W - PAD.r} y1={y(lastC.c)} y2={y(lastC.c)} className="tp-grid" stroke={col(lastC)} />
            <text x={W - PAD.r + 6} y={y(hi) + 4} className="tp-axis">{label === "mcap" ? fmt(hi) : hi.toPrecision(3)}</text>
            <text x={W - PAD.r + 6} y={y(lo) + 4} className="tp-axis">{label === "mcap" ? fmt(lo) : lo.toPrecision(3)}</text>
            <text x={W - PAD.r + 6} y={y(lastC.c) + 4} className="tp-axis tp-last">{label === "mcap" ? fmt(lastC.c) : lastC.c.toPrecision(3)} {unit}</text>
        </svg>
    );
}



function fmt(n: number, digits = 4): string {
    if (!isFinite(n) || n <= 0) return "0";
    if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
    if (n >= 1) return n.toLocaleString(undefined, { maximumFractionDigits: digits });
    return n.toPrecision(3);
}

function ago(ts: number): string {
    if (!ts) return "";
    const s = Math.max(0, Math.floor(Date.now() / 1000) - ts);
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.floor(s / 60)}m`;
    if (s < 86400) return `${Math.floor(s / 3600)}h`;
    return `${Math.floor(s / 86400)}d`;
}

function short(a: string): string {
    return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

// ---------------------------------------------------------------
// market cap chart (plain SVG, no dependency)
// ---------------------------------------------------------------

// ---------------------------------------------------------------
// page
// ---------------------------------------------------------------

export default function TokenPage() {

    const { signer, address, chainId } = useWallet();
    const { data, navigate } = useNavigation();

    const chain = useMemo(
        () => CHAINS.find(c => c.chainId === chainId),
        [chainId]
    );

    const tokenAddress: string | undefined = data?.address;
    const native = chain?.tokens.find(t => t.address === "native")?.symbol ?? "";

    const [token, setToken] = useState<LaunchedToken | null>(null);
    const [swaps, setSwaps] = useState<SwapPoint[]>([]);
    const [partial, setPartial] = useState(false);
    const [debug, setDebug] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [interval, setIntervalSel] = useState<Interval>("All");
    const [holders, setHolders] = useState<number | null>(null);
    const [metric, setMetric] = useState<"price" | "mcap">("price");
    const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
    const [copied, setCopied] = useState(false);

    // trade box
    const [side, setSide] = useState<"buy" | "sell">("buy");
    const [amount, setAmount] = useState("");
    const [slip, setSlip] = useState(1);
    const [slipOpen, setSlipOpen] = useState(false);
    const [quote, setQuote] = useState<bigint | null>(null);
    const [impact, setImpact] = useState<number | null>(null);
    const [balNative, setBalNative] = useState<bigint>(0n);
    const [balToken, setBalToken] = useState<bigint>(0n);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string; hash?: string } | null>(null);
    const [collecting, setCollecting] = useState(false);

    const provider: ethers.Provider | null = useMemo(() => {
        if (!chain) return null;
        return signer?.provider ?? new ethers.JsonRpcProvider(chain.rpcUrl);
    }, [chain, signer]);

    // tick every second for the anti-sniper countdown
    useEffect(() => {
        const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
        return () => clearInterval(t);
    }, []);

    // ------------------------------------------------------------
    // load token + trades
    // ------------------------------------------------------------
    const loadToken = useCallback(async (force = false) => {
        if (!chain?.launchpad || !provider || !tokenAddress) return null;
        const list = await fetchLaunchedTokens(provider, chain, force);
        const t = list.find(x => x.address.toLowerCase() === tokenAddress.toLowerCase()) ?? null;
        setToken(t);
        return t;
    }, [chain, provider, tokenAddress]);

    const loadSwaps = useCallback(async (t: LaunchedToken | null) => {
        if (!chain || !provider || !t) return;
        try {
            const r = await fetchSwaps(provider, chain, t);
            // keep the last good history if a refresh comes back empty because of an RPC hiccup
            setSwaps(prev => (r.swaps.length === 0 && r.debug.length > 0 && prev.length > 0 ? prev : r.swaps));
            setDebug(r.debug);
            setPartial(r.partial);
            fetchHolders(provider, chain, t).then(h => setHolders(prev => (h.holders === null ? prev : h.holders))).catch(() => setHolders(null));
        } catch {
            setSwaps([]);
        }
    }, [chain, provider]);

    useEffect(() => {
        let off = false;
        setLoading(true);
        setToken(null);
        setSwaps([]);

        (async () => {
            try {
                const t = await loadToken(true);
                if (off) return;
                setLoading(false);
                await loadSwaps(t);
            } catch {
                if (!off) setLoading(false);
            }
        })();

        const timer = setInterval(async () => {
            if (off) return;
            try { const t = await loadToken(true); if (!off) await loadSwaps(t); } catch { /* keep last */ }
        }, 30_000);

        return () => { off = true; clearInterval(timer); };
    }, [loadToken, loadSwaps]);

    // balances
    const loadBalances = useCallback(async () => {
        if (!provider || !address || !token) { setBalNative(0n); setBalToken(0n); return; }
        try {
            const erc = new ethers.Contract(token.address, ["function balanceOf(address) view returns (uint256)"], provider);
            const [n, b] = await Promise.all([provider.getBalance(address), erc.balanceOf(address)]);
            setBalNative(BigInt(n));
            setBalToken(BigInt(b));
        } catch { /* keep */ }
    }, [provider, address, token?.address]);

    useEffect(() => {
        loadBalances();
        const t = setInterval(loadBalances, 10_000);
        return () => clearInterval(t);
    }, [loadBalances]);

    // ------------------------------------------------------------
    // quote
    // ------------------------------------------------------------
    const amountIn: bigint | null = useMemo(() => {
        if (!amount || Number(amount) <= 0 || !token) return null;
        try { return ethers.parseUnits(amount, side === "buy" ? 18 : token.decimals); } catch { return null; }
    }, [amount, side, token]);

    useEffect(() => {
        setQuote(null);
        setImpact(null);
        if (!amountIn || !token || !chain?.launchpad || !provider) return;

        let off = false;
        const timer = setTimeout(async () => {
            try {
                const router = getV4Router(provider, chain.launchpad!.router);
                const buy = side === "buy";
                const probe = amountIn >= 100n ? amountIn / 100n : amountIn;
                const [out, pout] = await Promise.all([
                    router.quote.staticCall(token.key, buy, amountIn),
                    router.quote.staticCall(token.key, buy, probe)
                ]);
                if (off) return;
                const o = BigInt(out);
                const po = BigInt(pout);
                setQuote(o);
                if (po > 0n && o > 0n) {
                    const spot = Number(po) / Number(probe);
                    const exec = Number(o) / Number(amountIn);
                    setImpact(Math.max(0, (1 - exec / spot) * 100));
                }
            } catch { /* leave empty */ }
        }, 300);

        return () => { off = true; clearTimeout(timer); };
    }, [amountIn, side, token, chain, provider, now - (now % 5)]); // eslint-disable-line react-hooks/exhaustive-deps

    const slipBps = BigInt(Math.round(slip * 100));
    const minOut = quote !== null ? (quote * (10_000n - slipBps)) / 10_000n : null;
    const outDecimals = side === "buy" ? (token?.decimals ?? 18) : 18;

    // ------------------------------------------------------------
    // derived stats
    // ------------------------------------------------------------
    const fee = token ? currentFeeOf(token, now) : 0;
    const feePct = fee / 10_000;
    const sniperLeft = token && token.antiSniper && token.launchedAt
        ? Math.max(0, token.launchedAt + token.sniperDuration - now)
        : 0;
    const reserves = token ? poolReserves(token) : { native: 0, token: 0 };
    const liquidity = token ? reserves.native + reserves.token * token.priceNative : 0;

    const candles = useMemo(() => {
        if (!token || !token.supply) return [];
        const div = metric === "price" ? token.supply : 1;
        const start = token.supply / Math.pow(1.0001, token.tickUpper) / div;
        const first = token.launchedAt || swaps.find(s => s.time)?.time || now;
        const list = buildCandles(
            swaps.map(s => ({ time: s.time, price: s.marketCap / div, vol: s.native })),
            { t: first, price: start }, now,
            // "All": fit the whole life of the token into ~60 candles
            interval === "All" ? Math.max(1, Math.ceil((now - first) / 60)) : INTERVAL_SECONDS[interval]
        );
        // the live pool price is the truth: even if the trade history could not be read, the last candle closes there
        const cur = token.marketCap / div;
        if (list.length && cur > 0) {
            const lc = list[list.length - 1];
            lc.c = cur; lc.h = Math.max(lc.h, cur); lc.l = Math.min(lc.l, cur);
        }
        return list;
    }, [token, swaps, now, interval, metric]);

    const volume24h = useMemo(
        () => swaps.filter(s => s.time >= now - 86400).reduce((a, s) => a + s.native, 0),
        [swaps, now]
    );

    // ------------------------------------------------------------
    // trade
    // ------------------------------------------------------------
    const insufficient =
        amountIn !== null &&
        (side === "buy" ? amountIn > balNative : amountIn > balToken);

    function setPreset(v: string) { setAmount(v); }

    function setPercent(p: number) {
        if (side === "buy") {
            const spendable = balNative > ethers.parseEther("0.002") ? balNative - ethers.parseEther("0.002") : 0n;
            setAmount(ethers.formatUnits((spendable * BigInt(p)) / 100n, 18));
        } else if (token) {
            setAmount(ethers.formatUnits((balToken * BigInt(p)) / 100n, token.decimals));
        }
    }

    async function handleTrade() {
        setMessage(null);
        if (!signer || !address || !token || !chain?.launchpad || !amountIn) return;

        try {
            setBusy(true);
            const router = getV4Router(signer, chain.launchpad.router);
            const buy = side === "buy";

            const latest = await signer.provider!.getBlock("latest");
            const deadline = Number(latest!.timestamp) + 1800;

            // re-quote right before sending so the minimum matches the current price
            const fresh = BigInt(await router.quote.staticCall(token.key, buy, amountIn));
            const min = (fresh * (10_000n - slipBps)) / 10_000n;

            let tx;
            if (buy) {
                tx = await router.buy(token.key, min, deadline, address, { value: amountIn });
            } else {
                const erc = new ethers.Contract(
                    token.address,
                    [
                        "function allowance(address,address) view returns (uint256)",
                        "function approve(address,uint256) returns (bool)"
                    ],
                    signer
                );
                const allowance: bigint = await erc.allowance(address, chain.launchpad.router);
                if (allowance < amountIn) {
                    const ap = await erc.approve(chain.launchpad.router, amountIn);
                    await ap.wait();
                }
                tx = await router.sell(token.key, amountIn, min, deadline, address);
            }
            await tx.wait();

            setMessage({ ok: true, text: buy ? "Buy confirmed." : "Sell confirmed.", hash: tx.hash });
            setAmount("");
            const t = await loadToken(true);
            await loadSwaps(t);
            await loadBalances();
        } catch (e: any) {
            setMessage({ ok: false, text: e?.shortMessage || e?.reason || e?.message || "Transaction failed." });
        } finally {
            setBusy(false);
        }
    }

    async function handleCollect() {
        if (!signer || !token || !chain?.launchpad) return;
        try {
            setCollecting(true);
            const launcher = getLauncher(signer, chain.launchpad.launcher);
            const tx = await launcher.collectFees(token.address);
            await tx.wait();
            setMessage({ ok: true, text: "Creator fees sent to your wallet.", hash: tx.hash });
        } catch (e: any) {
            setMessage({ ok: false, text: e?.shortMessage || e?.message || "Collect failed." });
        } finally {
            setCollecting(false);
        }
    }

    async function copyAddress() {
        if (!token) return;
        try {
            await navigator.clipboard.writeText(token.address);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard blocked */ }
    }

    // ------------------------------------------------------------
    // gated states
    // ------------------------------------------------------------
    if (!chain || !chain.launchpad || !tokenAddress) {
        return (
            <div className="tp-wrap">
                <button className="tp-back" onClick={() => navigate("explore")}><ArrowLeft size={14} /> Explore</button>
                <div className="tp-empty"><h3>Token not found</h3><p>Pick a token from Explore.</p></div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="tp-wrap">
                <button className="tp-back" onClick={() => navigate("explore")}><ArrowLeft size={14} /> Explore</button>
                <div className="tp-empty"><p>Loading…</p></div>
            </div>
        );
    }

    if (!token) {
        return (
            <div className="tp-wrap">
                <button className="tp-back" onClick={() => navigate("explore")}><ArrowLeft size={14} /> Explore</button>
                <div className="tp-empty"><h3>Token not found on {chain.chainName}</h3><p>Make sure the right network is selected.</p></div>
            </div>
        );
    }

    const explorer = chain.explorer.replace(/\/$/, "");
    const isCreator = !!address && token.creator.toLowerCase() === address.toLowerCase();
    const inUnit = side === "buy" ? native : token.symbol;
    const outUnit = side === "buy" ? token.symbol : native;
    const mm = Math.floor(sniperLeft / 60);
    const ss = String(sniperLeft % 60).padStart(2, "0");

    return (
        <div className="tp-wrap">

            <button className="tp-back" onClick={() => navigate("explore")}>
                <ArrowLeft size={14} /> Explore
            </button>

            <div className="tp-grid-main">

                {/* ============ LEFT ============ */}
                <div className="tp-left">

                    <header className="tp-header">
                        {token.meta.image
                            ? <img className="tp-logo" src={token.meta.image} alt="" />
                            : <div className="tp-logo tp-logo-empty">{token.symbol.slice(0, 1)}</div>}

                        <div className="tp-title">
                            <h1>
                                {token.name} <span>{token.symbol}</span>
                                {token.official && <em className="tp-badge official">✓ Official</em>}
                                <em className="tp-badge">Pays creator</em>
                                {sniperLeft > 0 && <em className="tp-badge hot">Anti-sniper live</em>}
                            </h1>

                            <div className="tp-meta">
                                <span>{native}</span>
                                <button onClick={copyAddress} className="tp-chip">
                                    {short(token.address)} <Copy size={12} />
                                    {copied && <b>Copied</b>}
                                </button>
                                <a className="tp-chip" href={`${explorer}/token/${token.address}`} target="_blank" rel="noreferrer">
                                    Explorer <ExternalLink size={12} />
                                </a>
                                {token.launchedAt > 0 && <span>{ago(token.launchedAt)}</span>}
                                {token.meta.website && <a className="tp-chip" href={token.meta.website} target="_blank" rel="noopener noreferrer">Website</a>}
                                {token.meta.twitter && <a className="tp-chip" href={token.meta.twitter} target="_blank" rel="noopener noreferrer">Twitter</a>}
                            </div>
                        </div>
                    </header>

                    {token.meta.description && <p className="tp-desc">{token.meta.description}</p>}

                    <div className="tp-stats">
                        <div><small>Price</small><b>{token.priceNative > 0 ? token.priceNative.toPrecision(3) : "-"}</b><i>{native}</i></div>
                        <div><small>Market cap</small><b>{fmt(token.marketCap)}</b><i>{native}</i></div>
                        <div><small>Volume 24h</small><b>{fmt(volume24h)}</b><i>{native}</i></div>
                        <div><small>Holders</small><b>{holders === null ? "-" : holders.toLocaleString()}</b><i>{holders === null ? "history unavailable" : "wallets"}</i></div>
                        <div><small>Fee</small><b>{feePct.toFixed(feePct < 10 ? 2 : 1)}%</b><i>{sniperLeft > 0 ? `falls in ${mm}:${ss}` : "flat"}</i></div>
                        <div><small>Liquidity</small><b>{fmt(liquidity)}</b><i>{native}</i></div>
                    </div>

                    <section className="tp-card">
                        <div className="tp-card-top">
                            <div>
                                <div className="tp-metric">
                                    <button className={metric === "price" ? "active" : ""} onClick={() => setMetric("price")}>price</button>
                                    <button className={metric === "mcap" ? "active" : ""} onClick={() => setMetric("mcap")}>mcap</button>
                                </div>
                                <div className="tp-cap">{metric === "price" ? (token.priceNative > 0 ? token.priceNative.toPrecision(3) : "-") : fmt(token.marketCap)} <span>{native}</span></div>
                            </div>
                            <div className="tp-ranges">
                                {INTERVALS.map(r => (
                                    <button key={r} className={interval === r ? "active" : ""} onClick={() => setIntervalSel(r)}>{r}</button>
                                ))}
                            </div>
                        </div>
                        <Candles candles={candles} unit={native} label={metric} />
                        <small className="tp-note">Start mcap {fmt(token.supply / Math.pow(1.0001, token.tickUpper))} → now {fmt(token.marketCap)} {native} ({(((token.marketCap * Math.pow(1.0001, token.tickUpper)) / token.supply - 1) * 100).toFixed(3)}%). </small>
                        {debug.length > 0 && <small className="tp-note">Why history failed: {debug.join(" | ")}</small>}
                        <small className="tp-note">{swaps.length} trades read from the chain{swaps.length === 0 && token.marketCap > 0 && Math.abs(token.marketCap * Math.pow(1.0001, token.tickUpper) / token.supply - 1) > 0.001 ? ". The price has moved but the trade history could not be read from the RPC, so the chart only shows start and now." : "."}</small>
                        {partial && <small className="tp-note">History is partial: this network limits how far back trades can be read.</small>}
                    </section>

                    <section className="tp-card">
                        <h3>Recent trades</h3>
                        {swaps.length === 0 && <p className="tp-muted">No trades yet.</p>}
                        {swaps.length > 0 && (
                            <div className="tp-trades">
                                <div className="tp-trade head"><span>Type</span><span>{native}</span><span>{token.symbol}</span><span>Time</span></div>
                                {[...swaps].reverse().slice(0, 15).map(s => (
                                    <a key={s.txHash + s.block} className="tp-trade" href={`${explorer}/tx/${s.txHash}`} target="_blank" rel="noreferrer">
                                        <span className={s.isBuy ? "buy" : "sell"}>{s.isBuy ? "Buy" : "Sell"}</span>
                                        <span>{fmt(s.native)}</span>
                                        <span>{fmt(s.tokens, 0)}</span>
                                        <span>{ago(s.time)}</span>
                                    </a>
                                ))}
                            </div>
                        )}
                    </section>

                </div>

                {/* ============ RIGHT: TRADE + FEES ============ */}
                <div className="tp-right">
                    <aside className="tp-trade-box">

                    <div className="tp-trade-top">
                        <div className="tp-side">
                            <button className={side === "buy" ? "active buy" : ""} onClick={() => { setSide("buy"); setAmount(""); }}>Buy</button>
                            <button className={side === "sell" ? "active sell" : ""} onClick={() => { setSide("sell"); setAmount(""); }}>Sell</button>
                        </div>
                        <button className="tp-slip" onClick={() => setSlipOpen(v => !v)}>Slippage {slip}%</button>
                    </div>

                    {slipOpen && (
                        <div className="tp-slip-row">
                            {[0.5, 1, 3, 5].map(v => (
                                <button key={v} className={slip === v ? "active" : ""} onClick={() => setSlip(v)}>{v}%</button>
                            ))}
                            <input
                                value={![0.5, 1, 3, 5].includes(slip) ? String(slip) : ""}
                                placeholder="custom"
                                inputMode="decimal"
                                onChange={e => {
                                    const v = Number(e.target.value.replace(/[^0-9.]/g, ""));
                                    if (v > 0 && v <= 50) setSlip(v);
                                }}
                            />
                        </div>
                    )}

                    <div className="tp-input">
                        <small>{side === "buy" ? "You pay" : "You sell"}</small>
                        <div className="tp-input-row">
                            <input
                                value={amount}
                                inputMode="decimal"
                                placeholder="0"
                                onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
                            />
                            <span className="tp-unit">{inUnit}</span>
                        </div>
                        <small className="tp-bal">
                            Balance {ethers.formatUnits(side === "buy" ? balNative : balToken, side === "buy" ? 18 : token.decimals).slice(0, 10)} {inUnit}
                        </small>
                    </div>

                    {insufficient && (
                        <div className="tp-warn">Not enough {inUnit} to cover this {side} and the network fee.</div>
                    )}

                    <div className="tp-quick">
                        {side === "buy"
                            ? ["0.001", "0.01", "0.1", "1"].map(v => (
                                <button key={v} onClick={() => setPreset(v)}>{v}</button>
                            ))
                            : [25, 50, 75].map(p => (
                                <button key={p} onClick={() => setPercent(p)}>{p}%</button>
                            ))}
                        <button onClick={() => setPercent(100)}>Max</button>
                    </div>

                    <div className="tp-receive">
                        <small>You receive</small>
                        <div className="tp-receive-val">
                            ≈ {quote !== null ? fmt(Number(ethers.formatUnits(quote, outDecimals)), side === "buy" ? 0 : 6) : "0"} <span>{outUnit}</span>
                        </div>
                        <small>Includes the {feePct.toFixed(feePct < 10 ? 2 : 1)}% trading fee</small>
                    </div>

                    {sniperLeft > 0 && (
                        <div className="tp-warn soft">
                            Anti-sniper is live: the fee is {feePct.toFixed(0)}% on buys AND sells and falls to {(token.baseFee / 10_000).toFixed(0)}% in {mm}:{ss}.
                        </div>
                    )}

                    <dl className="tp-details">
                        <div><dt>Min received</dt><dd>{minOut !== null ? fmt(Number(ethers.formatUnits(minOut, outDecimals)), side === "buy" ? 0 : 6) : "-"} {outUnit}</dd></div>
                        <div><dt>Price impact</dt><dd>{impact === null ? "-" : impact < 0.01 ? "< 0.01%" : `${impact.toFixed(2)}%`}</dd></div>
                        <div><dt>Slippage</dt><dd>{slip}%</dd></div>
                    </dl>

                    {message && (
                        <div className={`tp-msg ${message.ok ? "ok" : "err"}`}>
                            {message.text}{" "}
                            {message.hash && <a href={`${explorer}/tx/${message.hash}`} target="_blank" rel="noreferrer">View</a>}
                        </div>
                    )}

                    <button
                        className={`tp-go ${side}`}
                        disabled={busy || !address || !amountIn || insufficient || quote === null || quote === 0n}
                        onClick={handleTrade}
                    >
                        {!address
                            ? "Connect wallet"
                            : busy
                                ? "Confirm in wallet…"
                                : `${side === "buy" ? "Buy" : "Sell"} ${token.symbol}`}
                    </button>

                    <p className="tp-foot">
                        Created by a user and not reviewed by HEX. Verify the contract address. Testnet software, not audited.
                    </p>
                </aside>

                    <section className="tp-card">
                        <h3>Fees</h3>
                        <dl className="tp-details">
                            <div><dt>Fee right now</dt><dd>{feePct.toFixed(feePct < 10 ? 2 : 1)}%</dd></div>
                            <div><dt>Fee after anti-sniper</dt><dd>{(token.baseFee / 10_000).toFixed(0)}%</dd></div>
                            <div><dt>Anti-sniper</dt><dd>{sniperLeft > 0 ? `live, ${mm}:${ss} left` : "off / finished"}</dd></div>
                            <div><dt>Creator</dt><dd>{short(token.creator)}</dd></div>
                            <div><dt>Liquidity</dt><dd>locked in the pool, cannot be removed</dd></div>
                        </dl>
                    </section>

                    {isCreator && (
                        <section className="tp-card">
                            <h3>Creator tools</h3>
                            <p className="tp-muted">Trading fees accrue to the locked position. Collect your share to your wallet.</p>
                            <button className="tp-secondary" disabled={collecting} onClick={handleCollect}>
                                {collecting ? "Collecting…" : "Collect fees"}
                            </button>
                        </section>
                    )}
                </div>

            </div>
        </div>
    );
}