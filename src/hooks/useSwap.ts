import { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import { useWallet } from "../context/WalletContext";
import { useNavigation } from "./useNavigation";
import { CHAINS } from "../config/chain";
import { computePairAddress } from "../utils/pairAddress";
import {
    useLaunchedTokens,
    tokenLabel,
    getV4Router,
    type LaunchedToken
} from "../service/launchpad";
import {
    getRouter,
    swapExactETHForTokens,
    swapExactTokensForETH,
    swapExactTokensForTokens
} from "../service/router";

export function useSwap() {

    const {
        signer,
        address,
        chainId
    } = useWallet();

    const [loading, setLoading] = useState(false);

    // Diperbarui menjadi HEX dan USDT secara default
    const [payToken, setPayToken] = useState("HEX");
    const [receiveToken, setReceiveToken] = useState("USDT");

    const [payAmount, setPayAmount] = useState("");
    const [receiveAmount, setReceiveAmount] = useState("");

    const [payBalance, setPayBalance] = useState("0");
    const [receiveBalance, setReceiveBalance] = useState("0");

    const [price, setPrice] = useState("-");
    const [priceImpact, setPriceImpact] = useState("-");
    const [minimumReceived, setMinimumReceived] = useState("-");

    const chain =
        CHAINS.find(c => c.chainId === chainId) ||
        CHAINS[0];

    // =====================================================
    // LAUNCHPAD TOKENS (Uniswap v4 direct pools)
    // =====================================================
    const launched = useLaunchedTokens(chain, signer?.provider);

    // Opened from Explore: pre-select native coin -> the chosen launchpad token
    const { data: navData } = useNavigation();

    useEffect(() => {
        const id = navData?.launchId;
        if (!id || typeof id !== "string") return;
        const native = chain.tokens.find(t => t.address === "native");
        if (!native) return;
        setPayToken(native.symbol);
        setReceiveToken(id);
    }, [navData]); // eslint-disable-line react-hooks/exhaustive-deps

    type AnyToken = { symbol: string; address: string; decimals: number };

    function findLaunched(id: string): LaunchedToken | undefined {
        return launched.find(t => t.id === id);
    }

    function findToken(id: string): AnyToken | undefined {
        return chain.tokens.find(t => t.symbol === id) || findLaunched(id);
    }

    // Launchpad pools are native coin <-> token only.
    function v4Route(
        inId: string,
        outId: string
    ): { token: LaunchedToken; buy: boolean } | null {
        const a = findLaunched(inId);
        const b = findLaunched(outId);
        const inTok = chain.tokens.find(t => t.symbol === inId);
        const outTok = chain.tokens.find(t => t.symbol === outId);
        if (b && inTok && inTok.address === "native") return { token: b, buy: true };
        if (a && outTok && outTok.address === "native") return { token: a, buy: false };
        return null;
    }

    // =====================================================
    // REQUEST GUARD
    // =====================================================
    const requestIdRef = useRef(0);

    // =====================================================
    // RESERVE CACHE
    // =====================================================
    const reservesRef = useRef<{
        reserveIn: bigint;
        reserveOut: bigint;
    } | null>(null);

    const SWAP_FEE_BPS = 30n; // 0.30%

    function localAmountOut(
        amountIn: bigint,
        reserveIn: bigint,
        reserveOut: bigint
    ): bigint {

        if (
            amountIn <= 0n ||
            reserveIn <= 0n ||
            reserveOut <= 0n
        ) {
            return 0n;
        }

        const amountInAfterFee =
            amountIn * (10_000n - SWAP_FEE_BPS);

        const numerator =
            amountInAfterFee * reserveOut;

        const denominator =
            reserveIn * 10_000n + amountInAfterFee;

        return numerator / denominator;
    }

    // =====================================================
    // FORMAT BALANCE
    // =====================================================
    function formatBalance(
        value: bigint,
        decimals: number
    ): string {

        const formatted =
            ethers.formatUnits(
                value,
                decimals
            );

        const [integer, fraction] =
            formatted.split(".");

        if (!fraction) {
            return integer;
        }

        const trimmed =
            fraction.slice(0, 7);

        return trimmed.length > 0
            ? `${integer}.${trimmed}`
            : integer;
    }

    // =====================================================
    // WARM RESERVE CACHE
    // =====================================================
    function resolvePairTokenAddress(token: { address: string }): string {
        return token.address === "native"
            ? chain.wrappedNative
            : token.address;
    }

    useEffect(() => {

        let cancelled = false;

        reservesRef.current = null;

        async function warmReserves() {

            if (!signer?.provider || !chain) return;

            const tokenIn =
                findToken(payToken);

            const tokenOut =
                findToken(receiveToken);

            if (!tokenIn || !tokenOut) return;
            if (findLaunched(payToken) || findLaunched(receiveToken)) return;

            try {

                const tokenInAddr = resolvePairTokenAddress(tokenIn);
                const tokenOutAddr = resolvePairTokenAddress(tokenOut);

                const pairAddress = computePairAddress(
                    chain.factory,
                    tokenInAddr,
                    tokenOutAddr
                );

                const pair = new ethers.Contract(
                    pairAddress,
                    [
                        "function token0() view returns (address)",
                        "function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 lastUpdatedAt)"
                    ],
                    signer.provider
                );

                const [pairToken0, reserves] = await Promise.all([
                    pair.token0(),
                    pair.getReserves()
                ]);

                if (cancelled) return;

                const isTokenInToken0 =
                    pairToken0.toLowerCase() === tokenInAddr.toLowerCase();

                reservesRef.current = isTokenInToken0
                    ? { reserveIn: BigInt(reserves[0]), reserveOut: BigInt(reserves[1]) }
                    : { reserveIn: BigInt(reserves[1]), reserveOut: BigInt(reserves[0]) };

            } catch {
                reservesRef.current = null;
            }

        }

        warmReserves();

        return () => {
            cancelled = true;
        };

    }, [chain?.key, payToken, receiveToken, signer, launched]);

    // =====================================================
    // INSTANT LOCAL ESTIMATE
    // =====================================================
    useEffect(() => {

        if (
            !payAmount ||
            Number(payAmount) <= 0 ||
            !reservesRef.current ||
            !chain
        ) {
            return;
        }

        const tokenIn =
            findToken(payToken);

        const tokenOut =
            findToken(receiveToken);

        if (!tokenIn || !tokenOut) return;

        try {

            const amountInParsed =
                ethers.parseUnits(payAmount, tokenIn.decimals);

            const { reserveIn, reserveOut } = reservesRef.current;

            const estimatedOut =
                localAmountOut(amountInParsed, reserveIn, reserveOut);

            if (estimatedOut <= 0n) return;

            setReceiveAmount(
                ethers.formatUnits(estimatedOut, tokenOut.decimals)
            );

            const unitIn =
                ethers.parseUnits("1", tokenIn.decimals);

            const unitOut =
                localAmountOut(unitIn, reserveIn, reserveOut);

            setPrice(
                `1 ${tokenLabel(payToken)} = ${Number(ethers.formatUnits(unitOut, tokenOut.decimals)).toFixed(4)} ${tokenLabel(receiveToken)}`
            );

            const minRecv =
                (Number(ethers.formatUnits(estimatedOut, tokenOut.decimals)) * 0.995).toFixed(6);

            setMinimumReceived(`${minRecv} ${tokenLabel(receiveToken)}`);
            setPriceImpact("< 0.01%");

        } catch {
            // ignore
        }

    }, [payAmount, payToken, receiveToken, chain?.key]);

    // =====================================================
    // FETCH BALANCES & QUOTE
    // =====================================================
    const refreshBalances = useCallback(
        async () => {

            const myRequestId = ++requestIdRef.current;
            const isStale = () => requestIdRef.current !== myRequestId;

            if (
                !signer ||
                !address ||
                !chain
            ) {
                setPayBalance("0");
                setReceiveBalance("0");
                return;
            }

            try {

                const provider =
                    signer.provider;

                if (!provider) return;

                const tokenIn =
                    findToken(payToken);

                const tokenOut =
                    findToken(receiveToken);

                // PAY TOKEN BALANCE
                if (tokenIn) {
                    if (
                        tokenIn.address === "native"
                    ) {
                        const bal =
                            await provider.getBalance(
                                address
                            );

                        if (isStale()) return;

                        setPayBalance(
                            formatBalance(
                                bal,
                                tokenIn.decimals
                            )
                        );
                    } else {
                        const erc20 =
                            new ethers.Contract(
                                tokenIn.address,
                                [
                                    "function balanceOf(address owner) view returns (uint256)"
                                ],
                                provider
                            );

                        const bal =
                            await erc20.balanceOf(
                                address
                            );

                        if (isStale()) return;

                        setPayBalance(
                            formatBalance(
                                bal,
                                tokenIn.decimals
                            )
                        );
                    }
                }

                // RECEIVE TOKEN BALANCE
                if (tokenOut) {
                    if (
                        tokenOut.address === "native"
                    ) {
                        const bal =
                            await provider.getBalance(
                                address
                            );

                        if (isStale()) return;

                        setReceiveBalance(
                            formatBalance(
                                bal,
                                tokenOut.decimals
                            )
                        );
                    } else {
                        const erc20 =
                            new ethers.Contract(
                                tokenOut.address,
                                [
                                    "function balanceOf(address owner) view returns (uint256)"
                                ],
                                provider
                            );

                        const bal =
                            await erc20.balanceOf(
                                address
                            );

                        if (isStale()) return;

                        setReceiveBalance(
                            formatBalance(
                                bal,
                                tokenOut.decimals
                            )
                        );
                    }
                }

                // QUOTE
                if (
                    tokenIn &&
                    tokenOut &&
                    payAmount &&
                    Number(payAmount) > 0
                ) {

                    // ---------- Launchpad (Uniswap v4) quote ----------
                    if (findLaunched(payToken) || findLaunched(receiveToken)) {

                        const route = v4Route(payToken, receiveToken);

                        if (!route || !chain.launchpad) {
                            setReceiveAmount("");
                            setPrice("-");
                            setMinimumReceived("-");
                            setPriceImpact("-");
                            return;
                        }

                        const v4 = getV4Router(provider, chain.launchpad.router);
                        const amountIn = ethers.parseUnits(payAmount, tokenIn.decimals);
                        const probe = amountIn >= 100n ? amountIn / 100n : amountIn;

                        const [out, probeOut] = await Promise.all([
                            v4.quote.staticCall(route.token.key, route.buy, amountIn),
                            v4.quote.staticCall(route.token.key, route.buy, probe)
                        ]);

                        if (isStale()) return;

                        const outBig = BigInt(out);
                        const probeBig = BigInt(probeOut);

                        setReceiveAmount(ethers.formatUnits(outBig, tokenOut.decimals));

                        const inF = Number(ethers.formatUnits(amountIn, tokenIn.decimals));
                        const outF = Number(ethers.formatUnits(outBig, tokenOut.decimals));
                        if (inF > 0) {
                            setPrice(`1 ${tokenLabel(payToken)} = ${(outF / inF).toFixed(6)} ${tokenLabel(receiveToken)}`);
                        }

                        setMinimumReceived(
                            `${(outF * 0.995).toFixed(6)} ${tokenLabel(receiveToken)}`
                        );

                        if (probeBig > 0n && outBig > 0n) {
                            const spot = Number(probeBig) / Number(probe);
                            const exec = Number(outBig) / Number(amountIn);
                            const impact = Math.max(0, (1 - exec / spot) * 100);
                            setPriceImpact(
                                impact < 0.01 ? "< 0.01%" : `${impact.toFixed(2)}%`
                            );
                        } else {
                            setPriceImpact("-");
                        }

                        return;
                    }

                    const router =
                        getRouter(
                            signer,
                            chain.router
                        );

                    const amountInParsed =
                        ethers.parseUnits(
                            payAmount,
                            tokenIn.decimals
                        );

                    const path = [
                        tokenIn.address === "native"
                            ? chain.wrappedNative
                            : tokenIn.address,
                        tokenOut.address === "native"
                            ? chain.wrappedNative
                            : tokenOut.address
                    ];

                    const [
                        amounts,
                        unitAmounts
                    ] = await Promise.all([
                        router.getAmountsOut(
                            amountInParsed,
                            path
                        ),
                        router.getAmountsOut(
                            ethers.parseUnits(
                                "1",
                                tokenIn.decimals
                            ),
                            path
                        )
                    ]);

                    if (isStale()) return;

                    const amountOutParsed =
                        amounts[
                            amounts.length - 1
                        ];

                    const formattedOut =
                        ethers.formatUnits(
                            amountOutParsed,
                            tokenOut.decimals
                        );

                    setReceiveAmount(
                        formattedOut
                    );

                    const unitPrice =
                        ethers.formatUnits(
                            unitAmounts[
                                unitAmounts.length - 1
                            ],
                            tokenOut.decimals
                        );

                    setPrice(
                        `1 ${tokenLabel(payToken)} = ${Number(unitPrice).toFixed(4)} ${tokenLabel(receiveToken)}`
                    );

                    const minRecv =
                        (
                            Number(formattedOut) *
                            0.995
                        ).toFixed(6);

                    setMinimumReceived(
                        `${minRecv} ${tokenLabel(receiveToken)}`
                    );

                    setPriceImpact(
                        "< 0.01%"
                    );

                } else {

                    setReceiveAmount("");
                    setPrice("-");
                    setMinimumReceived("-");
                    setPriceImpact("-");

                }

            } catch (err) {
                if (isStale()) return;
                console.error("Error updating quote/balances:", err);
            }

        },
        [
            signer,
            address,
            chain,
            payToken,
            receiveToken,
            payAmount,
            launched
        ]
    );

    // =====================================================
    // RESET SAAT CHAIN / TOKEN BERGANTI
    // =====================================================
    useEffect(() => {
        setPayBalance("-");
        setReceiveBalance("-");
    }, [chain?.key, payToken, receiveToken]);

    // =====================================================
    // AUTO REFRESH
    // =====================================================
    useEffect(() => {

        const debounce =
            setTimeout(() => {
                refreshBalances();
            }, 300);

        const interval =
            setInterval(
                refreshBalances,
                10000
            );

        return () => {
            clearTimeout(debounce);
            clearInterval(interval);
        };

    }, [refreshBalances]);

    // =====================================================
    // SWAP EXECUTION
    // =====================================================
    async function executeSwap() {

        if (
            !signer ||
            !chain ||
            !address
        ) {
            return;
        }

        try {

            setLoading(true);

            const tokenIn =
                findToken(payToken);

            const tokenOut =
                findToken(receiveToken);

            if (!tokenIn || !tokenOut) {
                throw new Error(
                    "Selected tokens not found"
                );
            }

            const router =
                getRouter(
                    signer,
                    chain.router
                );

            const amountIn =
                ethers.parseUnits(
                    payAmount,
                    tokenIn.decimals
                );

            const provider =
                signer.provider;

            if (!provider) {
                throw new Error(
                    "Provider not found"
                );
            }

            const latestBlock =
                await provider.getBlock(
                    "latest"
                );

            if (!latestBlock) {
                throw new Error(
                    "Cannot get latest block"
                );
            }

            const deadline =
                Number(
                    latestBlock.timestamp
                ) + 1800;

            const path = [
                tokenIn.address === "native"
                    ? chain.wrappedNative
                    : tokenIn.address,
                tokenOut.address === "native"
                    ? chain.wrappedNative
                    : tokenOut.address
            ];

            // ---------- Launchpad (Uniswap v4) swap ----------
            if (findLaunched(payToken) || findLaunched(receiveToken)) {

                const route = v4Route(payToken, receiveToken);

                if (!route || !chain.launchpad) {
                    throw new Error(
                        "Launchpad tokens can only be swapped against the native coin"
                    );
                }

                const v4 = getV4Router(signer, chain.launchpad.router);

                const quoted: bigint = BigInt(
                    await v4.quote.staticCall(route.token.key, route.buy, amountIn)
                );

                // 0.5% slippage tolerance, same as the displayed minimum received
                const minOut = (quoted * 995n) / 1000n;

                let v4Tx;

                if (route.buy) {
                    v4Tx = await v4.buy(
                        route.token.key,
                        minOut,
                        deadline,
                        address,
                        { value: amountIn }
                    );
                } else {
                    const tokenContract = new ethers.Contract(
                        route.token.address,
                        [
                            "function allowance(address owner, address spender) view returns (uint256)",
                            "function approve(address spender, uint256 amount) returns (bool)"
                        ],
                        signer
                    );

                    const allowance = await tokenContract.allowance(
                        address,
                        chain.launchpad.router
                    );

                    if (allowance < amountIn) {
                        const approveTx = await tokenContract.approve(
                            chain.launchpad.router,
                            amountIn
                        );
                        await approveTx.wait();
                    }

                    v4Tx = await v4.sell(
                        route.token.key,
                        amountIn,
                        minOut,
                        deadline,
                        address
                    );
                }

                setPayAmount("");
                setReceiveAmount("");

                await refreshBalances();

                return v4Tx;
            }

            let txResponse;

            if (
                tokenIn.address === "native"
            ) {
                txResponse =
                    await swapExactETHForTokens(
                        router,
                        0n,
                        path,
                        address,
                        deadline,
                        amountIn
                    );
            } else {

                const tokenContract =
                    new ethers.Contract(
                        tokenIn.address,
                        [
                            "function allowance(address owner, address spender) view returns (uint256)",
                            "function approve(address spender, uint256 amount) returns (bool)"
                        ],
                        signer
                    );

                const allowance =
                    await tokenContract.allowance(
                        address,
                        chain.router
                    );

                if (
                    allowance < amountIn
                ) {
                    const approveTx =
                        await tokenContract.approve(
                            chain.router,
                            ethers.MaxUint256
                        );

                    await approveTx.wait();
                }

                if (
                    tokenOut.address === "native"
                ) {
                    txResponse =
                        await swapExactTokensForETH(
                            router,
                            amountIn,
                            0n,
                            path,
                            address,
                            deadline
                        );
                } else {
                    txResponse =
                        await swapExactTokensForTokens(
                            router,
                            amountIn,
                            0n,
                            path,
                            address,
                            deadline
                        );
                }
            }

            setPayAmount("");
            setReceiveAmount("");

            await refreshBalances();

            return txResponse;

        } catch (err) {
            console.error(err);
            throw err;
        } finally {
            setLoading(false);
        }
    }

    // =====================================================
    // RETURN
    // =====================================================
    return {
        payToken,
        receiveToken,
        setPayToken,
        setReceiveToken,
        payAmount,
        receiveAmount,
        setPayAmount,
        setReceiveAmount,
        payBalance,
        receiveBalance,
        price,
        priceImpact,
        minimumReceived,
        executeSwap,
        refreshBalances,
        loading
    };
}