require('dotenv').config();

const chains = {
  ethereum: {
    env: 'ALCHEMY_API_KEY',
    chainId: 1,
    usdc: null,
    explorer: 'etherscan'
  },
  base: {
    env: 'QUICKNODE_URL',
    chainId: 8453,
    usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    explorer: 'basescan'
  },
  'arc-testnet': {
    env: 'ARC_TESTNET_RPC_URL',
    chainId: process.env.ARC_TESTNET_CHAIN_ID ? Number(process.env.ARC_TESTNET_CHAIN_ID) : 5042002,
    usdc: process.env.ARC_TESTNET_USDC_ERC20 || '0x3600000000000000000000000000000000000000',
    explorer: null
  }
};

function detectChain(address, hint) {
  if (hint) {
    const h = hint.toLowerCase();
    if (h.includes('arc')) return 'arc-testnet';
    if (h.includes('base')) return 'base';
    if (h.includes('eth') || h.includes('ethereum')) return 'ethereum';
  }
  if (typeof address === 'string' && address.startsWith('0x')) return 'ethereum';
  return 'ethereum';
}

function rpcForChain(chainKey) {
  const cfg = chains[chainKey];
  if (!cfg) return null;
  if (chainKey === 'ethereum') {
    if (process.env.ALCHEMY_API_KEY) return `https://eth-mainnet.alchemyapi.io/v2/${process.env.ALCHEMY_API_KEY}`;
    if (process.env.QUICKNODE_URL) return process.env.QUICKNODE_URL;
    return null;
  }
  if (chainKey === 'base') {
    if (process.env.QUICKNODE_URL) return process.env.QUICKNODE_URL;
    return null;
  }
  if (chainKey === 'arc-testnet') {
    if (process.env.ARC_TESTNET_RPC_URL) return process.env.ARC_TESTNET_RPC_URL;
    return null;
  }
  return null;
}

module.exports = { chains, detectChain, rpcForChain };
