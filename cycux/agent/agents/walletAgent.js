const walletTracker = require('../../blockchain/walletTracker');
const { initChains, getQuickNodeChainKey, getQuickNodeChainId } = require('../../blockchain/chains');

module.exports.analyze = async function analyze(query) {
  await initChains();
  const addrMatch = query.match(/0x[a-fA-F0-9]{40}/i);
  if (!addrMatch) {
    return { walletSummary: null, note: 'walletAgent: no address in query' };
  }

  const addr = addrMatch[0];
  const q = String(query).toLowerCase();
  const chainsToScan = [];
  if (q.includes('arc')) chainsToScan.push('arc-testnet');
  if (q.includes('base')) chainsToScan.push('base');
  if (q.includes('eth') || q.includes('ethereum')) chainsToScan.push('ethereum');
  if (chainsToScan.length === 0) {
    chainsToScan.push('ethereum', 'base', 'arc-testnet');
  }

  const byChain = {};
  for (const chain of [...new Set(chainsToScan)]) {
    byChain[chain] = await walletTracker.getSummary(addr, { chain });
  }

  const primary = byChain.ethereum || byChain.base || byChain['arc-testnet'] || Object.values(byChain)[0];

  return {
    walletSummary: primary,
    byChain,
    quicknode: {
      chainId: getQuickNodeChainId(),
      mappedChain: getQuickNodeChainKey() || 'unresolved'
    },
    note: 'walletAgent: multi-chain scan (QuickNode used only for its detected chain)'
  };
};
