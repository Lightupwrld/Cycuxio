require('dotenv').config();

const { ethers } = require('ethers');

const chains = {
  ethereum: {
    chainId: 1,
    usdc: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    explorer: 'etherscan'
  },
  base: {
    chainId: 8453,
    usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    explorer: 'basescan'
  },
  'arc-testnet': {
    chainId: Number(process.env.ARC_TESTNET_CHAIN_ID || 5042002),
    usdc: process.env.ARC_TESTNET_USDC_ERC20 || '0x3600000000000000000000000000000000000000',
    explorer: null
  }
};

const PUBLIC_RPC = {
  ethereum: [
    'https://cloudflare-eth.com',
    'https://rpc.ankr.com/eth',
    'https://ethereum-rpc.publicnode.com'
  ],
  base: [
    'https://mainnet.base.org',
    'https://base-rpc.publicnode.com'
  ]
};

let quicknodeChainKey = null;
let quicknodeChainId = null;

async function resolveQuickNodeChain() {
  if (quicknodeChainKey !== null) return quicknodeChainKey;
  const url = process.env.QUICKNODE_URL;
  if (!url) {
    quicknodeChainKey = '';
    return quicknodeChainKey;
  }
  try {
    const provider = new ethers.JsonRpcProvider(url);
    const net = await provider.getNetwork();
    const id = Number(net.chainId);
    quicknodeChainId = id;
    if (id === 5042002) quicknodeChainKey = 'arc-testnet';
    else if (id === 8453) quicknodeChainKey = 'base';
    else if (id === 1) quicknodeChainKey = 'ethereum';
    else quicknodeChainKey = '';
  } catch (e) {
    quicknodeChainKey = '';
  }
  return quicknodeChainKey;
}

function detectChain(address, hint) {
  if (hint) {
    const h = String(hint).toLowerCase();
    if (h.includes('arc')) return 'arc-testnet';
    if (h.includes('base')) return 'base';
    if (h.includes('eth') || h.includes('ethereum')) return 'ethereum';
  }
  const arcWallet = (process.env.CIRCLE_ARC_TESTNET_WALLET || '').toLowerCase();
  if (arcWallet && typeof address === 'string' && address.toLowerCase() === arcWallet) {
    return 'arc-testnet';
  }
  if (quicknodeChainKey === 'arc-testnet' && !hint) {
    return 'arc-testnet';
  }
  if (typeof address === 'string' && address.startsWith('0x')) return 'ethereum';
  return 'ethereum';
}

function rpcForChain(chainKey) {
  if (!chains[chainKey]) return null;

  if (chainKey === 'ethereum') {
    if (process.env.ALCHEMY_API_KEY) {
      return `https://eth-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;
    }
    if (quicknodeChainKey === 'ethereum' && process.env.QUICKNODE_URL) {
      return process.env.QUICKNODE_URL;
    }
    return PUBLIC_RPC.ethereum[0];
  }

  if (chainKey === 'base') {
    if (quicknodeChainKey === 'base' && process.env.QUICKNODE_URL) {
      return process.env.QUICKNODE_URL;
    }
    return PUBLIC_RPC.base[0];
  }

  if (chainKey === 'arc-testnet') {
    if (quicknodeChainKey === 'arc-testnet' && process.env.QUICKNODE_URL) {
      return process.env.QUICKNODE_URL;
    }
    if (process.env.ARC_TESTNET_RPC_URL) return process.env.ARC_TESTNET_RPC_URL;
    return null;
  }

  return null;
}

async function initChains() {
  await resolveQuickNodeChain();
}

module.exports = {
  chains,
  detectChain,
  rpcForChain,
  resolveQuickNodeChain,
  initChains,
  getQuickNodeChainKey: () => quicknodeChainKey,
  getQuickNodeChainId: () => quicknodeChainId,
  PUBLIC_RPC
};
