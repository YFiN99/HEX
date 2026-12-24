// src/components/LaunchPage/LaunchPage.tsx
// Launch a token straight into its own Uniswap v4 pool (no bonding curve, no migration).

import "./LaunchPage.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { ImagePlus, ShieldCheck, Zap } from "lucide-react";

import { CHAINS } from "../../config/chain";
import { useWallet } from "../../context/WalletContext";
import { useNavigation } from "../../hooks/useNavigation";
import {
    encodeMeta,
    fetchLaunchedTokens,
    getLauncher,
    type LaunchedToken
} from "../../service/launchpad";

const TICK_SPACING = 200;
const RANGE_TICKS = 138_000; // must match HexLauncher
const MIN_TICK = -887_272;
const MAX_TICK = 887_272;
const MIN_SUPPLY = 1_000_000;
const MAX_SUPPLY = 1_000_000_000_000;
const MAX_IMAGE_BYTES = 4_000; // the thumbnail is stored on-chain, keep it small
const MAX_UPLOAD = 2 * 1024 * 1024;
const START_MCAP = 0.1212; // fixed for every launch, so nobody can pick a start price that makes the chart dead

function tickForMarketCap(supply: number, marketCapNative: number): number | null {
    if (!(supply > 0) || !(marketCapNative > 0)) return null;
    const price = supply / marketCapNative; // tokens per 1 native coin
    const raw = Math.log(price) / Math.log(1.0001);
    const tick = Math.round(raw / TICK_SPACING) * TICK_SPACING;
    if (!isFinite(tick) || tick - RANGE_TICKS < MIN_TICK || tick > MAX_TICK) return null;
    return tick;
}

function marketCapForTick(supply: number, tick: number): number {
    return supply / Math.pow(1.0001, tick);
}

function fmt(n: number): string {
    if (!isFinite(n) || n <= 0) return "-";
    if (n >= 1) return n.toLocaleString(undefined, { maximumFractionDigits: 3 });
    return n.toPrecision(3);
}

/** Square-crop and shrink an image until it fits in MAX_IMAGE_BYTES. Returns a data URL. */
async function makeThumbnail(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;

    for (const size of [96, 80, 64, 48, 32]) {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Image processing is not available.");
        ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);

        for (const q of [0.8, 0.6, 0.4, 0.25]) {
            const url = canvas.toDataURL("image/webp", q);
            const isWebp = url.startsWith("data:image/webp");
            const bytes = Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4);
            if (bytes <= MAX_IMAGE_BYTES) return url;
            if (!isWebp) break; // browser fell back to PNG: quality does not apply, shrink instead
        }
    }
    throw new Error("Image is too detailed. Try a simpler square image.");
}

export default function LaunchPage() {

    const { signer, address, chainId, switchChain } = useWallet();
    const { navigate } = useNavigation();

    const chain = useMemo(
        () => CHAINS.find(c => c.chainId === chainId),
        [chainId]
    );

    const supported = CHAINS.filter(c => c.launchpad).map(c => c.chainName);

    const [name, setName] = useState("");
    const [symbol, setSymbol] = useState("");
    const [image, setImage] = useState("");
    const [description, setDescription] = useState("");
    const [website, setWebsite] = useState("");
    const [twitter, setTwitter] = useState("");
    const [supply, setSupply] = useState("1000000000");
    const [antiSniper, setAntiSniper] = useState(true);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [imageError, setImageError] = useState("");
    const [created, setCreated] = useState<{ token: string; hash: string } | null>(null);

    const [mine, setMine] = useState<LaunchedToken[]>([]);
    const [collecting, setCollecting] = useState("");
    const [collectMsg, setCollectMsg] = useState("");
    const [protocolBps, setProtocolBps] = useState<number | null>(null);

    const fileRef = useRef<HTMLInputElement>(null);

    const native = chain?.tokens.find(t => t.address === "native")?.symbol ?? "";

    // ------------------------------------------------------------
    // derived numbers
    // ------------------------------------------------------------
    const supplyNum = Number(supply);
    const capNum = START_MCAP;
    const tick = tickForMarketCap(supplyNum, capNum);
    const actualCap = tick === null ? null : marketCapForTick(supplyNum, tick);
    const maxCap = tick === null ? null : marketCapForTick(supplyNum, tick - RANGE_TICKS);
    const priceNative = actualCap && supplyNum > 0 ? actualCap / supplyNum : 0;

    // ------------------------------------------------------------
    // my launches (collect fees)
    // ------------------------------------------------------------
    const loadMine = useCallback(async () => {
        if (!chain?.launchpad || !signer?.provider || !address) {
            setMine([]);
            return;
        }
        try {
            const all = await fetchLaunchedTokens(signer.provider, chain, true);
            setMine(all.filter(t => t.creator.toLowerCase() === address.toLowerCase()));
        } catch {
            setMine([]);
        }
    }, [chain, signer, address]);

    useEffect(() => { loadMine(); }, [loadMine]);

    useEffect(() => {
        setProtocolBps(null);
        if (!chain?.launchpad || !signer?.provider) return;
        getLauncher(signer.provider, chain.launchpad.launcher)
            .protocolFeeBps()
            .then((v: bigint) => setProtocolBps(Number(v)))
            .catch(() => {});
    }, [chain, signer]);

    // ------------------------------------------------------------
    // image
    // ------------------------------------------------------------
    async function pickImage(file: File | undefined | null) {
        setImageError("");
        if (!file) return;
        if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
            setImageError("Use a PNG, JPEG, WebP or GIF image.");
            return;
        }
        if (file.size > MAX_UPLOAD) {
            setImageError("Image must be 2 MB or smaller.");
            return;
        }
        try {
            setImage(await makeThumbnail(file));
        } catch (e: any) {
            setImageError(e?.message || "Could not read this image.");
        }
    }

    function onPaste(e: React.ClipboardEvent) {
        const f = Array.from(e.clipboardData.files).find(x => x.type.startsWith("image/"));
        if (f) pickImage(f);
    }

    // ------------------------------------------------------------
    // validation
    // ------------------------------------------------------------
    const missing: string[] = [];
    if (!name.trim()) missing.push("name");
    if (!symbol) missing.push("symbol");

    function validate(): string {
        if (!name.trim() || name.trim().length > 48) return "Name must be 1-48 characters.";
        if (!/^[A-Za-z0-9]{1,16}$/.test(symbol)) return "Symbol must be 1-16 letters or numbers.";
        if (!(supplyNum >= MIN_SUPPLY && supplyNum <= MAX_SUPPLY) || !Number.isInteger(supplyNum))
            return `Supply must be a whole number between ${MIN_SUPPLY.toLocaleString()} and ${MAX_SUPPLY.toLocaleString()}.`;
        if (!(capNum > 0) || tick === null) return "Starting market cap is out of range.";
        if (website && !/^https:\/\/\S+$/.test(website)) return "Website must start with https://";
        if (twitter && !/^https:\/\/\S+$/.test(twitter)) return "Twitter link must start with https://";
        return "";
    }

    async function handleLaunch() {
        setError("");
        setCreated(null);

        const v = validate();
        if (v) { setError(v); return; }
        if (!signer || !chain?.launchpad || tick === null) return;

        try {
            setBusy(true);
            const launcher = getLauncher(signer, chain.launchpad.launcher);
            const uri = encodeMeta({
                image: image || undefined,
                description: description.trim() || undefined,
                website: website.trim() || undefined,
                twitter: twitter.trim() || undefined
            });

            const tx = await launcher.launch(
                name.trim(),
                symbol,
                ethers.parseUnits(String(supplyNum), 18),
                uri,
                tick,
                antiSniper
            );
            const receipt = await tx.wait();

            let token = "";
            for (const log of receipt.logs) {
                try {
                    const parsed = launcher.interface.parseLog(log);
                    if (parsed && parsed.name === "Launched") token = parsed.args.token;
                } catch { /* other contract's log */ }
            }

            setCreated({ token, hash: tx.hash });
            setName("");
            setSymbol("");
            setImage("");
            setDescription("");
            setWebsite("");
            setTwitter("");
            await loadMine();
        } catch (e: any) {
            setError(e?.shortMessage || e?.reason || e?.message || "Launch failed.");
        } finally {
            setBusy(false);
        }
    }

    async function handleCollect(t: LaunchedToken) {
        if (!signer || !chain?.launchpad) return;
        setCollectMsg("");
        try {
            setCollecting(t.address);
            const launcher = getLauncher(signer, chain.launchpad.launcher);
            const tx = await launcher.collectFees(t.address);
            await tx.wait();
            setCollectMsg(`Fees of ${t.symbol} sent to your wallet.`);
        } catch (e: any) {
            setCollectMsg(e?.shortMessage || e?.message || "Collect failed.");
        } finally {
            setCollecting("");
        }
    }

    // ------------------------------------------------------------
    // gated states
    // ------------------------------------------------------------
    if (!chain) {
        return (
            <div className="launch-wrapper">
                <div className="launch-empty">
                    <h3>Select a network first</h3>
                    <p>Choose a network above to use the launchpad.</p>
                </div>
            </div>
        );
    }

    if (!chain.launchpad) {
        return (
            <div className="launch-wrapper">
                <div className="launch-empty">
                    <h3>Launchpad not available here yet</h3>
                    <p>
                        {chain.chainName} does not have the launchpad.
                        {supported.length > 0 && <> Available on: {supported.join(", ")}.</>}
                    </p>
                    {CHAINS.filter(c => c.launchpad).map(c => (
                        <button
                            key={c.key}
                            onClick={() => { void switchChain(c); }}
                            style={{
                                marginTop: "10px", padding: "12px 22px",
                                border: "none", borderRadius: "12px",
                                background: "#14C8FF", color: "#000",
                                fontWeight: 700, cursor: "pointer"
                            }}
                        >
                            Switch to {c.chainName}
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    const explorer = chain.explorer.replace(/\/$/, "");
    const feePct = protocolBps === null ? null : 100 - protocolBps / 100;

    return (
        <div className="launch-wrapper" onPaste={onPaste}>

            <p className="launch-intro">
                One transaction creates the token and seeds its pool with the whole
                supply, locked for good.
            </p>

            <div className="launch-grid">

                {/* ===================== FORM ===================== */}
                <div className="launch-form">

                    {/* 1 IDENTITY */}
                    <section className="launch-section">
                        <div className="launch-step">1</div>
                        <div className="launch-body">
                            <h2>Identity</h2>

                            <div className="launch-row">
                                <label className="launch-field">
                                    <span>Name <i>{name.length}/48</i></span>
                                    <input value={name} maxLength={48} placeholder="Moon Event"
                                        onChange={e => setName(e.target.value)} />
                                </label>
                                <label className="launch-field">
                                    <span>Symbol <i>{symbol.length}/16</i></span>
                                    <input value={symbol} maxLength={16} placeholder="MOON"
                                        onChange={e => setSymbol(e.target.value.replace(/[^A-Za-z0-9]/g, ""))} />
                                </label>
                            </div>

                            <div
                                className="launch-image"
                                onDragOver={e => e.preventDefault()}
                                onDrop={e => { e.preventDefault(); pickImage(e.dataTransfer.files?.[0]); }}
                            >
                                <div className="launch-image-box">
                                    {image
                                        ? <img src={image} alt="" />
                                        : <ImagePlus size={26} />}
                                </div>
                                <div className="launch-image-text">
                                    <b>Image</b>
                                    <small>PNG, JPEG, WebP or GIF, up to 2 MB. Square looks best.
                                        It is saved on-chain as a small thumbnail.</small>
                                    <div className="launch-image-actions">
                                        <button type="button" onClick={() => fileRef.current?.click()}>
                                            Choose image
                                        </button>
                                        {image && (
                                            <button type="button" className="ghost" onClick={() => setImage("")}>
                                                Remove
                                            </button>
                                        )}
                                        <small>or drop or paste it here</small>
                                    </div>
                                    {imageError && <small className="launch-err-text">{imageError}</small>}
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/gif"
                                        hidden
                                        onChange={e => { pickImage(e.target.files?.[0]); e.target.value = ""; }}
                                    />
                                </div>
                            </div>

                            <label className="launch-field">
                                <span>Description <i>{description.length}/600</i></span>
                                <textarea value={description} maxLength={600} rows={4}
                                    placeholder="What is this, and why should anyone hold it?"
                                    onChange={e => setDescription(e.target.value)} />
                            </label>

                            <div className="launch-row">
                                <label className="launch-field">
                                    <span>Website (optional)</span>
                                    <input value={website} placeholder="https://"
                                        onChange={e => setWebsite(e.target.value)} />
                                </label>
                                <label className="launch-field">
                                    <span>Twitter (optional)</span>
                                    <input value={twitter} placeholder="https://"
                                        onChange={e => setTwitter(e.target.value)} />
                                </label>
                            </div>
                        </div>
                    </section>

                    {/* 2 MARKET */}
                    <section className="launch-section">
                        <div className="launch-step">2</div>
                        <div className="launch-body">
                            <h2>Market</h2>

                            <div className="launch-row">
                                <label className="launch-field">
                                    <span>Total supply</span>
                                    <input value={supply} inputMode="numeric"
                                        onChange={e => setSupply(e.target.value.replace(/[^0-9]/g, ""))} />
                                </label>
                                <label className="launch-field">
                                    <span>Starting market cap ({native})</span>
                                    <input value={String(START_MCAP)} readOnly disabled title="Fixed for every launch" />
                                </label>
                            </div>
                            <small className="launch-hint">
                                {tick === null
                                    ? "Out of range."
                                    : `Starts at ≈ ${fmt(actualCap ?? 0)} ${native}. The pool covers prices up to ≈ ${fmt(maxCap ?? 0)} ${native}.`}
                            </small>
                        </div>
                    </section>

                    {/* 3 PROTECTION */}
                    <section className="launch-section">
                        <div className="launch-step">3</div>
                        <div className="launch-body">
                            <h2>Protection</h2>

                            <div className={`launch-toggle ${antiSniper ? "on" : ""}`}>
                                <div>
                                    <div className="launch-toggle-title"><Zap size={14} /> Anti-sniper</div>
                                    <small>
                                        {antiSniper
                                            ? "ON: swap fee starts at 80% and falls to 1% over 5 minutes. It applies to buys AND sells, so anyone trading in the first minutes pays a high fee."
                                            : "OFF: flat 1% fee from the first block. Bots can buy at the starting price."}
                                    </small>
                                </div>
                                <button
                                    type="button"
                                    className="launch-switch"
                                    aria-pressed={antiSniper}
                                    onClick={() => setAntiSniper(v => !v)}
                                >
                                    <span />
                                </button>
                            </div>
                        </div>
                    </section>
                </div>

                {/* ===================== PREVIEW ===================== */}
                <aside className="launch-preview">
                    <h3>Preview</h3>

                    <div className="launch-preview-token">
                        <div className="launch-preview-img">
                            {image ? <img src={image} alt="" /> : <ImagePlus size={28} />}
                        </div>
                        <div>
                            <small>{name.trim() || "Your token"} <b>{symbol || "SYMBOL"}</b></small>
                            <div className="launch-preview-cap">
                                {fmt(actualCap ?? 0)} <span>{native} market cap</span>
                            </div>
                            <small>Pays its creator</small>
                            <small>Paired with {native}</small>
                        </div>
                    </div>

                    <dl className="launch-stats">
                        <div><dt>Price</dt><dd>{priceNative > 0 ? priceNative.toPrecision(3) : "-"} {native}</dd></div>
                        <div><dt>Trading fee</dt><dd>1%</dd></div>
                        <div><dt>You get</dt><dd>{feePct === null ? "most" : `${feePct.toFixed(0)}%`} of fees</dd></div>
                        <div><dt>Supply</dt><dd>{supplyNum > 0 ? supplyNum.toLocaleString() : "-"}</dd></div>
                        <div><dt>Anti-sniper</dt><dd>{antiSniper ? "On" : "Off"}</dd></div>
                        <div className="total"><dt>You send</dt><dd>0 {native}</dd></div>
                    </dl>

                    {error && <div className="launch-error">{error}</div>}

                    <button
                        className="launch-button"
                        disabled={busy || !address || missing.length > 0}
                        onClick={handleLaunch}
                    >
                        {!address ? "Connect wallet" : busy ? "Launching..." : "Launch"}
                    </button>

                    {missing.length > 0 && (
                        <small className="launch-missing">
                            Missing: <b>{missing.join(", ")}</b>.
                        </small>
                    )}

                    <ul className="launch-facts">
                        <li><ShieldCheck size={13} /> Plain ERC-20, no owner, mint, tax or pause</li>
                        <li><ShieldCheck size={13} /> Liquidity locked permanently</li>
                    </ul>

                    <p className="launch-warning">
                        Anyone can launch a token and HEX does not review them. Testnet
                        software, not audited. Network gas only.
                    </p>

                    {created && (
                        <div className="launch-success">
                            <b>Token launched</b>
                            {created.token && <div className="launch-mono">{created.token}</div>}
                            <div className="launch-links">
                                <a href={`${explorer}/tx/${created.hash}`} target="_blank" rel="noreferrer">
                                    View transaction
                                </a>
                                <button type="button" onClick={() => navigate("explore")}>Markets</button>
                            </div>
                        </div>
                    )}
                </aside>
            </div>

            {mine.length > 0 && (
                <div className="launch-mine">
                    <h3>My launches</h3>
                    {mine.map(t => (
                        <div key={t.address} className="launch-mine-row">
                            <div>
                                <b>{t.symbol}</b>
                                <small className="launch-mono">
                                    {t.address.slice(0, 8)}…{t.address.slice(-6)}
                                </small>
                            </div>
                            <button
                                type="button"
                                disabled={collecting === t.address}
                                onClick={() => handleCollect(t)}
                            >
                                {collecting === t.address ? "..." : "Collect fees"}
                            </button>
                        </div>
                    ))}
                    {collectMsg && <small>{collectMsg}</small>}
                </div>
            )}
        </div>
    );
}