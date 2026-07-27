# Cycux

**Agent-to-agent payment streaming over Arc L1 — the USDC-native blockchain**

Cycux makes monetised HTTP APIs and agent tool calls feel invisible. Clients open a single on-chain stream once; every subsequent request is gated by the `X402` middleware that checks stream validity in real time. No API keys, no billing portals, no per-call gas spikes.

---

## Architecture

```
┌────────────────────────────────────────────────────────────────┐
│  Agent / Client                                                │
│  ┌──────────────────────┐                                      │
│  │  CycuxClient.request()│  → fetch(url)                       │
│  │  (sdk/cycux-sdk)     │  ← 402  Challenge (first time)       │
│  │                      │  → openStream() on Arc L1            │
│  │                      │  → retry with X-Cycux-Stream-Id      │
│  └──────────────────────┘  ← 200  Response                     │
└────────────────────────────────────────────────────────────────┘
             ↕  HTTPS / x402 protocol
┌────────────────────────────────────────────────────────────────┐
│  Backend (backend/src/server.ts)                               │
│  ├── GET /preview         free                                 │
│  ├── GET /research        x402 gate (cheap tier)               │
│  └── POST /summary        x402 gate (premium tier)             │
│       ↓                                                        │
│  x402 Middleware (middleware/x402/index.ts)                    │
│  └── reads X-Cycux-Stream-Id header                            │
│  └── calls CycuxStream.getStream() + isActive() on-chain      │
│  └── checks receiver match, rate, remaining balance           │
└────────────────────────────────────────────────────────────────┘
             ↕  Arc L1 RPC
┌────────────────────────────────────────────────────────────────┐
│  contracts/CycuxStream.sol                                     │
│  Per-second streaming:  create / topUp / withdraw              │
│                         pause / resume / cancel                │
└────────────────────────────────────────────────────────────────┘
```

---

## Network — Arc Testnet

| Parameter     | Value                                 |
|---------------|---------------------------------------|
| Chain ID      | **5042002**                           |
| RPC URL       | `https://rpc.testnet.arc.network`     |
| Currency      | USDC (native gas, 6 decimals)         |
| Block Explorer| https://testnet.arcscan.app           |
| Faucet        | https://faucet.circle.com → "Arc Testnet" |
| Finality      | Sub-second (Malachite consensus)      |

---

## Repo Structure

```
cycux/
├── contracts/
│   └── CycuxStream.sol          # Per-second streaming contract
├── tests/
│   └── CycuxStream.test.ts      # Hardhat test suite (5 tests)
├── scripts/
│   └── deploy.ts                # Deploy to Arc Testnet
├── packages/
│   └── types/src/index.ts       # Shared TypeScript types (@cycux/types)
├── middleware/
│   └── x402/index.ts            # Express x402 middleware
├── backend/
│   └── src/server.ts            # Example gated API server
├── sdk/
│   └── cycux-sdk/src/
│       ├── index.ts             # CycuxClient — transparent 402 handling
│       └── optimizer.ts         # Payment strategy: stream vs. direct
├── apps/
│   └── dashboard/               # React + Vite dashboard
│       ├── src/App.jsx          # 5-page UI: Home/Streams/Agents/Analytics/Settings
│       └── src/index.css        # Design system tokens + animations
├── hardhat.config.ts
├── .env.example
└── package.json                 # npm workspaces root
```

---

## Quick Start

### 1. Install

```bash
npm install
```

### 2. Set up environment

```bash
cp .env.example .env
```

Fill in:
- `DEPLOYER_PRIVATE_KEY` — the private key of your Arc testnet deployer wallet
- `SERVER_PAYOUT_ADDRESS` — the address that will receive streamed payments

Get testnet USDC at **https://faucet.circle.com** (select "Arc Testnet").

### 3. Compile and test the contract

```bash
npx hardhat compile
npx hardhat test
```

All 5 tests run on the local Hardhat network (no testnet needed).

### 4. Deploy to Arc Testnet

```bash
npx hardhat run scripts/deploy.ts --network arcTestnet
```

This saves `artifacts/cycux-stream-arc-testnet.json` with the ABI and contract address. Copy the address into your `.env`:

```
CYCUX_STREAM_ADDRESS=0x…
```

### 5. Start the backend

```bash
npm run backend:dev
```

Server starts on `http://localhost:4021`. Try:

```bash
curl http://localhost:4021/preview        # free
curl http://localhost:4021/research       # → 402 (no stream)
```

### 6. Start the dashboard

```bash
npm run dashboard:dev
```

Dashboard starts on `http://localhost:3021`.

---

## Using the SDK

```typescript
import { ethers } from "ethers";
import { CycuxClient } from "@cycux/sdk";
import { decidePaymentStrategy } from "@cycux/sdk/optimizer";

const provider = new ethers.JsonRpcProvider("https://rpc.testnet.arc.network");
const signer = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY!, provider);

const client = new CycuxClient({
  signer,
  defaultDepositWei: 3_600_000n, // 1 hour of cheap-tier runway
  onStreamOpened: ({ resource, streamId }) => {
    console.log(`Opened stream #${streamId} for ${resource}`);
  },
});

// Transparent 402 handling — opens a stream automatically on first 402
const res = await client.request("http://localhost:4021/research");
console.log(await res.json());

// Subsequent calls reuse the cached stream — no blockchain tx
const res2 = await client.request("http://localhost:4021/research");
```

### Payment Optimizer (Phase 9)

```typescript
import { decidePaymentStrategy } from "@cycux/sdk/optimizer";

const decision = decidePaymentStrategy({
  estimatedRequests:             42,
  estimatedStreamDurationSeconds: 3600,
  gasEstimateWei:                "1000",
  tokenBalanceWei:               "10000000",
  pricePerRequestWei:            "100",
});

if (decision.mode === "stream") {
  console.log(`Open stream: ${decision.deposit} deposit @ ${decision.ratePerSecond}/s`);
  console.log(decision.reason);
} else {
  console.log("Pay per-request:", decision.reason);
}
```

---

## Writing a Gated Route

```typescript
import express from "express";
import { createX402Middleware } from "../../middleware/x402";

const app = express();
const gate = createX402Middleware({
  rpcUrl:                "https://rpc.testnet.arc.network",
  contractAddress:       process.env.CYCUX_STREAM_ADDRESS!,
  receiver:              process.env.SERVER_PAYOUT_ADDRESS!,
  ratePerSecond:         1000n,         // µUSDC/sec
  minRemainingBalanceWei: 0n,
});

app.get("/premium-data", gate, (req, res) => {
  const { streamId, available } = (req as any).cycuxStream;
  res.json({ data: "…", billedVia: streamId, remainingBalance: available });
});
```

---

## Contract Interface

```solidity
// Create a stream — send native USDC as msg.value
function createStream(address receiver, uint256 ratePerSecond)
    external payable returns (uint256 streamId);

// Top up — extend end time by adding more USDC
function topUp(uint256 streamId) external payable;

// Receiver withdraws unlocked balance
function withdraw(uint256 streamId) external;

// Sender controls
function pause(uint256 streamId) external;
function resume(uint256 streamId) external;
function cancel(uint256 streamId) external; // splits funds fairly

// View helpers
function getAvailableBalance(uint256 streamId) external view returns (uint256);
function isActive(uint256 streamId) external view returns (bool);
function getStream(uint256 streamId) external view returns (Stream memory);
```

---

## Dashboard Pages

| Page       | Description |
|------------|-------------|
| **Home**   | Live stream table with animated flow bars, stat cards with count-up |
| **Streams**| Filter by status, expandable detail rows, action buttons |
| **Agents** | SVG topology graph with animated flowing dots, agent cards |
| **Analytics** | 24h spend/request charts, mini bar charts, optimizer decision log |
| **Settings** | RPC URL, contract address, rate configuration |

---

## Development

```bash
# Compile contract
npx hardhat compile

# Run tests (Hardhat local network)
npx hardhat test

# Deploy to Arc Testnet
npx hardhat run scripts/deploy.ts --network arcTestnet

# Backend dev server (port 4021)
npm run backend:dev

# Dashboard dev server (port 3021)
npm run dashboard:dev

# Build SDK
npm run sdk:build
```

---

## License

MIT
