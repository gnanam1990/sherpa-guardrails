# Sherpa Guardrails

> Smart-contract-backed spend controls for autonomous agents — fund an agent budget in USDC, set hard caps, and let the contract enforce every payment.

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-monorepo-3178c6.svg)

## Overview

Sherpa Guardrails lets an operator fund an on-chain spend account with USDC, set hard limits, and hand an agent a restricted spender role. The agent can only move funds through the `SpendAccount` contract, which checks every cap before transferring USDC: valid spends execute and are logged on-chain, over-budget or disallowed spends are rejected and recorded as rejection events. The same policy rules are mirrored off-chain in TypeScript so agents and tooling can simulate and pre-screen a payment before it ever touches the chain.

It is built for teams running autonomous agents that need to spend money, but who do not want to give those agents unrestricted custody of a wallet.

## Features

- On-chain spend account (`SpendAccount`) enforcing per-transaction caps, daily caps, per-counterparty daily caps, a counterparty allowlist, pause, and agent revocation.
- Factory contract (`SpendAccountFactory`) for deploying agent spend accounts.
- Structured rejection reasons (e.g. `PER_TX_CAP_EXCEEDED`, `DAILY_CAP_EXCEEDED`, `COUNTERPARTY_CAP_EXCEEDED`, `COUNTERPARTY_BLOCKED`, `INSUFFICIENT_BALANCE`) emitted on-chain and decodable from the SDK.
- Off-chain policy engine that mirrors the contract rules for fast pre-checks and simulation.
- Deterministic natural-language payment-intent parser (regex/alias based, no external model) that turns text like "Pay 8 USDC to the x402 API provider" into a structured spend attempt.
- x402 payment-requirement guardrail that screens an x402 payment requirement against a policy before paying.
- Audit package summarizing approved/rejected spend events and prevented risk.
- Scenario simulator for running demo spend sequences against a policy.
- TypeScript SDK (`GuardrailsClient`) over viem for reading budget state, requesting spends, and querying on-chain audit events.
- HTTP API exposing policy evaluation, intent parsing, simulation, and x402 guarding.
- Vite dashboard for viewing approved and rejected spend events.

## Tech stack

- **Language:** TypeScript (ES2022, NodeNext) and Solidity 0.8.24.
- **Monorepo:** pnpm workspaces (`pnpm@9.15.9`); a `turbo.json` is present, though current root scripts and CI run with `pnpm -r`.
- **Contracts:** Foundry (forge), OpenZeppelin Contracts v5.
- **Chain access:** viem.
- **API:** Node.js built-in `node:http` server.
- **Dashboard:** Vite (vanilla TypeScript).
- **Testing:** Vitest (TypeScript), forge (Solidity).
- **Runtime:** Node.js 20.

## Architecture

```
packages/contracts   Solidity SpendAccount + SpendAccountFactory and Foundry tests
packages/policy      Off-chain mirror of the on-chain cap rules and decision engine
packages/intent      Deterministic natural-language payment-intent parser and guard flow
packages/x402        x402 payment-requirement guardrail (screens a requirement vs policy)
packages/audit       Audit records and prevented-risk summaries
packages/simulator   Scenario runner that replays spend attempts against a policy
packages/sdk         TypeScript SDK (@sherpa/guardrails) over viem
apps/api             HTTP API for policy evaluation, intent parsing, simulation, x402
apps/agent           Demo autonomous spending agent
apps/dashboard       Vite dashboard for approved/rejected spend events
scripts              Wallet, readiness, and testnet status helpers
docs                 Product, architecture, threat model, and runbook notes
```

The off-chain `policy` package is the source of truth shared by `intent`, `x402`, `simulator`, and the `api`; the on-chain `SpendAccount` contract enforces the same caps independently so the agent cannot bypass them.

## Getting started

### Prerequisites

- Node.js 20
- pnpm 9 (`pnpm@9.15.9`)
- [Foundry](https://book.getfoundry.sh/) (`forge`, `cast`) for contract build/test and testnet scripts
- Git submodules (the contracts use `forge-std`)

### Installation

```bash
git clone --recurse-submodules https://github.com/gnanam1990/sherpa-guardrails.git
cd sherpa-guardrails
pnpm install
cp .env.example .env
```

If you already cloned without submodules:

```bash
git submodule update --init --recursive
```

### Configuration

Environment variables are read from `.env` (mirror `.env.example`). Names and purpose only — never commit real secret values.

| Variable | Purpose |
| --- | --- |
| `ARC_TESTNET_RPC_URL` | RPC endpoint for the target chain |
| `ARC_TESTNET_WS_URL` | WebSocket endpoint |
| `ARC_CHAIN_ID` | Chain ID |
| `ARC_EXPLORER_URL` | Block explorer base URL |
| `ARC_USDC_ADDRESS` | USDC ERC-20 contract address |
| `DEPLOYER_PRIVATE_KEY` | Deployer key for contract scripts |
| `AGENT_PRIVATE_KEY` | Agent spender key (demo agent) |
| `OPERATOR_ADDRESS` | Operator address |
| `AGENT_ADDRESS` | Agent address |
| `COUNTERPARTY_ADDRESS` | Demo counterparty address |
| `SPEND_ACCOUNT_ADDRESS` | Deployed spend account address |
| `SPEND_PER_TX_CAP_BASE_UNITS` | Per-transaction cap (USDC base units) |
| `SPEND_DAILY_CAP_BASE_UNITS` | Daily cap (USDC base units) |
| `COUNTERPARTY_DAILY_CAP_BASE_UNITS` | Per-counterparty daily cap (USDC base units) |
| `DEMO_FUND_AMOUNT_BASE_UNITS` | Amount to fund the demo account (USDC base units) |
| `VITE_ARC_TESTNET_RPC_URL` | RPC URL exposed to the dashboard |
| `VITE_SPEND_ACCOUNT_ADDRESS` | Spend account address for the dashboard |
| `VITE_COUNTERPARTY_ADDRESS` | Counterparty address for the dashboard |
| `VITE_FROM_BLOCK` | Starting block for dashboard event queries |

`.env.example` also contains an `OPENAI_API_KEY` placeholder; it is reserved and not read by any current code path (the intent parser is fully deterministic).

### Running

```bash
# Contracts
pnpm contracts:build      # forge build
pnpm contracts:test       # forge test

# API (HTTP server, default http://localhost:8787)
pnpm api:dev

# Dashboard (Vite dev server)
pnpm --filter sherpa-dashboard dev

# Demo agent (runs in dry-run when AGENT_PRIVATE_KEY is unset)
pnpm --filter sherpa-demo-agent start

# Whole-workspace build / test
pnpm build
pnpm test
```

Testnet helpers (require a funded `.env` and Foundry):

```bash
pnpm wallets:demo         # generate demo wallets
pnpm testnet:status       # check chain/account status
pnpm testnet:deploy       # forge script DeployArc
pnpm testnet:configure    # forge script ConfigureDemo
pnpm testnet:fund         # cast send USDC transfer to the spend account
pnpm testnet:agent        # run the demo agent against the testnet
pnpm testnet:dashboard    # run the dashboard against the testnet
```

## Usage

### SDK

```ts
import { createGuardrailsClient } from "@sherpa/guardrails";

const client = createGuardrailsClient({
  spendAccount: process.env.SPEND_ACCOUNT_ADDRESS as `0x${string}`,
  rpcUrl: process.env.ARC_TESTNET_RPC_URL!,
  // agent signer config…
});

const budget = await client.state();
const result = await client.spend({
  counterparty: "0x…",
  amountBaseUnits: 8_000_000n, // 8 USDC (6 decimals)
  action: "x402_api_call",
});
const events = await client.auditEvents();
```

### API

The HTTP API (`apps/api`, default port `8787`) exposes:

| Method | Path | Purpose |
| --- | --- | --- |
| GET  | `/health` | Service health check |
| POST | `/intent/parse` | Parse natural-language payment text into a structured intent |
| POST | `/intent/evaluate` | Parse and evaluate an intent against a policy |
| POST | `/intent/demo` | Run the built-in demo intent flows |
| GET  | `/policy/demo` | Return the demo policy |
| POST | `/policy/evaluate` | Evaluate a single spend attempt against a policy |
| POST | `/simulate` | Evaluate a sequence of spend attempts |
| POST | `/simulate/demo` | Run the built-in demo simulation |
| POST | `/x402/guard` | Screen an x402 payment requirement against a policy |

## Testing

```bash
pnpm test                 # all TypeScript package tests (Vitest, via pnpm -r)
pnpm contracts:test       # Solidity tests (forge)
pnpm contracts:coverage   # forge coverage
```

The `policy`, `intent`, `x402`, `audit`, `simulator`, and `api` packages have Vitest suites; the contracts have Foundry tests (`packages/contracts/test`). The `agent` and `dashboard` apps do not yet have tests (their `test` scripts are placeholders).

## Project structure

```
.
├── apps/
│   ├── agent/         demo autonomous spending agent
│   ├── api/           node:http API
│   └── dashboard/     Vite dashboard
├── packages/
│   ├── audit/         audit + prevented-risk summaries
│   ├── contracts/     Solidity + Foundry
│   ├── intent/        NL intent parser
│   ├── policy/        off-chain policy engine
│   ├── sdk/           @sherpa/guardrails SDK
│   ├── simulator/     scenario runner
│   └── x402/          x402 guardrail
├── scripts/           wallet/readiness/testnet helpers
└── docs/              product, architecture, threat model, runbooks
```

## Status

Early-stage / MVP. The Solidity contracts, off-chain policy engine, intent parser, x402 guardrail, audit and simulator packages, SDK, HTTP API, demo agent, and dashboard are implemented and the TypeScript and Solidity test suites run. Contract deployment is driven by Foundry scripts and depends on a configured `.env`; no canonical deployed addresses are committed to this repo, so deployment status should be confirmed against your own environment. The `agent` and `dashboard` apps do not yet have automated tests, and the `OPENAI_API_KEY` placeholder in `.env.example` is currently unused.

Additional design and operational notes live in [`docs/`](docs/), including `ARCHITECTURE.md`, `THREAT_MODEL.md`, `ROADMAP.md`, and the testnet/deployment runbooks.

## License

MIT — declared in `package.json` and in the SPDX headers of the Solidity sources. Note: no standalone `LICENSE` file is currently present in the repository.
