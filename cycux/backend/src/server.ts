import express from "express";
import * as dotenv from "dotenv";
import { createX402Middleware } from "../../middleware/x402";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 4021;
const RPC_URL = process.env.ARC_TESTNET_RPC_URL || "https://rpc-testnet.arc.network";
const CONTRACT_ADDRESS = process.env.CYCUX_STREAM_ADDRESS || "";
const RECEIVER_ADDRESS = process.env.SERVER_PAYOUT_ADDRESS || "";

if (!CONTRACT_ADDRESS || !RECEIVER_ADDRESS) {
  console.warn(
    "Warning: CYCUX_STREAM_ADDRESS or SERVER_PAYOUT_ADDRESS not set. x402 routes will fail verification."
  );
}

// Different resources can require different minimum rates.
const cheapGate = createX402Middleware({
  rpcUrl: RPC_URL,
  contractAddress: CONTRACT_ADDRESS,
  receiver: RECEIVER_ADDRESS,
  ratePerSecond: BigInt(process.env.CHEAP_RATE_WEI_PER_SEC || "1000000000000"), // 0.000001 token/sec
  minRemainingBalanceWei: BigInt(process.env.MIN_BALANCE_WEI || "0"),
});

const premiumGate = createX402Middleware({
  rpcUrl: RPC_URL,
  contractAddress: CONTRACT_ADDRESS,
  receiver: RECEIVER_ADDRESS,
  ratePerSecond: BigInt(process.env.PREMIUM_RATE_WEI_PER_SEC || "10000000000000"), // 10x cheap rate
  minRemainingBalanceWei: BigInt(process.env.MIN_BALANCE_WEI || "0"),
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "cycux-backend" });
});

// Free preview endpoint — no payment required
app.get("/preview", (_req, res) => {
  res.json({ message: "This is a free preview. Open a stream to access /research or /summary." });
});

app.get("/research", cheapGate, (req, res) => {
  const streamCtx = (req as any).cycuxStream;
  res.json({
    data: "Deep research payload goes here.",
    billedVia: streamCtx,
  });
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
});
