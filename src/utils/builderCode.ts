import { BUILDER_CODE } from "../config/constants";

/**
 * Base Builder Code attribution (ERC-8021, schema 0).
 *
 * Suffix layout, parsed backwards from the end of the calldata:
 *   [ASCII codes, comma-separated][1-byte codes length][schema 0x00]
 *   [16-byte marker 0x8021 repeated 8 times]
 * e.g. "bc_b7k3p9da" ->
 *   0x62635f62376b3370396461 0b 00 80218021802180218021802180218021
 * (Base docs: docs.base.org/specifications/builder-codes/for-app-developers)
 *
 * The callee's ABI decoder ignores the trailing bytes, so appending the
 * suffix does not change contract execution; indexers read it off-chain.
 * Only append it on Base — other chains gain nothing from the attribution.
 */
export const BASE_CHAIN_ID = 8453;

const ERC8021_MARKER = "8021".repeat(8);

export function erc8021DataSuffix(codes: string[] = [BUILDER_CODE]): string {
    const joined = codes.join(",");
    if (joined.length === 0 || joined.length > 255) {
        throw new Error("ERC-8021 codes must be 1-255 bytes");
    }
    let hex = "";
    for (let i = 0; i < joined.length; i++) {
        const byte = joined.charCodeAt(i);
        if (byte > 0x7f) {
            throw new Error("ERC-8021 codes must be 7-bit ASCII");
        }
        hex += byte.toString(16).padStart(2, "0");
    }
    const length = joined.length.toString(16).padStart(2, "0");
    return `0x${hex}${length}00${ERC8021_MARKER}`;
}

export function appendBuilderCodeSuffix(
    data: string,
    chainId?: number | null
): string {
    if (chainId !== BASE_CHAIN_ID) return data;
    return data + erc8021DataSuffix().slice(2);
}

/**
 * Send a contract call, appending the Builder Code suffix to the calldata
 * when the transaction is on Base. Falls back to a plain contract call when
 * the runner cannot send raw transactions (e.g. read-only provider).
 */
export async function sendWithBuilderCode(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contract: any,
    method: string,
    args: unknown[],
    overrides: Record<string, unknown> | undefined,
    chainId?: number | null
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
    const signer = contract?.runner;
    if (
        chainId !== BASE_CHAIN_ID ||
        !signer ||
        typeof signer.sendTransaction !== "function" ||
        typeof contract[method]?.populateTransaction !== "function"
    ) {
        return overrides
            ? contract[method](...args, overrides)
            : contract[method](...args);
    }
    const tx = overrides
        ? await contract[method].populateTransaction(...args, overrides)
        : await contract[method].populateTransaction(...args);
    return signer.sendTransaction({
        ...tx,
        data: appendBuilderCodeSuffix(tx.data, chainId)
    });
}
