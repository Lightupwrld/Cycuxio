# CYCUX Forensic AI Agent — Full Build Guide (for VS Code / Cursor Agent)

**Purpose:** Execute this document step by step until the forensic research AI agent is fully functional at MVP level. Do not skip verification steps. Do not commit `.env` or secrets.

**Project root:** `c:\Users\USER\Desktop\cycux`

**User context (already done):**
- Circle CLI installed globally (`@circle-fin/cli`)
- Mainnet logged in: `hamuzatjamiu25@gmail.com`
- Testnet logged in (same email)
- Mainnet BASE agent wallets: `0x444fc21714496c1473ca66064fd0de25e8bbb3b1`, `0x0318f52800641fd6726b28ea820e978faa1188da` (no USDC yet)
- Arc Testnet agent wallet: `0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef` (funded via faucet)
- Circle skills installed under `.agents/skills/`

**MVP definition (done when all pass):**
1. `npm test` passes
2. `npm run start-agent -- "<query>"` returns an AI report using real tool data (not only fallbacks)
3. `npm start` runs Telegram bot with `/trace`, `/risk`, `/bridge`, `/report` (if `TELEGRAM_BOT_TOKEN` set)
4. Wallet analysis works for Arc Testnet and Ethereum/Base addresses
5. `README_AGENT.md` documents setup and usage

---

## Global rules for the agent

- **Windows:** Prefix shell commands with Node on PATH: `$env:Path = "C:\Program Files\nodejs;" + $env:Path`
- **Never** commit `.env`, API keys, or OTP codes
- **Never** run `circle terms accept` without explicit user consent
- **Never** hardcode the user's email; use env vars or existing session
- Prefer **minimal diffs**; match existing CommonJS style in `cycux/`
- After each phase, run the phase **Verify** commands before continuing
- If a step needs a secret the user has not provided, add a placeholder in `.env.example` and print clear instructions for the user to fill `.env` manually — then continue with code changes

---

## Phase 1 — Dependencies and environment

### Step 1.1 — Install missing npm packages

```powershell
cd c:\Users\USER\Desktop\cycux
npm install sqlite3 node-telegram-bot-api
```

### Step 1.2 — Expand `.env.example`

Update `c:\Users\USER\Desktop\cycux\.env.example` to include ALL variables the app uses:

```env
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
AGENT_NAME=CYCUX
AGENT_PERSONALITY=Elite blockchain forensic investigator

# RPC (at least one required for on-chain reads)
ALCHEMY_API_KEY=
QUICKNODE_URL=

# Explorers / intel
ETHERSCAN_API_KEY=
BASESCAN_API_KEY=
ARKHAM_API_KEY=
INTELX_API_KEY=
SNUSBASE_API_KEY=
GITHUB_TOKEN=

# Circle agent wallets (read-only references for scripts)
CIRCLE_MAINNET_WALLET=
CIRCLE_ARC_TESTNET_WALLET=
ARC_TESTNET_RPC_URL=https://rpc.testnet.arc.network
ARC_TESTNET_CHAIN_ID=5042002
ARC_TESTNET_USDC_ERC20=0x3600000000000000000000000000000000000000

# Alerts
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
DISCORD_WEBHOOK=
```

### Step 1.3 — Ensure `.env` exists

If `.env` is missing, copy from `.env.example`. Do **not** invent API key values. Set these from known user wallets:

```env
CIRCLE_MAINNET_WALLET=0x444fc21714496c1473ca66064fd0de25e8bbb3b1
CIRCLE_ARC_TESTNET_WALLET=0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef
ARC_TESTNET_RPC_URL=https://rpc.testnet.arc.network
```

Print a message listing which keys the **user** must still add: `OPENAI_API_KEY`, `ALCHEMY_API_KEY` or `QUICKNODE_URL`, `ETHERSCAN_API_KEY`, etc.

### Step 1.4 — Add npm scripts

In `package.json` `scripts`, ensure:

```json
{
  "start": "node index.js",
  "start-agent": "node ./cycux/agent/index.js",
  "test": "node ./test/run_tests.js",
  "verify-env": "node ./scripts/verify_env.js",
  "verify-connectors": "node ./scripts/verify_connectors.js"
}
```

Create `scripts/verify_env.js` — loads dotenv, prints boolean presence of each required var (never print values).

**Verify Phase 1:**

```powershell
npm run verify-env
npm test
```

---

## Phase 2 — Blockchain layer (`walletTracker` + chain config)

### Step 2.1 — Create `cycux/blockchain/chains.js`

Export chain config:

| Key | RPC env | Chain ID | USDC contract (6 dec) | Explorer API |
|-----|---------|----------|------------------------|--------------|
| `ethereum` | `ALCHEMY_API_KEY` → eth mainnet URL | 1 | mainnet USDC | etherscan |
| `base` | Alchemy base or `QUICKNODE_URL` | 8453 | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | basescan |
| `arc-testnet` | `ARC_TESTNET_RPC_URL` | 5042002 | `0x3600000000000000000000000000000000000000` | none (use RPC) |

Helper: `detectChain(address, hint)` — if `hint` is `arc`, `base`, `eth` use it; default `ethereum` for `0x` addresses unless env `DEFAULT_CHAIN=arc-testnet`.

### Step 2.2 — Rewrite `cycux/blockchain/walletTracker.js`

Implement `getSummary(address, options)` returning:

```js
{
  address,
  chain,
  nativeBalance,      // string wei or formatted
  nativeSymbol,       // ETH / USDC (Arc native)
  txCount,
  usdcBalance,        // ERC-20 6 decimals formatted
  usdcContract,
  recentTransfers,    // last N USDC Transfer logs (optional, N=5)
  circleBalance,      // from CLI if address is user's Circle wallet
  errors: []          // non-fatal errors per source
}
```

Use **ethers v6** (`ethers.JsonRpcProvider`, `Contract` with minimal ERC-20 ABI).

For **Arc Testnet:** native balance is USDC gas (18 decimals) — label clearly in output.

### Step 2.3 — Create `cycux/blockchain/circleCli.js`

Wrapper that runs (with timeout):

```js
execFile('circle', ['wallet', 'balance', '--address', addr, '--chain', chainFlag, '--output', 'json'])
```

Map chains: `ARC-TESTNET`, `BASE`, `ETH`. Parse JSON `data.balances`. Handle not-logged-in / terms errors gracefully.

Only call Circle CLI when `address` matches `CIRCLE_MAINNET_WALLET` or `CIRCLE_ARC_TESTNET_WALLET` (case-insensitive).

### Step 2.4 — Create `cycux/blockchain/usdcMonitor.js`

`getRecentUsdcTransfers(address, chain, limit = 10)` using `eth_getLogs` on USDC contract `Transfer` topic.

**Verify Phase 2:**

Create `scripts/verify_wallet.js`:

```js
require('dotenv').config();
const tracker = require('../cycux/blockchain/walletTracker');
const addr = process.env.CIRCLE_ARC_TESTNET_WALLET;
tracker.getSummary(addr, { chain: 'arc-testnet' }).then(r => {
  console.log(JSON.stringify(r, null, 2));
  if (!r.address) process.exit(1);
});
```

```powershell
node scripts/verify_wallet.js
```

Expect non-empty balances for Arc testnet wallet (user already funded).

---

## Phase 3 — Explorer tools (fix + multi-chain)

### Step 3.1 — Create `cycux/agent/tools/basescan.js`

Mirror `etherscan.js` but use `https://api.basescan.org/api` and `BASESCAN_API_KEY` (fallback: `ETHERSCAN_API_KEY` if basescan not set — document in README).

### Step 3.2 — Update `cycux/agent/tools/etherscan.js`

Add optional `chain` param; support `module=account&action=txlist` for ethereum mainnet only.

### Step 3.3 — Update `cycux/agent/tools/arkham.js`, `intelx.js`, `snusbase.js`

- Improve error messages (include HTTP status)
- Do not throw; always return `{ error: string }` or data

### Step 3.4 — Create `scripts/verify_connectors.js`

For each tool, call with a known address (`0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef` or vitalik.eth resolved address). Print `OK` or `SKIP (no key)` or `FAIL: reason`.

**Verify Phase 3:**

```powershell
npm run verify-connectors
```

---

## Phase 4 — Agents (wallet, bridge, risk, report)

### Step 4.1 — Update `cycux/agent/agents/walletAgent.js`

- Extract `0x[a-fA-F0-9]{40}` from query
- Call `walletTracker.getSummary(addr, { chain: detect from query keywords: 'arc', 'base', 'ethereum' })`
- If no address in query but `CIRCLE_ARC_TESTNET_WALLET` set and query mentions "my wallet" / "agent wallet", use env address
- Return `{ walletSummary, chain, note }`

### Step 4.2 — Update `cycux/agent/agents/bridgeAgent.js`

- Accept address OR tx hash
- Use basescan for Base, etherscan for ETH
- Expand bridge contract / method ID allowlist (CCTP, Socket, LayerZero, Wormhole keywords)
- Return `{ address, chain, suspiciousCount, sample, bridgeHints }`

### Step 4.3 — Create `cycux/agent/agents/riskAgent.js`

`assess({ walletSummary, osintOutput, bridgeOutput })` →

```js
{
  score: 0-100,
  level: 'low'|'medium'|'high',
  signals: ['string reasons'],
}
```

Heuristics: no provider, zero tx, many bridge hits, OSINT errors vs hits, large USDC outflows.

### Step 4.4 — Update `cycux/agent/agents/reportAgent.js`

Structured markdown sections:

1. Executive summary  
2. Wallet & USDC  
3. Bridge activity  
4. OSINT  
5. Risk assessment  
6. AI analysis  
7. Data sources & limitations  

### Step 4.5 — Update `cycux/agent/agents/osintAgent.js` and `socialAgent.js`

No structural change required unless connectors were fixed; ensure errors are passed through.

**Verify Phase 4:**

```powershell
node -e "require('dotenv').config(); require('./cycux/agent/agents/walletAgent').analyze('0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef arc testnet').then(console.log)"
```

---

## Phase 5 — Main orchestrators (unify CLI + Telegram)

### Step 5.1 — Create `cycux/investigate.js`

Single function:

```js
async function investigate(userQuery, options = {})
```

Pipeline:

1. `webSearch.search(userQuery)`
2. `walletAgent.analyze(userQuery)`
3. `osintAgent.runOSINT(userQuery)`
4. `bridgeAgent.scanForBridges(extractedAddress or userQuery)`
5. `socialAgent.monitor('github', userQuery)`
6. `riskAgent.assess(...)`
7. OpenAI chat completion (use `openai` package like `index.js`, or axios like `agent/index.js` — pick one SDK, prefer `openai` package)
8. `reportAgent.formatReport(...)`
9. Return `{ report, raw }`

Load system prompt from `cycux/prompts/forensic_prompt.txt` (truncate to ~4000 chars if too long for context).

Require `OPENAI_API_KEY`; throw clear error if missing.

### Step 5.2 — Refactor `cycux/agent/index.js`

Thin CLI wrapper:

```js
const { investigate } = require('../investigate');
const query = process.argv.slice(2).join(' ') || 'Summarize...';
investigate(query).then(r => console.log(r.report)).catch(e => { console.error(e.message); process.exit(1); });
```

### Step 5.3 — Refactor root `index.js`

- Import `investigate` for default AI path
- `/trace`, `/risk`, `/bridge`, `/report` use shared modules (walletAgent, bridgeAgent, riskAgent, investigate)
- `/report` persists to sqlite `investigations` table
- Fix `db.js` export usage: `const { db } = require('./cycux/db')`

### Step 5.4 — Create `cycux/alerts/telegramAlert.js`

`sendAlert(message)` — if `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`, send via bot. Used optionally after high-risk detection.

**Verify Phase 5:**

```powershell
npm run start-agent -- "Full forensic report for 0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef on arc testnet"
```

Must exit 0 and print multi-section report. If `OPENAI_API_KEY` missing, exit with instruction (not silent failure).

```powershell
npm start
```

If token set, bot starts without crash.

---

## Phase 6 — Tests and documentation

### Step 6.1 — Extend `test/run_tests.js`

- Test `riskAgent.assess` with mock inputs
- Test `chains.detectChain` or equivalent
- Test `investigate` with mocked OpenAI (optional: skip if no key in CI)

### Step 6.2 — Rewrite `README_AGENT.md`

Include:

- Prerequisites (Node 20+, Circle CLI)
- `.env` setup table with links
- Commands: `npm run start-agent`, `npm start`, `npm test`, verify scripts
- Telegram commands table
- Arc vs Base vs Mainnet notes
- Circle wallet addresses (from env, not hardcoded in README — use placeholders)
- Troubleshooting (PATH, missing keys, empty mainnet balance)

### Step 6.3 — Add `ROADMAP.md` (optional)

List Phase 8+ items not in MVP: Next.js dashboard, Prisma, Neo4j, Range/Socketscan, autonomous LangChain agents, deploy.

**Verify Phase 6:**

```powershell
npm test
```

---

## Phase 7 — User manual steps (agent must print for user)

After code is complete, output this checklist for the **human** (do not automate secrets):

1. Add `OPENAI_API_KEY` to `.env`
2. Add `ALCHEMY_API_KEY` (recommended) or `QUICKNODE_URL`
3. Add `ETHERSCAN_API_KEY` and `BASESCAN_API_KEY` (free tiers)
4. Optional: `ARKHAM_API_KEY`, `INTELX_API_KEY`, `SNUSBASE_API_KEY`, `GITHUB_TOKEN`
5. Optional Telegram: create bot via @BotFather, set `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`
6. Mainnet USDC (only for paid x402 APIs): complete Transak or `circle wallet fund ... --method fiat --open`
7. Re-run:
   ```powershell
   npm run verify-env
   npm run verify-connectors
   npm run verify_wallet.js
   npm run start-agent -- "investigate 0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef"
   ```

---

## Phase 8 — Post-MVP (only if user asks; do not block MVP)

| Item | Action |
|------|--------|
| Express REST API | `cycux/api/server.js` with `POST /investigate` |
| Prisma + Postgres | Replace sqlite for production |
| Neo4j + Cytoscape | Graph wallet clusters |
| Next.js dashboard | `npx create-next-app` under `cycux/dashboard` |
| Circle x402 pay | Integrate `circle services search/pay` per `.agents/skills/pay-via-agent-wallet` |
| Deploy | Railway + Vercel configs |

---

## Acceptance checklist (agent marks complete)

- [ ] `npm install` succeeds; `sqlite3` and `node-telegram-bot-api` in `package.json`
- [ ] `.env.example` complete; `scripts/verify_env.js` works
- [ ] `walletTracker.getSummary` returns Arc testnet balances for `CIRCLE_ARC_TESTNET_WALLET`
- [ ] `walletAgent`, `bridgeAgent`, `riskAgent`, `reportAgent` updated
- [ ] `cycux/investigate.js` central pipeline exists
- [ ] `cycux/agent/index.js` and root `index.js` use shared pipeline
- [ ] `npm test` passes
- [ ] `npm run start-agent` produces full report when `OPENAI_API_KEY` is set
- [ ] `README_AGENT.md` updated
- [ ] User checklist printed for remaining secrets

---

## Copy-paste prompt for VS Code agent

```
Read and execute AGENT_BUILD_GUIDE.md in the project root (c:\Users\USER\Desktop\cycux) from Phase 1 through Phase 7. Implement all code changes, run all Verify commands, fix failures before continuing. Do not commit .env. When blocked on secrets, update .env.example and print what the user must add. Mark the Acceptance checklist at the end.
```

---

*Generated for CYCUX forensic AI agent build. Aligns with cycux/prompts/forensic_prompt.txt and existing Circle wallet setup.*
