export type StreamStatus = "Active" | "Paused" | "Cancelled" | "Completed";

export interface StreamInfo {
  streamId: string;
  sender: string;
  receiver: string;
  deposit: string;        // wei, as string to avoid bigint serialization issues
  ratePerSecond: string;
  startTime: number;
  endTime: number;
  withdrawn: string;
  status: StreamStatus;
  availableBalance?: string;
}

export interface X402Challenge {
  scheme: "cycux-stream";
  network: "arc-testnet";
  contractAddress: string;
  receiver: string;
  suggestedRatePerSecond: string;
  suggestedDeposit: string;
  resource: string;
}

export interface X402PaymentHeader {
  streamId: string;
  signature?: string;
}

export interface AgentToolDescriptor {
  agentId: string;
  toolName: string;
  pricePerCall?: string;
  ratePerSecond?: string;
  endpoint: string;
}

export interface PaymentOptimizerInput {
  estimatedRequests: number;
  estimatedStreamDurationSeconds: number;
  gasEstimateWei: string;
  tokenBalanceWei: string;
  pricePerRequestWei: string;
}

export type PaymentOptimizerDecision =
  | { mode: "direct"; reason: string }
  | { mode: "stream"; ratePerSecond: string; deposit: string; reason: string };
