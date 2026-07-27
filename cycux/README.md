# Cycux

Agent-to-agent x402 streaming payment infrastructure for the ARC L1 ecosystem.

Cycux lets AI agents and APIs pay each other **per second, not per request**. A
resource returns HTTP 402 with a payment challenge; the Cycux SDK opens a
value-streaming contract on ARC, retries the request, and every subsequent
call against that resource is billed automatically until the stream is
closed. Agents in a multi-step workflow can pass a stream along to the next
agent, so a whole pipeline settles through one funded channel instead of N
separate transactions.

## Architecture

```text
                    Cycux Workspace
                           |
          +----------------+----------------+
          |                |                |
   Research Agent    Coding Agent    Finance Agent
          |                |                |
          +----------------+----------------+
                           |
                     Cycux SDK
                           |
                    x402 Middleware
                           |
                  CycuxStream Contract
                           |
                     ARC L1 Testnet
```

## Repository layout

```
cycux/
├── contracts/
│   └── CycuxStream.sol        # per-second streaming payment contract
├── scripts/
│   └── deploy.ts              # deploy + save ABI/address to deployments/
├── tests/
│   └── CycuxStream.test.ts    # Hardhat test suite
├── middleware/x402/
│   └── index.ts                # Express middleware: verifies streams, emits 402
├── backend/src/
│   └── server.ts               # example protected API using the middleware
├── sdk/cycux-sdk/src/
│   ├── index.ts                 # CycuxClient: request(), openStream(), etc.
│   └── optimizer.ts             # direct-pay vs. stream heuristic
├── packages/types/src/
│   └── index.ts                 # shared TS types (StreamInfo, X402Challenge, ...)
├── apps/dashboard/src/
│   └── App.jsx                  # React dashboard (streams, spend, agents)
└── hardhat.config.ts
```

## 1. Setup

```bash
npm install
cp .env.example .env
# fill in DEPLOYER_PRIVATE_KEY, ARC_TESTNET_RPC_URL, ARC_TESTNET_CHAIN_ID
```

Get testnet funds from the ARC faucet, then confirm connectivity:

```bash
npx hardhat run scripts/deploy.ts --network arcTestnet
```

This deploys `CycuxStream.sol` and writes its address + ABI to
`deployments/arcTestnet.json`.

## 2. Smart contract

`CycuxStream.sol` tracks streams as:

```
sender, receiver, deposit, ratePerSecond, startTime, endTime,
withdrawn, pausedAt, pausedAccum, status
```

Core functions: `createStream`, `topUp`, `withdraw`, `pause`, `resume`,
`cancel`, `getAvailableBalance`, `isActive`. Pausing freezes unlock time
instead of losing it — `pausedAccum` tracks total paused duration so resuming
picks up exactly where it left off.

Run the test suite:

```bash
npx hardhat test
```

## 3. Protecting a resource (backend)

```bash
npm --workspace backend run dev
```

Set `CYCUX_STREAM_ADDRESS` and `SERVER_PAYOUT_ADDRESS` in `.env` first.
`GET /research` and `POST /summary` are gated by `createX402Middleware`,
each with its own required `ratePerSecond`. `GET /preview` stays free — that
pattern (free preview + gated depth) is the expected shape for most agent
tool endpoints.

## 4. Calling a gated resource (SDK)

```ts
import { ethers } from "ethers";
import { CycuxClient } from "@cycux/sdk";

const signer = new ethers.Wallet(process.env.AGENT_PRIVATE_KEY!, provider);
const cycux = new CycuxClient({ signer });

// First call: gets a 402, opens a stream, retries automatically.
const res = await cycux.request("https://api.example.com/research");
const data = await res.json();

// Subsequent calls to the same resource reuse the cached stream —
// no extra on-chain transaction until it runs low or expires.
const res2 = await cycux.request("https://api.example.com/research");
```

For direct agent-to-agent payment (no HTTP round trip), use `openStream`
directly against another agent's address and let that agent's own logic
verify and withdraw against it.

## 5. Payment strategy

`sdk/cycux-sdk/src/optimizer.ts` exposes `decidePaymentStrategy(input)`,
a heuristic that compares total cost of N direct payments (price + gas each)
against opening one stream (deposit + one gas fee) and returns whichever is
cheaper, plus the suggested rate/deposit if streaming wins. It's designed to
be swapped for an LLM-based policy later without changing its interface.

## 6. Dashboard

`apps/dashboard/src/App.jsx` is a standalone React component (Home, Streams,
Agents, Analytics, Settings) showing open streams, spend/hour, remaining
balance, active agents, requests today, and gas saved vs. per-request
billing. Wire it to live data by replacing `MOCK_STREAMS` with calls to
`contract.getStreamsByReceiver()` / `getStream()` via the SDK's provider.

## 7. Agent-to-agent payments

Because a stream's receiver can itself be another agent (not just a human
wallet), a Coordinator agent can fund one stream that a Research agent draws
from, and the Research agent can open its *own* downstream stream to a
Security agent — chaining payment through a pipeline without a new
transaction per hop.

## Roadmap

1. ✅ `CycuxStream.sol` deployed and tested on ARC L1 testnet.
2. ✅ x402 middleware gating protected routes.
3. ✅ SDK handling `402 → open stream → retry → cache`.
4. ✅ Dashboard skeleton for monitoring streams/spend/refunds.
5. ⬜ Wire ARC Developer Kit agent runtime to `CycuxClient` for live tool calls.
6. ⬜ Chain agent-to-agent payments across a real multi-agent workflow.
7. ⬜ Add spending limits / emergency-stop and automated refund policies.
8. ⬜ End-to-end demo + docs walkthrough on ARC L1 testnet.

## Differentiators vs. a straight FlowPay port

- Multi-agent orchestration via ARC Developer Kits, not just single API billing.
- Shared streams multiple agents in one workflow can draw from.
- Built-in CLI-ready SDK + dashboard for managing streams, not just a payment library.
