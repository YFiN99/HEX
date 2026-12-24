import "./TokenInput.css";
import { isLaunchId, tokenImage, tokenIsOfficial, tokenLabel } from "../../service/launchpad";
import { useMemo } from "react";
import { CHAINS } from "../../config/chain";
import { useWallet } from "../../context/WalletContext";

type Props = {
    title: string;
    token: string;
    amount: string;
    balance: string;

    onAmountChange?: (value: string) => void;
    onTokenClick?: () => void;
    onMax?: () => void;
    hideMax?: boolean;
};

export default function TokenInput({
    title,
    token,
    amount,
    balance,

    onAmountChange,
    onTokenClick,
    onMax,
    hideMax

}: Props) {

    const { chainId } = useWallet();

    const chain = useMemo(() => {
        return CHAINS.find(c => c.chainId === chainId) || CHAINS[0];
    }, [chainId]);

    // Cari logo token berdasarkan jaringan yang aktif (chain.tokens) bukan dari config global statis
    const currentToken = useMemo(() => {
        return chain?.tokens?.find(t => t.symbol === token);
    }, [chain, token]);

    return (
        <div className="tokenInput">
            <div className="tokenHeader">
                <span>
                    {title}
                </span>
                <small>
                    Balance {balance}
                </small>
            </div>

            <input
                type="number"
                inputMode="decimal"
                className="tokenAmount"
                placeholder="0.0"
                value={amount}
                onChange={(e)=>
                    onAmountChange?.(
                        e.target.value
                    )
                }
            />

            <div className="tokenBottom">
                <button
                    className="selectToken"
                    onClick={onTokenClick}
                >
                    {(currentToken?.logo || tokenImage(token)) && (
                        <img
                            className="tokenLogo"
                            src={currentToken?.logo || tokenImage(token)}
                            alt={tokenLabel(token)}
                        />
                    )}
                    {tokenLabel(token)}
                    {isLaunchId(token) && (
                        <small style={{ marginLeft: 6, fontSize: 10, opacity: 0.75 }}>
                            {tokenIsOfficial(token) ? "✓ Official" : "Launchpad"}
                        </small>
                    )}
                    ▼
                </button>

                {!hideMax && (
                    <button
                        className="maxButton"
                        onClick={onMax}
                    >
                        MAX
                    </button>
                )}
            </div>
        </div>
    );
}