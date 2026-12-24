import "./Header.css";

import ChainWalletSelector from "../ChainWalletSelector/ChainWalletSelector";

import { useNavigation } from "../../context/NavigationContext";

export default function Header() {

    const {
        page,
        navigate
    } = useNavigation();

    return (
        <header className="header">

            {/* =====================================================
                LEFT / HEX LOGO
            ===================================================== */}

            <div className="headerLeft">

                <img
                    src="/hex.svg"
                    className="headerLogo"
                    alt="HEX"
                />

                <span className="headerTitle">
                    HEX
                </span>

            </div>

            {/* =====================================================
                CENTER MENU (Swap -> Pool -> Smart -> Roadmap)
            ===================================================== */}

            <nav className="headerMenu">

                {/* SWAP */}
                <button
                    className={`menuButton ${
                        page === "swap"
                            ? "active"
                            : ""
                    }`}
                    onClick={() =>
                        navigate("swap")
                    }
                >
                    Swap
                </button>

                {/* POOL */}
                <button
                    className={`menuButton ${
                        page === "pool"
                            ? "active"
                            : ""
                    }`}
                    onClick={() =>
                        navigate("pool")
                    }
                >
                    Pool
                </button>

                {/* EXPLORE */}
                <button
                    className={`menuButton ${
                        page === "explore"
                            ? "active"
                            : ""
                    }`}
                    onClick={() =>
                        navigate("explore")
                    }
                >
                    Explore
                </button>

                {/* LAUNCHPAD */}
                <button
                    className={`menuButton ${
                        page === "launch"
                            ? "active"
                            : ""
                    }`}
                    onClick={() =>
                        navigate("launch")
                    }
                >
                    Launchpad
                </button>

                {/* SMART */}
                <button
                    className={`menuButton ${
                        page === "smart"
                            ? "active"
                            : ""
                    }`}
                    onClick={() =>
                        navigate("smart")
                    }
                >
                    Smart
                </button>

                {/* ROADMAP */}
                <button
                    className={`menuButton ${
                        page === "roadmap"
                            ? "active"
                            : ""
                    }`}
                    onClick={() =>
                        navigate("roadmap")
                    }
                >
                    Roadmap
                </button>

            </nav>

            {/* =====================================================
                RIGHT / NETWORK + WALLET
            ===================================================== */}

            <div className="headerRight">

                <ChainWalletSelector />

            </div>

        </header>
    );
}