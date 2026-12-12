// src/config/chain.ts

export interface Token {
    symbol: string;
    name: string;
    address: string;
    decimals: number;
    logo?: string;
    isWrappedNative?: boolean;
}

export interface Chain {
    key: string;
    chainId: number;
    chainName: string;
    rpcUrl: string;
    explorer: string;
    router: string;
    factory: string;
    feeSetter?: string;
    wrappedNative: string;
    nativeSymbol: string;
    multicall3?: string;
    sniperPair?: string;
    /** Uniswap v4 launchpad (HexLauncher). Chains without this field have no Launch feature. */
    launchpad?: {
        poolManager: string;
        launcher: string;
        router: string;
        hook: string;
        /** Full contract addresses of launchpad tokens that HEX marks as Official. */
        official?: string[];
    };
    tokens: Token[];
}

export const CHAINS: Chain[] = [

    // ============================================================
    // LITVM TESTNET
    // ============================================================

    {
        key: "litvm_testnet",
        chainId: 4441,
        chainName: "LitVM Testnet",
        rpcUrl: "https://rpc.testnet.liteforge.zeeve.net/",
        explorer: "https://explorer.testnet.liteforge.zeeve.net",
        router: "0xE4C47e2Ca4b53F87e5E015D9C4745158a8A563B2",
        factory: "0x6A2fF9D8B97774Ef73f9aa7859C5e147d4C34961",
        feeSetter: "",
        wrappedNative: "0xDaD1e2E48C08dC80F10db72DBeF2afbFdA1eB751",
        nativeSymbol: "ETH",
        multicall3: "0x05ECADF5D07f94e4533bEBa56d883f920cDC19e6",
        sniperPair: "0xb503D7D61687a8C748BF253eC89Fd176a21B7538",
        launchpad: {
            poolManager: "0xF6262135674CF8692106233b03eC43FD199b2457",
            launcher: "0xf3E2D2308108eE07Ba411484C25344C8b31dEF56",
            router: "0xFbB9B1935eF7B5Fe730Be2Ff6d03662B8f10aCff",
            hook: "0xc1F090bA5E678007E3Cb4bae76A5E8040C828080",
            // Official HEX token (launched from the Launchpad).
            official: ["0xBC52774cBDC6AEa0584CA1EA757c67f81605BB72"] // fill with the new HEX token address after launching it
        },
        tokens: [
            {
                symbol: "ETH",
                name: "Native ETH",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x2Fe9344EB404DF67B8CF9d1a3ACaAA646d706304",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x2B904ceb0bc91e3082553A71bDa99808e1F5535a",
                decimals: 6
            },
            {
                symbol: "HexWETH",
                name: "Hex Wrapped Ether",
                address: "0xDaD1e2E48C08dC80F10db72DBeF2afbFdA1eB751",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // BASE MAINNET (super)
    // ============================================================

    {
        key: "base",
        chainId: 8453,
        chainName: "Base Mainnet",
        rpcUrl: "https://mainnet.base.org",
        explorer: "https://basescan.org",
        router: "0x7b9Ce00950C4c26594BbD548e186f31835E7F2F6",
        factory: "0xd091bF55b6D61D428D951602D3725E26fa4552C9",
        feeSetter: "0x1992989135500057ddAf2E34B6e5e055BE881269",
        wrappedNative: "0x4200000000000000000000000000000000000006",
        nativeSymbol: "ETH",
        multicall3: "0xcA11bde05977b3631167028862b2a1f7257b56ad",
        sniperPair: "",
        tokens: [
            {
                symbol: "ETH",
                name: "Ether",
                address: "native",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0x32673dD716140FA1499bF0D31Edfa2401B0A53D5",
                decimals: 18
            },
            {
                symbol: "WETH",
                name: "Wrapped Ether",
                address: "0x4200000000000000000000000000000000000006",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // SONEIUM
    // ============================================================

    {
        key: "soneium",
        chainId: 1868,
        chainName: "Soneium",
        rpcUrl: "https://rpc.soneium.org/",
        explorer: "https://soneium.blockscout.com",
        router: "0xa962427805dEbCC5E53Eb51228a1eEFD8a4faC35",
        factory: "0x2637dd9822BcBD56EA14952bE698e902cdD2627B",
        feeSetter: "",
        wrappedNative: "0x6945468451fd4C43D80edE901D24015c5038620B",
        nativeSymbol: "ETH",
        multicall3: "0x9489be76c7F65bA4509A52C6571977c99242b4B4",
        sniperPair: "0xFB7629686e82f062b222153D74552504315Db7cf",
        tokens: [
            {
                symbol: "ETH",
                name: "Ether",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0xeDD09BBbB037dF25bcF696d3A7aB7Fee5993dFAb",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xd7b8c75573A30E04947DaE82B0aD14A9eD491a4F",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0xF34Fec5712Ef5f87471E86cc18a2c8056138fB09",
                decimals: 6
            },
            {
                symbol: "WETH",
                name: "Wrapped Native",
                address: "0x6945468451fd4C43D80edE901D24015c5038620B",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // ARBITRUM MAINNET
    // ============================================================

    {
        key: "arbitrum",
        chainId: 42161,
        chainName: "Arbitrum One",
        rpcUrl: "https://arb1.arbitrum.io/rpc",
        explorer: "https://arbiscan.io",
        router: "0xef61E7f44dEFEA32BC3AF7341955Ac97970eDC6c",
        factory: "0xb0ca885ec3573142Df23C0e8b6553C7A0f1476f7",
        feeSetter: "",
        wrappedNative: "0xE235144519047B00FC22976b51552142a3701434",
        nativeSymbol: "ETH",
        multicall3: "0xe3166beb986625C6d85Cbf36133EAb7b228F191c",
        sniperPair: "0x0617462C89Af5A8022E193658B7eeeb05d97c51a",
        tokens: [
            {
                symbol: "ETH",
                name: "Ether",
                address: "native",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xdB4096e4A7141cF4943544e1c964cE376F2c7325",
                decimals: 18
            },
            {
                symbol: "WETH",
                name: "Hex Wrapped Native",
                address: "0xE235144519047B00FC22976b51552142a3701434",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // TEQOIN
    // ============================================================

    {
        key: "teqoin",
        chainId: 420377,
        chainName: "TeQoin",
        rpcUrl: "https://rpc.teqoin.io",
        explorer: "https://testnet-blockscan.teqoin.io",
        router: "0x67eef973A9dE224137590262EA12cebdB7f4E99b",
        factory: "0x38f2BaEc058c98c78C4f4CAE517F823Fd5E2BA0C",
        feeSetter: "",
        wrappedNative: "0x06E209833e4E7715e534e45917febBeA94E80Cc0",
        nativeSymbol: "ETH",
        multicall3: "0xBe662F5C152DFcAacAB05Eccfb151cfaFE882895",
        sniperPair: "0xe67F2aC1ad016F16Ef97EE46f64f9B3ead60DD0A",
        tokens: [
            {
                symbol: "ETH",
                name: "Ether",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x82E7A3CCbAfCBE0E56dAa7F0e3CE7B696F3DBf79",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0x94561e9939cfB096b1490B34733cebDE107d89bE",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "USDT",
                address: "0x89eb90ea576ab0b207e2d596CFa3C06B78645744",
                decimals: 6
            },
            {
                symbol: "USDC",
                name: "USDC",
                address: "0xe819eb5be34b20f1fec012c0daf960397a0fb386",
                decimals: 6
            },
            {
                symbol: "DAI",
                name: "DAI",
                address: "0xb96a869c74be2ed561d95a77408505371f287d16",
                decimals: 18
            },
            {
                symbol: "WETH",
                name: "Wrapped Ether",
                address: "0x06E209833e4E7715e534e45917febBeA94E80Cc0",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // SOLARIOUS MAINNET
    // ============================================================

    {
        key: "solarious",
        chainId: 8733737,
        chainName: "Solarious",
        rpcUrl: "https://rpc.solarious.io/",
        explorer: "https://explorer.solarious.io",
        router: "0x1E42F9891431eCc396a9529613317490e6C5CD11",
        factory: "0x6Ad58C5C2b26e4b6e826fccA24A0523401aB749E",
        feeSetter: "",
        wrappedNative: "0x8dbfB6cCa331F123E9DD855AC4eE7d4A856afb18",
        nativeSymbol: "SOLAR",
        multicall3: "0xEe76874264F314a626aa5B626eBEfbFd2F713087",
        sniperPair: "0x2eFCB3F006c571af8ced56dA13ef990e28E146E1",
        tokens: [
            {
                symbol: "SOLAR",
                name: "Native SOLAR",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x9F95A80b5c26c74945Da96E24C79E50B1147724e",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0x5Cb383413c97Ea861d02229432425c76845D8aC1",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x1026b150F1a3355Ba157abb45552b563e4f48761",
                decimals: 6
            },
            {
                symbol: "WSOLAR",
                name: "Wrapped SOLAR",
                address: "0x8dbfB6cCa331F123E9DD855AC4eE7d4A856afb18",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // MACULATUS
    // ============================================================

    {
        key: "maculatus",
        chainId: 10778,
        chainName: "X1 (X1)",
        rpcUrl: "https://maculatus-rpc.x1eco.com/",
        explorer: "https://maculatus-scan.x1eco.com/",
        router: "0xfBAcCAF9B35AD2447f53A5d665E902d0de3b9747",
        factory: "0xeF33f7F3194538f7A93A0db8AD117aDe7A2fF6b4",
        feeSetter: "",
        wrappedNative: "0x13a674e5A2eAf4E19854F1382Fe0da06B076d546",
        nativeSymbol: "X1",
        multicall3: "0x0Ff96c5c80C383C15511A7f8AA29cC44D50b7Deb",
        sniperPair: "0x17d999Fd87b6Cb7C1f83c447d93EF50e10D80C54",
        tokens: [
            {
                symbol: "X1",
                name: "Native X1",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0xA34b1Dd8C963a26149c8a6174DC8280AF07F2EBd",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xb9e7BC6BF559B3b219580cCD8041dD964E2f33E2",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x69F5A2b61EB0371bEE7A0fF373706d3bFf5D34F8",
                decimals: 6
            },
            {
                symbol: "WX1",
                name: "Wrapped X1",
                address: "0x13a674e5A2eAf4E19854F1382Fe0da06B076d546",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // QMS TESTNET
    // ============================================================

    {
        key: "qms_testnet",
        chainId: 19480,
        chainName: "QMS Testnet",
        rpcUrl: "https://rpc.testnet.qms.finance",
        explorer: "https://testnet.qmsscan.io",
        router: "0x8cFd8C71561E96cfFad4dFb54DA262a5A63Fc762",
        factory: "0x9489be76c7F65bA4509A52C6571977c99242b4B4",
        feeSetter: "",
        wrappedNative: "0xF34Fec5712Ef5f87471E86cc18a2c8056138fB09",
        nativeSymbol: "QMS",
        multicall3: "0x6945468451fd4C43D80edE901D24015c5038620B",
        sniperPair: "0xa962427805dEbCC5E53Eb51228a1eEFD8a4faC35",
        tokens: [
            {
                symbol: "QMS",
                name: "Native QMS",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x004c56bd687ca867841aD8f9e1Ec25B5b47E90C4",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xeDD09BBbB037dF25bcF696d3A7aB7Fee5993dFAb",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0xd7b8c75573A30E04947DaE82B0aD14A9eD491a4F",
                decimals: 6
            },
            {
                symbol: "WQMS",
                name: "Wrapped QMS",
                address: "0xF34Fec5712Ef5f87471E86cc18a2c8056138fB09",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // ORBINUM TESTNET
    // ============================================================

    {
        key: "orbinum_testnet",
        chainId: 2700,
        chainName: "Orbinum Testnet",
        rpcUrl: "https://rpc-1.testnet.orbinum.io",
        explorer: "https://explorer.testnet.orbinum.network/",
        router: "0x38aA057E4836301F12bFA6c54f15A4ec76d8c8f4",
        factory: "0x44b7366D723601918BDF3C162A4bDeb02620170A",
        feeSetter: "",
        wrappedNative: "0xE0E2024040BfcE9958B680b614f8BB565a173644",
        nativeSymbol: "ORB",
        multicall3: "0x8d4ba4a06A2197964818c65C9245F3bFf51e6a65",
        sniperPair: "0xF3Fe485615C0FE7b8dA7F5c0bEeF475Ecb9a656a",
        tokens: [
            {
                symbol: "ORB",
                name: "Native ORB",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x6de61Deae917EAE5B2B5065af2E1f8F9dE50B22c",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xa5ba2B860aAF9de83106F634d81944b30928D7A9",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0xdFA91e4Bb76191ADAa627D5c4fB4aC04e74479fD",
                decimals: 6
            },
            {
                symbol: "WORB",
                name: "Wrapped ORB",
                address: "0xE0E2024040BfcE9958B680b614f8BB565a173644",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // AEREDIUM
    // ============================================================

    {
        key: "aeredium",
        chainId: 2237,
        chainName: "Aeredium Testnet",
        rpcUrl: "https://testnet.rpc.aeredium.io",
        explorer: "https://testnet.explorer.aeredium.io",
        router: "0xeaA90a86ED70d104B6f9Dd00f8472f4cA2Ff959e",
        factory: "0xaE05B802BB2CA0107288aBd32A8c6a2FECEdD646",
        feeSetter: "",
        wrappedNative: "0x1BcBD0B8C3cA6625624B2a29959Bb53229E70Fff",
        nativeSymbol: "ETH",
        multicall3: "0x4eC38fCE6DAb58848Ad0BF8dC8Af7feC89A30103",
        sniperPair: "0x45341A00cC53a72B7dA14162c425017d89364133",
        tokens: [
            {
                symbol: "ETH",
                name: "Native ETH",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0xB2D272048b5b861F5f240CC030C719067a425262",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0x653c5e59a122172b5868D60f458017F103437381",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x2d557140Fb78B44872799fb951E6cD229d84192e",
                decimals: 6
            },
            {
                symbol: "WETH",
                name: "Wrapped Ether",
                address: "0x1BcBD0B8C3cA6625624B2a29959Bb53229E70Fff",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // MAROO TESTNET
    // ============================================================

    {
        key: "maroo_testnet",
        chainId: 450815,
        chainName: "Maroo Testnet",
        rpcUrl: "https://rpc-testnet.maroo.io",
        explorer: "https://explorer-testnet.maroo.io",
        router: "0xa3914f69869FB3b6F3e54174079048C36c1F425b",
        factory: "0x336Fa82231A5A456809B66375d9c5f9f840C77Fb",
        feeSetter: "",
        wrappedNative: "0xF8e34b12e3f0a42Fa562A19D3AfE2aDa2ab61B82",
        nativeSymbol: "tOKRW",
        multicall3: "0x46c4c389c8a3C40114b3De5499eeB58c14296A71",
        sniperPair: "0xB3cb5Bdb35A96cE535CF6710AA11DADEdaD7D6B7",
        tokens: [
            {
                symbol: "tOKRW",
                name: "Native tOKRW",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x1aA6a0AE441400920630D43C8904DF83650E9303",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0x6a38CF0A4A69195dE0AdDB8e95659dc3727a118E",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x76847b66368f7cb36DC9b9f390D236Eb705B770e",
                decimals: 6
            },
            {
                symbol: "WtOKRW",
                name: "Wrapped tOKRW",
                address: "0xF8e34b12e3f0a42Fa562A19D3AfE2aDa2ab61B82",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // SVPCHAIN TESTNET
    // ============================================================

    {
        key: "svpchain_testnet",
        chainId: 2517,
        chainName: "SVPChain Testnet",
        rpcUrl: "https://svp-dataseed1-testnet.svpchain.org",
        explorer: "https://explorer.svpchain.com",
        router: "0x557B17B5453AE2450468F913E7bCf22B266ad458",
        factory: "0xd7eE2f6A9261a1Ca88758a2F07bb5dAFA1ec8FE1",
        feeSetter: "",
        wrappedNative: "0x7995e1a2c25dc7061A2bF9802b75B01b059D5Ed8",
        nativeSymbol: "SVP",
        multicall3: "0xf5269ec7452b71aA79e5eA9D2dEFbCeEF76d2c92",
        sniperPair: "0x8ed48227bEb02443fE1B641d104d746eE653fB01",
        tokens: [
            {
                symbol: "SVP",
                name: "Native SVP",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x26aA352bD4324AA507C924AF9EdD65B2c7BDC1c2",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xF04e426488A8679D6888ec9FB4922a98Dd2c17b0",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x8FEdA963AA318dC94403A413AA94271588B92d64",
                decimals: 6
            },
            {
                symbol: "WSVP",
                name: "Wrapped SVP",
                address: "0x7995e1a2c25dc7061A2bF9802b75B01b059D5Ed8",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // KRYVORA NETWORK TESTNET
    // ============================================================

    {
        key: "kryvora",
        chainId: 73829164,
        chainName: "Kryvora Network Testnet",
        rpcUrl: "https://rpc-testnet.kryvora.network",
        explorer: "https://explorer-testnet.kryvora.network",
        router: "0x26aA352bD4324AA507C924AF9EdD65B2c7BDC1c2",
        factory: "0xB74118A15E65757DA3f3365cC7357Dd7b9b6b926",
        feeSetter: "",
        wrappedNative: "0x5130434C878CfEc3eA130a5fD28791be62A355A1",
        nativeSymbol: "ETH",
        multicall3: "0x9aC0963ec91Ae7DC0A93a36b2b2A3A718f372FbA",
        sniperPair: "0xF04e426488A8679D6888ec9FB4922a98Dd2c17b0",
        tokens: [
            {
                symbol: "ETH",
                name: "Native ETH",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0xF5309c9Fc13180c2Ce3DEe78A04b1d7c490Bb7C9",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xa3914f69869FB3b6F3e54174079048C36c1F425b",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0xB3cb5Bdb35A96cE535CF6710AA11DADEdaD7D6B7",
                decimals: 6
            },
            {
                symbol: "WETH",
                name: "Hex Wrapped Native",
                address: "0x5130434C878CfEc3eA130a5fD28791be62A355A1",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // ORBAIC TESTNET
    // ============================================================

    {
        key: "orbaic_testnet",
        chainId: 88231,
        chainName: "ORBAIC Testnet",
        rpcUrl: "https://evm.testnet.orbaic.com",
        explorer: "https://explorer.testnet.orbaic.com",
        router: "0xa3914f69869FB3b6F3e54174079048C36c1F425b",
        factory: "0x336Fa82231A5A456809B66375d9c5f9f840C77Fb",
        feeSetter: "",
        wrappedNative: "0xF8e34b12e3f0a42Fa562A19D3AfE2aDa2ab61B82",
        nativeSymbol: "tACI",
        multicall3: "0x46c4c389c8a3C40114b3De5499eeB58c14296A71",
        sniperPair: "0xB3cb5Bdb35A96cE535CF6710AA11DADEdaD7D6B7",
        tokens: [
            {
                symbol: "tACI",
                name: "Native tACI",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x1aA6a0AE441400920630D43C8904DF83650E9303",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0x6a38CF0A4A69195dE0AdDB8e95659dc3727a118E",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x76847b66368f7cb36DC9b9f390D236Eb705B770e",
                decimals: 6
            },
            {
                symbol: "WtACI",
                name: "Wrapped tACI",
                address: "0xF8e34b12e3f0a42Fa562A19D3AfE2aDa2ab61B82",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // ZENITH EVM TESTNET
    // ============================================================

    {
        key: "zenith_testnet",
        chainId: 936485,
        chainName: "Zenith EVM Testnet",
        rpcUrl: "https://rpc.testnet.zenith.network/",
        explorer: "https://explorer.testnet.zenith.network/",
        router: "0x004c56bd687ca867841aD8f9e1Ec25B5b47E90C4",
        factory: "0x557B17B5453AE2450468F913E7bCf22B266ad458",
        feeSetter: "",
        wrappedNative: "0xDe206872B3e528724194A042E1f8c28D47811170",
        nativeSymbol: "ETH",
        multicall3: "0x9D02c1D684389D021bF2Cf73D1ba7C4652aB1F15",
        sniperPair: "0xeDD09BBbB037dF25bcF696d3A7aB7Fee5993dFAb",
        tokens: [
            {
                symbol: "ETH",
                name: "Native ETH",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x7995e1a2c25dc7061A2bF9802b75B01b059D5Ed8",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xf5269ec7452b71aA79e5eA9D2dEFbCeEF76d2c92",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0xd7eE2f6A9261a1Ca88758a2F07bb5dAFA1ec8FE1",
                decimals: 6
            },
            {
                symbol: "WETH",
                name: "Wrapped Ether",
                address: "0xDe206872B3e528724194A042E1f8c28D47811170",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    },

    // ============================================================
    // ARC MAINNET
    // ============================================================

    {
        key: "arc",
        chainId: 5042,
        chainName: "Arc Mainnet",
        rpcUrl: "https://rpc.mainnet.arc.io",
        explorer: "https://explorer.arc.io",
        router: "0x7C9EeA04092460408D0dE529172E68bE307dd5ca",
        factory: "0x2c5C5fdd0EdfaD0db43aB1549c18bfcd1Abdc5f0",
        feeSetter: "",
        wrappedNative: "0xabeA38b1CB638419199ed8a1aB53485Dac240e41",
        nativeSymbol: "USDC",
        multicall3: "0xDe933C3bFD7b2393f4B79c026184b1861A08ea36",
        sniperPair: "0x9667ef25a9C112839bA1768c4B223A4a6ac8093f",
        tokens: [
            {
                symbol: "USDC",
                name: "USDC (Native)",
                address: "native",
                decimals: 18
            },
            {
                symbol: "BTC",
                name: "Bitcoin",
                address: "0x9550eFDFbD781b065A48640978e16Af9ffF99510",
                decimals: 18
            },
            {
                symbol: "HEX",
                name: "HEX",
                address: "0xC63cDE8F82AB960e87B7395c16De2a09954b153b",
                decimals: 18
            },
            {
                symbol: "USDT",
                name: "Tether USD",
                address: "0x16Ebec178B8de57C9Ab7245fae778FCc592dff51",
                decimals: 6
            },
            {
                symbol: "WUSDC",
                name: "Hex Wrapped Native",
                address: "0xabeA38b1CB638419199ed8a1aB53485Dac240e41",
                decimals: 18,
                isWrappedNative: true
            }
        ]
    }

];