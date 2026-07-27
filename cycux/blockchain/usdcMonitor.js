'use strict';
const { ethers } = require('ethers');
require('dotenv').config();

const ERC20_ABI = [
  'event Transfer(address indexed from, address indexed to, uint256 value)'
];

/**
 * Fetch recent USDC Transfer events for an address (as sender or receiver).
 * @param {ethers.Provider} provider
 * @param {string} address
 * @param {string} usdcContract
 * @param {number} limit
 */
async function getRecentUsdcTransfers(provider, address, usdcContract, limit = 10) {
  if (!provider || !usdcContract) return [];
  try {
    const iface = new ethers.Interface(ERC20_ABI);
    const transferTopic = iface.getEvent('Transfer').topicHash;
    const paddedAddr = ethers.zeroPadValue(address.toLowerCase(), 32);

    const latest = await provider.getBlockNumber();
    const fromBlock = Math.max(0, latest - 5000); // last ~5000 blocks

    // Fetch sends and receives in parallel
    const [sentLogs, recvLogs] = await Promise.all([
      provider.getLogs({
        fromBlock,
        toBlock: 'latest',
        address: usdcContract,
        topics: [transferTopic, paddedAddr]
      }),
      provider.getLogs({
        fromBlock,
        toBlock: 'latest',
        address: usdcContract,
        topics: [transferTopic, null, paddedAddr]
      })
    ]);

    const allLogs = [...sentLogs, ...recvLogs]
      .sort((a, b) => (b.blockNumber - a.blockNumber))
      .slice(0, limit);

    return allLogs.map(log => {
      try {
        const parsed = iface.parseLog(log);
        return {
          txHash: log.transactionHash,
          blockNumber: log.blockNumber,
          from: parsed.args[0],
          to: parsed.args[1],
          value: ethers.formatUnits(parsed.args[2], 6),
          direction: parsed.args[0].toLowerCase() === address.toLowerCase() ? 'out' : 'in'
        };
      } catch (e) {
        return { txHash: log.transactionHash, blockNumber: log.blockNumber, raw: true };
      }
    });
  } catch (e) {
    return [{ error: String(e) }];
  }
}

module.exports = { getRecentUsdcTransfers };
