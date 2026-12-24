import { Contract, ethers } from "ethers";

import { useWallet } from "../context/WalletContext";
import { CHAINS } from "../config/chain";
import { DEFAULT_SLIPPAGE } from "../config/constants";
import { sendWithBuilderCode } from "../utils/builderCode";

import EasySwapRouter from "../abi/HexSwapRouter.json";
import EasySwapPair from "../abi/HexSwapPair.json";
import MockERC20 from "../abi/MockERC20.json";
import Hex from "../abi/Hex.json";

export function useLiquidity() {

    const {
        signer,
        provider,
        chainId,
        address
    } = useWallet();

    //------------------------------------------------
    // GET CHAIN
    //------------------------------------------------

    function getChain() {

        const chain = CHAINS.find(
            c => c.chainId === chainId
        );

        if (!chain) {
            throw new Error(
                `Unsupported chain: ${chainId}`
            );
        }

        return chain;
    }

    // Minimum amount enforced on-chain: desired/expected amount minus the
    // slippage tolerance (percent, e.g. 0.5). Clamped to a sane range.
    function minWithSlippage(
        amount: bigint,
        slippagePercent: number = DEFAULT_SLIPPAGE
    ): bigint {
        const pct = Math.min(Math.max(slippagePercent || 0, 0), 50);
        const keepBps = 10_000n - BigInt(Math.round(pct * 100));
        return (amount * keepBps) / 10_000n;
    }

    //------------------------------------------------
    // GET ROUTER
    //------------------------------------------------

    function getRouter() {

        if (!signer) {
            throw new Error(
                "Wallet not connected"
            );
        }

        const chain = getChain();

        if (!chain.router) {
            throw new Error(
                "Router address is missing"
            );
        }

        return new Contract(
            chain.router,
            EasySwapRouter,
            signer
        );
    }

    //------------------------------------------------
    // GET TOKEN
    //------------------------------------------------

    function getToken(
        token: string,
        isHex = false
    ) {

        if (!signer) {
            throw new Error(
                "Wallet not connected"
            );
        }

        if (!token) {
            throw new Error(
                "Token address is missing"
            );
        }

        return new Contract(
            token,
            isHex
                ? Hex.abi
                : MockERC20.abi,
            signer
        );
    }

    //------------------------------------------------
    // APPROVE TOKEN
    //------------------------------------------------

    async function approve(
        token: string,
        amount: bigint,
        isHex = false
    ) {

        if (!address) {
            throw new Error(
                "Wallet address missing"
            );
        }

        const chain = getChain();

        const contract = getToken(
            token,
            isHex
        );

        const allowance =
            await contract.allowance(
                address,
                chain.router
            );

        if (allowance >= amount) {
            return;
        }

        const tx =
            await contract.approve(
                chain.router,
                ethers.MaxUint256
            );

        return await tx.wait();
    }

    //------------------------------------------------
    // ADD TOKEN + ETH
    //------------------------------------------------

    async function addLiquidityETH(
        token: string,
        tokenAmount: bigint,
        nativeAmount: bigint,
        slippagePercent: number = DEFAULT_SLIPPAGE
    ) {

        if (!provider) {
            throw new Error(
                "Provider missing"
            );
        }

        if (!address) {
            throw new Error(
                "Wallet address missing"
            );
        }

        const router =
            getRouter();

        const block =
            await provider.getBlock(
                "latest"
            );

        if (!block) {
            throw new Error(
                "Unable to get latest block"
            );
        }

        const deadline =
            Number(block.timestamp) + 1800;

        const tx =
            await sendWithBuilderCode(
                router,
                "addLiquidityETH",
                [
                    token,
                    tokenAmount,
                    minWithSlippage(tokenAmount, slippagePercent),
                    minWithSlippage(nativeAmount, slippagePercent),
                    address,
                    deadline
                ],
                { value: nativeAmount },
                getChain().chainId
            );

        return await tx.wait();
    }

    //------------------------------------------------
    // ADD TOKEN + TOKEN
    //------------------------------------------------

    async function addLiquidity(
        tokenA: string,
        tokenB: string,
        amountA: bigint,
        amountB: bigint,
        slippagePercent: number = DEFAULT_SLIPPAGE
    ) {

        if (!provider) {
            throw new Error(
                "Provider missing"
            );
        }

        if (!address) {
            throw new Error(
                "Wallet address missing"
            );
        }

        const router =
            getRouter();

        const block =
            await provider.getBlock(
                "latest"
            );

        if (!block) {
            throw new Error(
                "Unable to get latest block"
            );
        }

        const deadline =
            Number(block.timestamp) + 1800;

        const tx =
            await sendWithBuilderCode(
                router,
                "addLiquidity",
                [
                    tokenA,
                    tokenB,
                    amountA,
                    amountB,
                    minWithSlippage(amountA, slippagePercent),
                    minWithSlippage(amountB, slippagePercent),
                    address,
                    deadline
                ],
                undefined,
                getChain().chainId
            );

        return await tx.wait();
    }

    //------------------------------------------------
    // REMOVE TOKEN + ETH
    //------------------------------------------------

    async function removeLiquidityETH(
        token: string,
        liquidity: bigint,
        pairAddress?: string
    ) {

        if (!provider) {
            throw new Error(
                "Provider missing"
            );
        }

        if (!signer) {
            throw new Error(
                "Signer missing"
            );
        }

        if (!address) {
            throw new Error(
                "Wallet address missing"
            );
        }

        if (!token) {
            throw new Error(
                "Token address is missing"
            );
        }

        if (!pairAddress) {
            throw new Error(
                "Pair address is missing"
            );
        }

        if (
            pairAddress ===
            ethers.ZeroAddress
        ) {
            throw new Error(
                "Invalid pair address"
            );
        }

        if (liquidity <= 0n) {
            throw new Error(
                "Liquidity amount must be greater than zero"
            );
        }

        //------------------------------------------------
        // CHAIN
        //------------------------------------------------

        const chain =
            getChain();

        //------------------------------------------------
        // ROUTER
        //------------------------------------------------

        const router =
            getRouter();

        //------------------------------------------------
        // LP TOKEN CONTRACT
        //------------------------------------------------

        const lpContract =
            new Contract(

                pairAddress,

                EasySwapPair,

                signer

            );

        //------------------------------------------------
        // CHECK LP BALANCE
        //------------------------------------------------

        const lpBalance =
            await lpContract.balanceOf(
                address
            );

        if (lpBalance < liquidity) {

            throw new Error(
                "Insufficient LP token balance"
            );

        }

        //------------------------------------------------
        // LP ALLOWANCE
        //------------------------------------------------

        const allowance =
            await lpContract.allowance(

                address,

                chain.router

            );

        //------------------------------------------------
        // APPROVE LP
        //------------------------------------------------

        if (allowance < liquidity) {

            const approveTx =
                await lpContract.approve(

                    chain.router,

                    ethers.MaxUint256

                );

            await approveTx.wait();

        }

        //------------------------------------------------
        // DEADLINE
        //------------------------------------------------

        const block =
            await provider.getBlock(
                "latest"
            );

        if (!block) {
            throw new Error(
                "Unable to get latest block"
            );
        }

        const deadline =
            Number(block.timestamp) + 1800;

        //------------------------------------------------
        // EXPECTED AMOUNTS -> MINIMUMS
        //
        // Expected share = reserves * liquidity / totalSupply,
        // read fresh from the pair; enforce it minus slippage
        // instead of accepting any amount.
        //------------------------------------------------

        const [pairToken0, reserves, totalSupply] = await Promise.all([
            lpContract.token0(),
            lpContract.getReserves(),
            lpContract.totalSupply()
        ]);

        if (totalSupply <= 0n) {
            throw new Error("Pair has no liquidity");
        }

        const expected0 = (BigInt(reserves[0]) * liquidity) / totalSupply;
        const expected1 = (BigInt(reserves[1]) * liquidity) / totalSupply;
        const tokenIsToken0 =
            String(pairToken0).toLowerCase() === token.toLowerCase();
        const expectedToken = tokenIsToken0 ? expected0 : expected1;
        const expectedNative = tokenIsToken0 ? expected1 : expected0;

        //------------------------------------------------
        // REMOVE LIQUIDITY
        //------------------------------------------------

        const tx =
            await sendWithBuilderCode(
                router,
                "removeLiquidityETH",
                [
                    token,
                    liquidity,
                    minWithSlippage(expectedToken),
                    minWithSlippage(expectedNative),
                    address,
                    deadline
                ],
                undefined,
                chain.chainId
            );

        //------------------------------------------------
        // WAIT TRANSACTION
        //------------------------------------------------

        return await tx.wait();
    }

    //------------------------------------------------

    return {

        approve,

        addLiquidity,

        addLiquidityETH,

        removeLiquidityETH

    };
}