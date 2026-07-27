'use strict';
/**
 * reportAgent.js — Formats a structured 7-section Markdown forensic report.
 */

function formatReport(context = {}) {
  const {
    walletSummary,
    walletByChain,
    webResults,
    osintOutput,
    bridgeOutput,
    socialOutput,
    riskOutput,
    openAI,
    query,
    timestamp
  } = context;

  const ts = timestamp || new Date().toISOString();
  const target = (walletSummary && walletSummary.address) || query || 'Unknown target';
  const chain  = (walletSummary && walletSummary.chain) || 'unknown';

  const lines = [];

  // ── Header ────────────────────────────────────────────────────────────────
  lines.push(`# CYCUX Forensic Report`);
  lines.push(`**Generated:** ${ts}  **Target:** \`${target}\`  **Chain:** ${chain}`);
  lines.push('');

  // ── 1. Executive Summary ──────────────────────────────────────────────────
  lines.push('## 1 · Executive Summary');
  if (riskOutput) {
    const { score, level, signals } = riskOutput;
    const emoji = level === 'high' ? '🔴' : level === 'medium' ? '🟡' : '🟢';
    lines.push(`**Risk Level:** ${emoji} ${level.toUpperCase()} (score ${score}/100)`);
    lines.push('**Key signals:**');
    signals.forEach(s => lines.push(`- ${s}`));
  } else {
    lines.push('Risk assessment not available.');
  }
  lines.push('');

  // ── 2. Wallet & USDC ─────────────────────────────────────────────────────
  lines.push('## 2 · Wallet & USDC');
  if (walletSummary) {
    const w = walletSummary;
    lines.push(`| Field | Value |`);
    lines.push(`|-------|-------|`);
    lines.push(`| Address | \`${w.address || '—'}\` |`);
    lines.push(`| Chain | ${w.chain || '—'} |`);
    lines.push(`| Native Balance | ${w.nativeBalance || '—'} ${w.nativeSymbol || ''} |`);
    lines.push(`| USDC Balance | ${(w.usdcBalance && w.usdcBalance.formatted) || '—'} USDC |`);
    lines.push(`| Tx Count | ${w.txCount != null ? w.txCount : '—'} |`);
    if (w.errors && w.errors.length) {
      lines.push(`| Errors | ${w.errors.join('; ')} |`);
    }
  } else {
    lines.push('_No wallet data available._');
  }

  if (walletSummary && walletSummary.recentTransfers && walletSummary.recentTransfers.length > 0) {
    lines.push('');
    lines.push('**Recent USDC Transfers:**');
    walletSummary.recentTransfers.slice(0, 5).forEach(t => {
      lines.push(`- Block ${t.blockNumber}: ${t.direction === 'out' ? '↑ OUT' : '↓ IN'} ${t.value} USDC  \`${t.txHash}\``);
    });
  }
  lines.push('');

  // ── 3. Bridge Activity ────────────────────────────────────────────────────
  lines.push('## 3 · Bridge Activity');
  if (bridgeOutput) {
    lines.push(`**Suspicious transactions detected:** ${bridgeOutput.suspiciousCount || 0}`);
    if (bridgeOutput.bridgeHints && bridgeOutput.bridgeHints.length) {
      lines.push('**Bridge protocols flagged:** ' + bridgeOutput.bridgeHints.join(', '));
    }
    if (bridgeOutput.sample && bridgeOutput.sample.length > 0) {
      lines.push('**Sample bridge TXs:**');
      bridgeOutput.sample.forEach(s => {
        lines.push(`- \`${s.hash || s.txHash || '?'}\` → ${s.to || '?'} (value: ${s.value || '?'})`);
      });
    }
  } else {
    lines.push('_Bridge scan not performed._');
  }
  lines.push('');

  // ── 4. OSINT ──────────────────────────────────────────────────────────────
  lines.push('## 4 · OSINT');
  if (osintOutput && Object.keys(osintOutput).length > 0) {
    Object.entries(osintOutput).forEach(([source, data]) => {
      const status = data && data.error ? '⚠ FAIL' : '✓ OK';
      lines.push(`**${source}** [${status}]`);
      if (data && data.error) {
        lines.push(`> Error: ${data.error}`);
      } else if (data) {
        const snippet = JSON.stringify(data).slice(0, 300);
        lines.push(`> \`${snippet}${snippet.length >= 300 ? '…' : ''}\``);
      }
      lines.push('');
    });
  } else {
    lines.push('_No OSINT data available._');
    lines.push('');
  }

  // ── 5. Risk Assessment ────────────────────────────────────────────────────
  lines.push('## 5 · Risk Assessment');
  if (riskOutput) {
    const { score, level, signals } = riskOutput;
    lines.push(`**Score:** ${score}/100  **Level:** ${level.toUpperCase()}`);
    lines.push('');
    lines.push('| Signal | — |');
    lines.push('|--------|---|');
    signals.forEach(s => lines.push(`| ${s} | — |`));
  } else {
    lines.push('_Risk assessment not performed._');
  }
  lines.push('');

  // ── 6. AI Analysis ────────────────────────────────────────────────────────
  lines.push('## 6 · AI Analysis');
  if (openAI) {
    lines.push(openAI);
  } else {
    lines.push('_AI analysis not available (OPENAI_API_KEY not set or skipped)._');
  }
  lines.push('');

  // ── 7. Data Sources & Limitations ────────────────────────────────────────
  lines.push('## 7 · Data Sources & Limitations');
  const sources = [];
  if (webResults) sources.push('Web Search');
  if (walletSummary) sources.push(`Blockchain RPC (${chain})`);
  if (bridgeOutput && bridgeOutput.etherscan && !bridgeOutput.etherscan.error) sources.push('Etherscan');
  if (bridgeOutput && bridgeOutput.arkham && !bridgeOutput.arkham.error) sources.push('Arkham Intelligence');
  if (osintOutput) sources.push(...Object.keys(osintOutput));
  if (socialOutput) sources.push('GitHub Social');
  lines.push('**Sources queried:** ' + (sources.length ? sources.join(', ') : 'none'));
  lines.push('');
  lines.push('> ⚠ Data is as-of query time. Bridge and OSINT results require funded API keys for full coverage. This report is investigative, not legal evidence.');

  return lines.join('\n');
}

module.exports = { formatReport };
