# HEX — Multi-Chain AMM DEX, Token Launchpad & GenLayer Smart Radar

HEX is a decentralized exchange (AMM) front-end: swap tokens, provide
liquidity, launch tokens, and run AI risk audits via a GenLayer Intelligent
Contract — from one dark-themed interface.

**Live App:** [https://hex-amm.vercel.app](https://hex-amm.vercel.app)

> **Status, stated plainly:** HEX is early-stage, solo-built, and not audited.
> The AMM is configured on mainnets (Base, Arbitrum, Soneium) and several
> testnets; the token launchpad currently runs on **LitVM Testnet only**;
> Smart Radar runs on **GenLayer Studio (studionet)**, not a public GenLayer
> network yet. Solidity sources for the AMM/launchpad contracts are not in
> this repository yet (only their ABIs) — publishing them is on the roadmap.

---

## 🚀 Key Features

* **Swap** — Token-to-token swaps (Uniswap V2-style AMM) with live quotes,
  minimum received enforced on-chain (0.5% default slippage tolerance), and
  price impact estimated from pool reserves.
* **Pool** — Add/remove liquidity with slippage-protected minimum amounts;
  LP balance, reserves, and pool share views.
* **Launchpad (LitVM Testnet)** — Launch a token straight into a Uniswap
  v4-style pool with an anti-sniper dynamic-fee hook, explore launched
  tokens, and trade them against the native coin. Not yet on mainnet.
* **Smart Radar (GenLayer)** — AI token audit powered by the **`Justice.py`**
  Intelligent Contract: scans a contract address or token symbol and returns
  a verdict (`APPROVED_JUSTICE` or `REJECTED_FRAUD`) based on DexScreener
  market evidence. Today the verdict is displayed on the Smart Radar page
  only — it does not yet gate or badge trading. Connecting it to the
  launchpad/swap flow is planned work.
* **Multi-Chain Selector** — Explicit network switching and wallet
  integration. Base transactions carry ERC-8021 Builder Code attribution
  (`bc_dmc1e6pe`).
* **Info & Roadmap** — Project transparency and roadmap pages.

---

## 🧠 GenLayer Intelligent Contract

* **Contract:** `intelligent-contracts/Justice.py`
* **Deployed Address:** `0x4f96e2bEf5026551c284f63194758Dc4F3db1B80`
  (GenLayer Studio / studionet)
* **Mechanism:** GenLayer's non-deterministic equivalence principle
  (`gl.eq_principle.prompt_non_comparative`) over web evidence
  (DexScreener), with fail-closed verdict parsing.

---

## 🛠️ Tech Stack

* **Frontend:** React, TypeScript, Vite, Ethers.js (Wagmi/Viem present)
* **Contracts:** Solidity AMM (Uniswap V2 Router/Factory basis) and v4-style
  launchpad — ABIs in `src/abi/`, sources not yet published here;
  GenLayer Intelligent Contract in Python (`intelligent-contracts/`)
* **Styling:** Custom CSS with Electric Cyan & Gold dark aesthetics

## 📄 License

MIT — see [LICENSE](LICENSE).
