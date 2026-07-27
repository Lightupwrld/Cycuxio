import { Request, Response, NextFunction } from "express";
import { ethers } from "ethers";
import type { X402Challenge } from "@cycux/types";

const CYCUX_STREAM_ABI = [
  "function getStream(uint256 streamId) view returns (tuple(address sender, address receiver, uint256 deposit, uint256 ratePerSecond, uint256 startTime, uint256 endTime, uint256 withdrawn, uint256 pausedAt, uint256 pausedAccum, uint8 status))",
  "function getAvailableBalance(uint256 streamId) view returns (uint256)",
  "function isActive(uint256 streamId) view returns (bool)",
];

export interface X402Options {
  rpcUrl: string;
  contractAddress: string;
  receiver: string;              // this server's payout address
  ratePerSecond: bigint;         // required minimum rate for this resource
  minRemainingBalanceWei: bigint; // reject if stream is about to run dry
}

/**
 * Creates x402 middleware bound to a single CycuxStream deployment.
 * Protects a route: no valid, sufficiently-funded stream => HTTP 402.
 */
export function createX402Middleware(opts: X402Options) {
  const provider = new ethers.JsonRpcProvider(opts.rpcUrl);
  const contract = new ethers.Contract(opts.contractAddress, CYCUX_STREAM_ABI, provider);

  return async function x402Middleware(req: Request, res: Response, next: NextFunction) {
    const streamIdHeader = req.header("X-Cycux-Stream-Id");

    if (!streamIdHeader) {
      return send402(req, res, opts);
    }

    try {
      const streamId = BigInt(streamIdHeader);
      const stream = await contract.getStream(streamId);
      const isActive = await contract.isActive(streamId);
      const available: bigint = await contract.getAvailableBalance(streamId);

      const receiverMatches = stream.receiver.toLowerCase() === opts.receiver.toLowerCase();
      const rateSufficient = BigInt(stream.ratePerSecond) >= opts.ratePerSecond;
      const hasFunds = available >= opts.minRemainingBalanceWei;

      if (!isActive || !receiverMatches || !rateSufficient || !hasFunds) {
        return send402(req, res, opts, {
          reason: !isActive
            ? "stream_inactive"
            : !receiverMatches
            ? "wrong_receiver"
            : !rateSufficient
            ? "rate_too_low"
            : "insufficient_balance",
        });
      }

      // Attach stream context for downstream handlers / usage metering
      (req as any).cycuxStream = { streamId: streamId.toString(), available: available.toString() };
      next();
    } catch (err) {
      console.error("Cycux x402 verification error:", err);
      return send402(req, res, opts, { reason: "verification_failed" });
    }
  };
}

function send402(req: Request, res: Response, opts: X402Options, extra?: Record<string, string>) {
  const challenge: X402Challenge = {
    scheme: "cycux-stream",
    network: "arc-testnet",
    contractAddress: opts.contractAddress,
    receiver: opts.receiver,
    suggestedRatePerSecond: opts.ratePerSecond.toString(),
    suggestedDeposit: (opts.ratePerSecond * 3600n).toString(), // default: 1 hour of runway
    resource: req.originalUrl,
  };

  res.status(402).json({
    error: "Payment Required",
    ...extra,
    challenge,
  });
}
