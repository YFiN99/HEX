import { Contract } from "ethers";
import HexSwapRouter from "../abi/HexSwapRouter.json";
import { sendWithBuilderCode } from "../utils/builderCode";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getRouter(signerOrProvider: any, routerAddress: string) {
    return new Contract(
        routerAddress,
        HexSwapRouter,
        signerOrProvider
    );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getAmountsOut(router: any, amountIn: bigint, path: string[]) {
    return router.getAmountsOut(amountIn, path);
}

export async function swapExactETHForTokens(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    router: any,
    amountOutMin: bigint,
    path: string[],
    to: string,
    deadline: number,
    value: bigint,
    chainId?: number
) {
    // On Base this appends the ERC-8021 Builder Code suffix (bc_dmc1e6pe)
    // to the calldata; on other chains it sends the plain call.
    const tx = await sendWithBuilderCode(
        router,
        "swapExactETHForTokens",
        [amountOutMin, path, to, deadline],
        { value },
        chainId
    );
    return tx.wait();
}

export async function swapExactTokensForETH(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    router: any,
    amountIn: bigint,
    amountOutMin: bigint,
    path: string[],
    to: string,
    deadline: number,
    chainId?: number
) {
    const tx = await sendWithBuilderCode(
        router,
        "swapExactTokensForETH",
        [amountIn, amountOutMin, path, to, deadline],
        undefined,
        chainId
    );
    return tx.wait();
}

export async function swapExactTokensForTokens(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    router: any,
    amountIn: bigint,
    amountOutMin: bigint,
    path: string[],
    to: string,
    deadline: number,
    chainId?: number
) {
    const tx = await sendWithBuilderCode(
        router,
        "swapExactTokensForTokens",
        [amountIn, amountOutMin, path, to, deadline],
        undefined,
        chainId
    );
    return tx.wait();
}
