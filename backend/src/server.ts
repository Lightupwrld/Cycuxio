import express from "express";
import * as dotenv from "dotenv";
import { createX402Middleware } from "../../middleware/x402";

dotenv.config();

const app = express();
app.use(express.json());
app.use((_req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Content-Type, X-Cycux-Stream-Id");
  next();
});

const PORT = process.env.PORT || 4021;
const RPC_URL = process.env.ARC_TESTNET_RPC_URL || "https://rpc.testnet.arc.network";
const CONTRACT_ADDRESS = process.env.CYCUX_STREAM_ADDRESS || "";
const RECEIVER_ADDRESS = process.env.SERVER_PAYOUT_ADDRESS || "";

if (!CONTRACT_ADDRESS || !RECEIVER_ADDRESS) {
  console.warn(
    "Warning: CYCUX_STREAM_ADDRESS or SERVER_PAYOUT_ADDRESS not set. x402 routes will fail verification."
  );
}

// ── x402 gates ────────────────────────────────────────────────────────────────
const cheapGate = CONTRACT_ADDRESS ? createX402Middleware({
  rpcUrl: RPC_URL,
  contractAddress: CONTRACT_ADDRESS,
  receiver: RECEIVER_ADDRESS,
  ratePerSecond: BigInt(process.env.CHEAP_RATE_WEI_PER_SEC || "1000000000000"),
  minRemainingBalanceWei: BigInt(process.env.MIN_BALANCE_WEI || "0"),
}) : (_req: any, _res: any, next: any) => next();

const premiumGate = CONTRACT_ADDRESS ? createX402Middleware({
  rpcUrl: RPC_URL,
  contractAddress: CONTRACT_ADDRESS,
  receiver: RECEIVER_ADDRESS,
  ratePerSecond: BigInt(process.env.PREMIUM_RATE_WEI_PER_SEC || "10000000000000"),
  minRemainingBalanceWei: BigInt(process.env.MIN_BALANCE_WEI || "0"),
}) : (_req: any, _res: any, next: any) => next();

// ── In-memory agent registry (upgrade to DB in Phase 8) ─────────────────────
interface AgentListing {
  id: string;
  name: string;
  description: string;
  category: string;
  ratePerSec: number;
  receiverAddress: string;
  authorName: string;
  tags: string[];
  verified: boolean;
  uptime: number;
  latencyMs: number;
  createdAt: string;
}

const AGENT_REGISTRY: AgentListing[] = [
  {
    id: "cycux-forensic",
    name: "CYCUX Forensic",
    description: "Elite blockchain forensic investigator. Wallet tracing, bridge analysis, OSINT, risk scoring.",
    category: "Security",
    ratePerSec: 420,
    receiverAddress: process.env.CIRCLE_MAINNET_WALLET || "0x444fc21714496c1473ca66064fd0de25e8bbb3b1",
    authorName: "Cycux Labs",
    tags: ["OSINT", "Bridge", "Risk", "Arc"],
    verified: true,
    uptime: 99.7,
    latencyMs: 320,
    createdAt: new Date().toISOString(),
  }
];

// ── Routes ────────────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "cycux-backend",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
    network: { rpcUrl: RPC_URL, contractAddress: CONTRACT_ADDRESS || "not-set" },
  });
});

// Free preview endpoint
app.get("/preview", (_req, res) => {
  res.json({
    message: "Welcome to Cycux. Open a USDC stream to access /research or /summary.",
    network: "Arc Testnet · Chain ID 5042002",
    faucet: "https://faucet.circle.com",
  });
});

// ── Marketplace API ──────────────────────────────────────────────────────────
/** GET /api/agents — list all registered agents */
app.get("/api/agents", (_req, res) => {
  res.json({ ok: true, count: AGENT_REGISTRY.length, agents: AGENT_REGISTRY });
});

/** POST /api/agents — register a new agent */
app.post("/api/agents", (req, res) => {
  const { name, description, category, ratePerSec, receiverAddress, authorName, tags } = req.body;
  if (!name || !receiverAddress || !ratePerSec) {
    return res.status(400).json({ ok: false, error: "name, receiverAddress, and ratePerSec are required" });
  }
  const agent: AgentListing = {
    id: name.toLowerCase().replace(/\s+/g, "-") + "-" + Date.now(),
    name, description: description || "", category: category || "Other",
    ratePerSec: Number(ratePerSec), receiverAddress, authorName: authorName || "Anonymous",
    tags: tags || [], verified: false, uptime: 100, latencyMs: 0,
    createdAt: new Date().toISOString(),
  };
  AGENT_REGISTRY.push(agent);
  res.status(201).json({ ok: true, agent });
});

/** GET /api/agents/:id — get a specific agent */
app.get("/api/agents/:id", (req, res) => {
  const agent = AGENT_REGISTRY.find(a => a.id === req.params.id);
  if (!agent) return res.status(404).json({ ok: false, error: "Agent not found" });
  res.json({ ok: true, agent });
});

/** GET /api/streams — placeholder for on-chain stream indexing */
app.get("/api/streams", (_req, res) => {
  res.json({
    ok: true,
    note: "Stream data is read on-chain via CycuxStream.getStream(). Connect RPC in dashboard Settings.",
    contractAddress: CONTRACT_ADDRESS || "not-set",
    rpcUrl: RPC_URL,
  });
});

/** GET /api/config — public configuration for the frontend */
app.get("/api/config", (_req, res) => {
  res.json({
    ok: true,
    chainId: Number(process.env.ARC_TESTNET_CHAIN_ID || 5042002),
    rpcUrl: RPC_URL,
    contractAddress: CONTRACT_ADDRESS || null,
    receiverAddress: RECEIVER_ADDRESS || null,
    cheapRatePerSec: process.env.CHEAP_RATE_WEI_PER_SEC || "1000000000000",
    premiumRatePerSec: process.env.PREMIUM_RATE_WEI_PER_SEC || "10000000000000",
  });
});

// ── x402-gated research routes ────────────────────────────────────────────────
app.get("/research", cheapGate, (req, res) => {
  const streamCtx = (req as any).cycuxStream;
  res.json({ data: "Deep research payload goes here.", billedVia: streamCtx });
});

app.post("/summary", premiumGate, (req, res) => {
  const streamCtx = (req as any).cycuxStream;
  res.json({
    summary: `Summary of: ${JSON.stringify(req.body).slice(0, 200)}`,
    billedVia: streamCtx,
  });
});

app.listen(PORT, () => {
  console.log(`Cycux backend listening on port ${PORT}`);
  console.log(`  /health        — status`);
  console.log(`  /api/agents    — marketplace registry`);
  console.log(`  /api/config    — frontend config`);
  console.log(`  /research      — x402-gated (cheap tier)`);
  console.log(`  /summary       — x402-gated (premium tier)`);
});
