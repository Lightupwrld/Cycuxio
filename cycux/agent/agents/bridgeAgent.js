const etherscan = require('../tools/etherscan');
const arkham = require('../tools/arkham');

const bridgeKeywords = [
  'bridge',
  'wormhole',
  'cctp',
  'multichain',
  'axelar',
  'hop',
  'allbridge',
  'socket',
  'layerzero'
];

function findBridgeHits(txs) {
  const list = txs && txs.result ? txs.result : [];
  return list.filter(tx => {
    try {
      if (!tx) return false;
      const normalized = `${tx.to || ''} ${tx.input || ''} ${tx.hash || ''}`.toLowerCase();
      if (bridgeKeywords.some(keyword => normalized.includes(keyword))) return true;
      // large value heuristic (>1 ETH)
      if (tx.value) {
        try {
          const v = BigInt(tx.value);
          if (v > 1000000000000000000n) return true;
        } catch (e) { /* ignore parse errors */ }
      }
      return false;
    } catch (e) {
      return false;
    }
  });
}

module.exports.scanForBridges = async function scanForBridges(address) {
  const results = {
    address,
    etherscan: null,
    arkham: null,
    suspiciousCount: 0,
    sample: []
  };

  const [txList, arkhamInfo] = await Promise.allSettled([
    etherscan.getTxList(address),
    arkham.searchAddress(address)
  ]);

  if (txList.status === 'fulfilled') {
    results.etherscan = txList.value;
    if (txList.value && !txList.value.error) {
      const suspicious = findBridgeHits(txList.value);
      results.suspiciousCount = suspicious.length;
      results.sample = suspicious.slice(0, 3).map(s => ({ hash: s.hash, to: s.to, value: s.value }));
    }
  } else {
    results.etherscan = { error: txList.reason?.toString() };
  }

  if (arkhamInfo.status === 'fulfilled') {
    results.arkham = arkhamInfo.value;
  } else {
    results.arkham = { error: arkhamInfo.reason?.toString() };
  }

  return results;
};
