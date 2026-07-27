import { ethers } from "ethers";
import type { X402Challenge, StreamInfo } from "@cycux/types";

const CYCUX_STREAM_ABI = [
  "function createStream(address receiver, uint256 ratePerSecond) payable returns (uint256)",
  "function topUp(uint256 streamId) payable",
  "function cancel(uint256 streamId)",
  "function getAvailableBalance(uint256 streamId) view returns (uint256)",
  "function isActive(uint256 streamId) view returns (bool)",
  "event StreamCreated(uint256 indexed streamId, address indexed sender, address indexed receiver, uint256 deposit, uint256 ratePerSecond, uint256 startTime, uint256 endTime)",
];

export interface CycuxClientOptions {
  signer: ethers.Signer;             // wallet/agent signer for ARC L1
  defaultDepositWei?: bigint;        // fallback deposit if server doesn't suggest one
  cache?: Map<string, string>;       // optional external cache: resourceOrigin -> streamId
  onStreamOpened?: (info: { resource: string; streamId: string; deposit: string }) => void;
}

/**
 * CycuxClient wraps fetch so callers never see 402s or blockchain calls directly.
 * Usage: const client = new CycuxClient({ signer }); await client.request(url);
 */
export class CycuxClient {
  private signer: ethers.Signer;
  private defaultDepositWei: bigint;
  private streamCache: Map<string, string>;
  private onStreamOpened?: CycuxClientOptions["onStreamOpened"];

  constructor(opts: CycuxClientOptions) {
    this.signer = opts.signer;
    this.defaultDepositWei = opts.defaultDepositWei ?? ethers.parseEther("0.01");
    this.streamCache = opts.cache ?? new Map();
    this.onStreamOpened = opts.onStreamOpened;
  }

  /**
   * Fetch a resource, transparently opening/reusing a Cycux stream on 402.
   */
  async request(url: string, init: RequestInit = {}): Promise<Response> {
    const cacheKey = this.originOf(url);
    const cachedStreamId = this.streamCache.get(cacheKey);

    const headers = new Headers(init.headers);
    if (cachedStreamId) headers.set("X-Cycux-Stream-Id", cachedStreamId);

    let response = await fetch(url, { ...init, headers });

    if (response.status !== 402) {
      return response;
    }

    // Payment required: read challenge, open a stream, retry once.
    const body = await response.json();
    const challenge: X402Challenge = body.challenge;
    const streamId = await this.openStreamForChallenge(challenge);

    this.streamCache.set(cacheKey, streamId);
    this.onStreamOpened?.({ resource: challenge.resource, streamId, deposit: challenge.suggestedDeposit });

    const retryHeaders = new Headers(init.headers);
    retryHeaders.set("X-Cycux-Stream-Id", streamId);
    response = await fetch(url, { ...init, headers: retryHeaders });

    return response;
  }

  /**
   * Explicitly open a stream to a receiver — used for agent-to-agent payments
   * where there's no HTTP 402 round trip (e.g. direct tool invocation).
   */
  async openStream(
    contractAddress: string,
    receiver: string,
    ratePerSecond: bigint,
    depositWei?: bigint
  ): Promise<string> {
    const contract = new ethers.Contract(contractAddress, CYCUX_STREAM_ABI, this.signer);
    const deposit = depositWei ?? this.defaultDepositWei;

    const tx = await contract.createStream(receiver, ratePerSecond, { value: deposit });
    const receipt = await tx.wait();

    const event = receipt.logs
      .map((log: any) => {
        try {
          return contract.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((parsed: any) => parsed?.name === "StreamCreated");

    if (!event) throw new Error("Cycux: StreamCreated event not found in receipt");
    return event.args.streamId.toString();
  }

  async closeStream(contractAddress: string, streamId: string): Promise<void> {
    const contract = new ethers.Contract(contractAddress, CYCUX_STREAM_ABI, this.signer);
    const tx = await contract.cancel(BigInt(streamId));
    await tx.wait();
  }

  async topUp(contractAddress: string, streamId: string, amountWei: bigint): Promise<void> {
    const contract = new ethers.Contract(contractAddress, CYCUX_STREAM_ABI, this.signer);
    const tx = await contract.topUp(BigInt(streamId), { value: amountWei });
    await tx.wait();
  }

  async getAvailableBalance(contractAddress: string, streamId: string): Promise<bigint> {
    const contract = new ethers.Contract(contractAddress, CYCUX_STREAM_ABI, this.signer);
    return contract.getAvailableBalance(BigInt(streamId));
  }

  private async openStreamForChallenge(challenge: X402Challenge): Promise<string> {
    return this.openStream(
      challenge.contractAddress,
      challenge.receiver,
      BigInt(challenge.suggestedRatePerSecond),
      BigInt(challenge.suggestedDeposit)
    );
  }

  private originOf(url: string): string {
    try {
      const u = new URL(url);
      return `${u.origin}${u.pathname}`;
    } catch {
      return url;
    }
  }
}

export type { StreamInfo, X402Challenge };
