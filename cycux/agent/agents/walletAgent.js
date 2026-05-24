const walletTracker = require('../../blockchain/walletTracker');

module.exports.analyze = async function analyze(query) {
  // very small example: if query contains an address, attempt monitor
  const addrMatch = query.match(/0x[a-fA-F0-9]{40}/);
  let tracker = null;
  if (addrMatch) {
    const addr = addrMatch[0];
    tracker = await walletTracker.getSummary(addr);
  }
  return { walletSummary: tracker, note: 'walletAgent: basic analysis' };
};
