import type { PaymentOptimizerInput, PaymentOptimizerDecision } from "@cycux/types";

/**
 * Heuristic strategy module: decides whether to pay per-request or open a stream.
 * Rule of thumb: if the number of expected requests times gas cost exceeds the
 * cost of one stream-open transaction, streaming wins.
 */
export function decidePaymentStrategy(input: PaymentOptimizerInput): PaymentOptimizerDecision {
  const {
    estimatedRequests,
    estimatedStreamDurationSeconds,
    gasEstimateWei,
    tokenBalanceWei,
    pricePerRequestWei,
  } = input;

  const gas = BigInt(gasEstimateWei);
  const balance = BigInt(tokenBalanceWei);
  const pricePerRequest = BigInt(pricePerRequestWei);

  const directTotalCost = pricePerRequest * BigInt(estimatedRequests) + gas * BigInt(estimatedRequests);
  const streamOpenCost = gas; // one on-chain tx to open the stream
  const streamRatePerSecond =
    estimatedStreamDurationSeconds > 0
      ? (pricePerRequest * BigInt(estimatedRequests)) / BigInt(estimatedStreamDurationSeconds)
      : pricePerRequest;
  const streamDeposit = streamRatePerSecond * BigInt(estimatedStreamDurationSeconds);
  const streamTotalCost = streamDeposit + streamOpenCost;

  if (estimatedRequests <= 1) {
    return { mode: "direct", reason: "Single request does not justify stream overhead." };
  }

  if (streamTotalCost >= balance && directTotalCost < balance) {
    return { mode: "direct", reason: "Insufficient balance to fund a full stream; paying per-request instead." };
  }

  if (streamTotalCost < directTotalCost) {
    return {
      mode: "stream",
      ratePerSecond: streamRatePerSecond.toString(),
      deposit: streamDeposit.toString(),
      reason: `Streaming saves ~${(directTotalCost - streamTotalCost).toString()} wei in gas over ${estimatedRequests} requests.`,
    };
  }

  return { mode: "direct", reason: "Direct per-request payment is cheaper for this workload." };
}
