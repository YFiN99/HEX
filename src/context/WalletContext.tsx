import {
    createContext,
    useContext,
    useEffect,
    useState
} from "react";

import type {
    ReactNode
} from "react";

import {
    BrowserProvider,
    JsonRpcSigner,
    ethers
} from "ethers";

import type { Chain } from "../config/chain";

declare global {
    interface Window {
        ethereum?: any;
    }
}

type WalletContextType = {
    provider: BrowserProvider | null;
    signer: JsonRpcSigner | null;
    address: string;
    balance: string;
    chainId: number;
    connected: boolean;

    connect: () => Promise<void>;
    disconnect: () => void;
    refresh: () => Promise<void>;

    switchChain: (chain: Chain) => Promise<void>;
};

const WalletContext =
    createContext<WalletContextType | null>(null);

export function WalletProvider({
    children
}: {
    children: ReactNode;
}) {

    const [provider, setProvider] =
        useState<BrowserProvider | null>(null);

    const [signer, setSigner] =
        useState<JsonRpcSigner | null>(null);

    const [address, setAddress] =
        useState("");

    const [balance, setBalance] =
        useState("");

    // Read-only default: Base. Data pages render against this chain
    // via public RPC before any wallet is connected; a wallet is
    // only required to sign transactions.
    const [chainId, setChainId] =
        useState(8453);

    const [walletNotice, setWalletNotice] =
        useState(false);

    // =====================================================
    // REFRESH
    // =====================================================

    async function refresh() {

        if (!window.ethereum) {
            return;
        }

        try {

            const browserProvider =
                new BrowserProvider(window.ethereum);

            const accounts =
                await browserProvider.send(
                    "eth_accounts",
                    []
                );

            if (
                !accounts ||
                accounts.length === 0
            ) {

                // No connected account: stay in read-only mode and
                // keep the currently viewed chain.
                setProvider(null);
                setSigner(null);
                setAddress("");
                setBalance("");

                return;
            }

            const walletSigner =
                await browserProvider.getSigner();

            const walletAddress =
                await walletSigner.getAddress();

            const network =
                await browserProvider.getNetwork();

            const balanceWei =
                await browserProvider.getBalance(
                    walletAddress
                );

            setProvider(
                browserProvider
            );

            setSigner(
                walletSigner
            );

            setAddress(
                walletAddress
            );

            setChainId(
                Number(network.chainId)
            );

            setBalance(
                ethers.formatEther(
                    balanceWei
                )
            );

        } catch (error) {

            console.error(
                "Wallet refresh error:",
                error
            );

        }

    }

    // =====================================================
    // CONNECT
    // =====================================================

    async function connect() {

        if (!window.ethereum) {

            setWalletNotice(true);

            return;
        }

        try {

            await window.ethereum.request({
                method:
                    "eth_requestAccounts"
            });

            await refresh();

        } catch (error) {

            console.error(
                "Wallet connect error:",
                error
            );

        }

    }

    // =====================================================
    // SWITCH CHAIN
    // =====================================================

    async function switchChain(
        chain: Chain
    ) {

        if (!window.ethereum || !address) {

            // Read-only browsing: switching the viewed chain must
            // not require a wallet. The wallet is only asked to
            // switch when an account is actually connected.
            setChainId(chain.chainId);

            return;
        }

        if (
            !chain ||
            !chain.chainId
        ) {

            console.error(
                "Invalid chain:",
                chain
            );

            return;
        }

        try {

            const targetChainId =
                "0x" +
                chain.chainId.toString(16);

            // =================================================
            // CEK CHAIN SEKARANG
            // =================================================

            const currentChainId =
                await window.ethereum.request({
                    method:
                        "eth_chainId"
                });

            // Sudah di chain tersebut
            if (
                currentChainId.toLowerCase() ===
                targetChainId.toLowerCase()
            ) {

                await refresh();

                return;
            }

            // =================================================
            // SWITCH CHAIN
            // =================================================

            try {

                await window.ethereum.request({

                    method:
                        "wallet_switchEthereumChain",

                    params: [
                        {
                            chainId:
                                targetChainId
                        }
                    ]

                });

            } catch (switchError: any) {

                console.error(
                    "wallet_switchEthereumChain:",
                    switchError
                );

                // =================================================
                // NETWORK BELUM ADA
                // =================================================

                if (
                    switchError?.code === 4902 ||
                    switchError?.code === -32603
                ) {

                    await window.ethereum.request({

                        method:
                            "wallet_addEthereumChain",

                        params: [
                            {
                                chainId:
                                    targetChainId,

                                chainName:
                                    chain.chainName,

                                nativeCurrency: {
                                    name:
                                        chain.nativeSymbol,

                                    symbol:
                                        chain.nativeSymbol,

                                    decimals:
                                        18
                                },

                                rpcUrls: [
                                    chain.rpcUrl
                                ],

                                ...(chain.explorer
                                    ? {
                                        blockExplorerUrls: [
                                            chain.explorer
                                        ]
                                    }
                                    : {})
                            }
                        ]

                    });

                    // =================================================
                    // SETELAH ADD → SWITCH LAGI
                    // =================================================

                    await window.ethereum.request({

                        method:
                            "wallet_switchEthereumChain",

                        params: [
                            {
                                chainId:
                                    targetChainId
                            }
                        ]

                    });

                } else {

                    throw switchError;

                }

            }

            // =================================================
            // REFRESH DEX
            // =================================================

            await refresh();

        } catch (error) {

            console.error(
                "Switch chain error:",
                error
            );

            throw error;
        }

    }

    // =====================================================
    // DISCONNECT
    // =====================================================

    function disconnect() {

        setProvider(null);

        setSigner(null);

        setAddress("");

        setBalance("");

        setChainId(8453);

    }

    // =====================================================
    // METAMASK EVENTS
    // =====================================================

    useEffect(() => {

        refresh();

        if (!window.ethereum) {
            return;
        }

        const accountChanged =
            () => {
                refresh();
            };

        const chainChanged =
            () => {
                refresh();
            };

        window.ethereum.on(
            "accountsChanged",
            accountChanged
        );

        window.ethereum.on(
            "chainChanged",
            chainChanged
        );

        return () => {

            window.ethereum.removeListener(
                "accountsChanged",
                accountChanged
            );

            window.ethereum.removeListener(
                "chainChanged",
                chainChanged
            );

        };

    }, []);

    // =====================================================
    // PROVIDER
    // =====================================================

    return (

        <WalletContext.Provider
            value={{

                provider,

                signer,

                address,

                balance,

                chainId,

                connected:
                    !!signer,

                connect,

                disconnect,

                refresh,

                switchChain

            }}
        >

            {children}

            {walletNotice && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Wallet not found"
                    style={{
                        position: "fixed", inset: 0, zIndex: 9999,
                        background: "rgba(0,0,0,0.7)",
                        display: "flex", alignItems: "center",
                        justifyContent: "center", padding: 16
                    }}
                    onClick={() => setWalletNotice(false)}
                >
                    <div
                        style={{
                            background: "#0b1220", color: "#e6f4ff",
                            border: "1px solid rgba(20,200,255,0.45)",
                            borderRadius: 16, padding: 24,
                            maxWidth: 380, textAlign: "center"
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 style={{ marginTop: 0 }}>No wallet found</h3>
                        <p style={{ opacity: 0.85, lineHeight: 1.5 }}>
                            Install MetaMask to swap or launch tokens.
                            You can keep browsing markets, pools and the
                            launchpad in read-only mode without a wallet.
                        </p>
                        <a
                            href="https://metamask.io/download/"
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                display: "inline-block", margin: "8px 6px",
                                padding: "12px 20px", borderRadius: 12,
                                background: "#14C8FF", color: "#000",
                                fontWeight: 700, textDecoration: "none"
                            }}
                        >
                            Install MetaMask
                        </a>
                        <button
                            onClick={() => setWalletNotice(false)}
                            style={{
                                margin: "8px 6px", padding: "12px 20px",
                                borderRadius: 12, cursor: "pointer",
                                background: "transparent", color: "#e6f4ff",
                                border: "1px solid rgba(255,255,255,0.35)",
                                fontWeight: 600
                            }}
                        >
                            Continue read-only
                        </button>
                    </div>
                </div>
            )}

        </WalletContext.Provider>

    );

}

// =========================================================
// HOOK
// =========================================================

export function useWallet() {

    const context =
        useContext(
            WalletContext
        );

    if (!context) {

        throw new Error(
            "WalletProvider missing"
        );

    }

    return context;

}