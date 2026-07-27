'use strict';
/**
 * riskAgent.js — Heuristic risk scoring for blockchain addresses.
 *
 * assess({ walletSummary, osintOutput, bridgeOutput })
 * Returns { score: 0-100, level: 'low'|'medium'|'high', signals: string[] }
 */

function assess({ walletSummary = {}, osintOutput = {}, bridgeOutput = {} } = {}) {
  const signals = [];
  let score = 0;

  // ── Wallet signals ────────────────────────────────────────────────────────
  if (!walletSummary || !walletSummary.address) {
    signals.push('No wallet data resolved — unable to verify on-chain activity');
    score += 10;
  }

  if (walletSummary.errors && walletSummary.errors.length > 0) {
    signals.push(`Provider errors (${walletSummary.errors.length}): ${walletSummary.errors[0]}`);
    score += 5;
  }

  const txCount = Number(walletSummary.txCount || 0);
  if (txCount === 0) {
    signals.push('Zero transactions on record — wallet may be newly created or unreachable');
    score += 15;
  } else if (txCount < 5) {
    signals.push(`Low transaction count (${txCount}) — limited on-chain history`);
    score += 5;
  }

  // USDC balance check
  const usdcFormatted = walletSummary.usdcBalance && walletSummary.usdcBalance.formatted;
  if (usdcFormatted) {
    const usdc = parseFloat(usdcFormatted);
    if (usdc > 100_000) {
      signals.push(`High USDC balance (${usdc.toLocaleString()} USDC) — potential high-value target`);
      score += 10;
    }
  }

  // Recent outflows
  const transfers = walletSummary.recentTransfers || [];
  const outflows = transfers.filter(t => t.direction === 'out');
  if (outflows.length > 5) {
    signals.push(`${outflows.length} outgoing USDC transfers in recent blocks`);
    score += 8;
  }

  // ── Bridge signals ────────────────────────────────────────────────────────
  const bridgeSuspicious = Number(bridgeOutput.suspiciousCount || 0);
  if (bridgeSuspicious > 0) {
    signals.push(`${bridgeSuspicious} bridge-related transaction(s) detected (CCTP / LayerZero / Wormhole)`);
    score += Math.min(bridgeSuspicious * 6, 25);
  }
  if (bridgeOutput.arkham && bridgeOutput.arkham.error) {
    signals.push('Arkham lookup failed — cannot cross-check entity labels');
    score += 3;
  }

  // ── OSINT signals ─────────────────────────────────────────────────────────
  const osintKeys = Object.keys(osintOutput || {});
  const osintErrors = osintKeys.filter(k => osintOutput[k] && (osintOutput[k].error || osintOutput[k].status === 'FAIL'));
  const osintHits   = osintKeys.filter(k => osintOutput[k] && !osintOutput[k].error && osintOutput[k].status !== 'FAIL');

  if (osintErrors.length > 0) {
    signals.push(`${osintErrors.length} OSINT source(s) failed or unreachable`);
    score += osintErrors.length * 2;
  }
  if (osintHits.length > 0) {
    signals.push(`${osintHits.length} OSINT source(s) returned data — review manually`);
    score += osintHits.length * 4;
  }

  // ── Clamp & categorise ────────────────────────────────────────────────────
  score = Math.min(score, 100);
  const level = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';

  if (signals.length === 0) {
    signals.push('No significant risk signals detected');
  }

  return { score, level, signals };
}

module.exports = { assess };
