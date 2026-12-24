// src/components/ExplorePage/ExplorePage.tsx
// Markets: every token launched through HexLauncher on the selected network.

import "./ExplorePage.css";

import { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { Search } from "lucide-react";

import { CHAINS } from "../../config/chain";
import { useWallet } from "../../context/WalletContext";
import { useNavigation } from "../../hooks/useNavigation";
import { fetchLaunchedTokens, type LaunchedToken } from "../../service/launchpad";

type Tab = "top" | "new" | "protected";

const PAGE_SIZE = 10;

function fmt(n: number): string {
    if (!isFinite(n) || n <= 0) return "-";
    if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
    if (n >= 1) return n.toLocaleString(undefined, { maximumFractionDigits: 3 });
    return n.toPrecision(3);
}

function ago(ts: number): string {
    if (!ts) return "";
    const s = Math.max(0, Math.floor(Date.now() / 1000) - ts);
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
}

function short(a: string): string {
    return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function sniperActive(t: LaunchedToken): boolean {
    return (
        t.antiSniper &&
        t.launchedAt > 0 &&
        Date.now() / 1000 < t.launchedAt + t.sniperDuration
    );
}

function Logo({ t }: { t: LaunchedToken }) {
    if (t.meta.image) {
        return <img className="explore-logo" src={t.meta.image} alt="" />;
    }
    return <div className="explore-logo explore-logo-empty">{t.symbol.slice(0, 1)}</div>;
}

export default function ExplorePage() {

    const { signer, chainId, switchChain } = useWallet();
    const { navigate } = useNavigation();

    const chain = useMemo(
        () => CHAINS.find(c => c.chainId === chainId),
        [chainId]
    );

    const [tab, setTab] = useState<Tab>("top");
    const [query, setQuery] = useState("");
    const [tokens, setTokens] = useState<LaunchedToken[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [visible, setVisible] = useState(PAGE_SIZE);

    const native = chain?.tokens.find(t => t.address === "native")?.symbol ?? "";

    useEffect(() => {
        setTokens([]);
        setError("");
        if (!chain?.launchpad) return;

        let off = false;
        // reads work without a wallet: fall back to the public RPC of the chain
        const provider: ethers.Provider =
            signer?.provider ?? new ethers.JsonRpcProvider(chain.rpcUrl);

        async function load(first: boolean) {
            if (first) setLoading(true);
            try {
                const list = await fetchLaunchedTokens(provider, chain!, !first);
                if (!off) { setTokens(list); setError(""); }
            } catch (e: any) {
                if (!off) setError(e?.shortMessage || e?.message || "Could not load markets.");
            } finally {
                if (!off && first) setLoading(false);
            }
        }

        load(true);
        const timer = setInterval(() => load(false), 20_000);
        return () => { off = true; clearInterval(timer); };
    }, [chain, signer]);

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        let list = tokens.filter(
            t =>
                !q ||
                t.name.toLowerCase().includes(q) ||
                t.symbol.toLowerCase().includes(q) ||
                t.address.toLowerCase().includes(q)
        );
        if (tab === "protected") list = list.filter(sniperActive);
        if (tab === "new") list = [...list].sort((a, b) => b.index - a.index);
        else list = [...list].sort((a, b) => b.marketCap - a.marketCap);
        return list;
    }, [tokens, tab, query]);

    // a new tab or search starts again from the first page
    useEffect(() => { setVisible(PAGE_SIZE); }, [tab, query]);

    function open(t: LaunchedToken) {
        navigate("token", { address: t.address });
    }

    // ------------------------------------------------------------
    // gated states
    // ------------------------------------------------------------
    if (!chain) {
        return (
            <div className="explore-wrapper">
                <div className="explore-empty">
                    <h3>Select a network first</h3>
                    <p>Choose a network above to see its markets.</p>
                </div>
            </div>
        );
    }

    if (!chain.launchpad) {
        const supported = CHAINS.filter(c => c.launchpad).map(c => c.chainName);
        return (
            <div className="explore-wrapper">
                <div className="explore-empty">
                    <h3>No launchpad on {chain.chainName} yet</h3>
                    <p>
                        {supported.length > 0
                            ? `Available on: ${supported.join(", ")}.`
                            : "Launchpad is not live on any network yet."}
                    </p>
                    {CHAINS.filter(c => c.launchpad).map(c => (
                        <button
                            key={c.key}
                            className="explore-link"
                            onClick={() => { void switchChain(c); }}
                        >
                            View markets on {c.chainName}
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="explore-wrapper">

            <div className="explore-top">
                <h1>Markets</h1>

                <div className="explore-search">
                    <Search size={16} />
                    <input
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        placeholder="Search name, symbol or address"
                    />
                </div>
            </div>

            <div className="explore-tabs">
                <button className={tab === "top" ? "active" : ""} onClick={() => setTab("top")}>Top</button>
                <button className={tab === "new" ? "active" : ""} onClick={() => setTab("new")}>New</button>
                <button className={tab === "protected" ? "active" : ""} onClick={() => setTab("protected")}>
                    Anti-sniper live
                </button>
            </div>

            {error && <div className="explore-error">{error}</div>}

            {loading && tokens.length === 0 && (
                <div className="explore-empty"><p>Loading markets…</p></div>
            )}

            {!loading && !error && rows.length === 0 && (
                <div className="explore-empty">
                    <h3>{tokens.length === 0 ? "No tokens launched yet" : "No matches"}</h3>
                    {tokens.length === 0 && (
                        <p>
                            Be the first:{" "}
                            <button className="explore-link" onClick={() => navigate("launch")}>
                                launch a token
                            </button>
                        </p>
                    )}
                </div>
            )}

            {rows.length > 0 && (
                <div className="explore-grid">
                    {rows.slice(0, visible).map(t => (
                        <button key={t.address} className="explore-card" onClick={() => open(t)}>
                            <Logo t={t} />

                            <div className="explore-card-body">
                                <div className="explore-card-title">
                                    <b>{t.name}</b>
                                    <span className="sym">{t.symbol}</span>
                                    {t.official && <span className="official-badge">✓ Official</span>}
                                </div>

                                <small className="explore-card-by">
                                    by {short(t.creator)} · {ago(t.launchedAt)}
                                </small>

                                <div className="explore-card-stats">
                                    <span>mcap <b>{fmt(t.marketCap)}</b> {native}</span>
                                    <span>price <b>{t.priceNative > 0 ? t.priceNative.toPrecision(3) : "-"}</b> {native}</span>
                                </div>

                                <div className="explore-card-tags">
                                    {sniperActive(t)
                                        ? <em className="badge on">Anti-sniper live</em>
                                        : t.antiSniper
                                            ? <em className="badge">Protected launch</em>
                                            : <em className="badge off">Open</em>}
                                    <em className="badge">Pays creator</em>
                                </div>
                            </div>
                        </button>
                    ))}
                </div>
            )}

            {rows.length > visible && (
                <button className="explore-more" onClick={() => setVisible(v => v + PAGE_SIZE)}>
                    More ({rows.length - visible} left)
                </button>
            )}

            <p className="explore-note">
                Tokens are launched by anyone and are not reviewed by HEX. Verify the
                contract address before trading. Testnet software, not audited.
            </p>
        </div>
    );
}