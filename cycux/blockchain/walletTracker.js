const { ethers } = require('ethers');
const { detectChain, rpcForChain, chains, initChains, PUBLIC_RPC } = require('./chains');
require('dotenv').config();

let chainsReady = null;
function ensureChains() {
  if (!chainsReady) chainsReady = initChains();
  return chainsReady;
}

async function getProviderForChain(chainKey) {
  await ensureChains();
  const urls = [rpcForChain(chainKey)].filter(Boolean);
  const fallbacks = (PUBLIC_RPC && PUBLIC_RPC[chainKey]) || [];
  for (const u of fallbacks) {
    if (!urls.includes(u)) urls.push(u);
  }
  const chainId = chains[chainKey] && chains[chainKey].chainId;
  for (const rpc of urls) {
    try {
      const provider = chainId
        ? new ethers.JsonRpcProvider(rpc, chainId, { staticNetwork: true })
        : new ethers.JsonRpcProvider(rpc);
      return provider;
    } catch (e) { /* try next RPC */ }
  }
  return null;
}

async function getUSDCBalance(provider, address, usdcAddress) {
  try {
    const ERC20 = [
      'function balanceOf(address) view returns (uint256)',
      'function decimals() view returns (uint8)'
    ];
    const contract = new ethers.Contract(usdcAddress, ERC20, provider);
    const [bal, dec] = await Promise.all([contract.balanceOf(address), contract.decimals()]);
    const decimals = Number(dec);
    return {
      raw: bal.toString(),
      decimals,
      formatted: ethers.formatUnits(bal, decimals)
    };
  } catch (e) {
    return { error: String(e) };
  }
}

module.exports.getSummary = async function getSummary(address, options = {}) {
  await ensureChains();
  const hint = options.chain || null;
  const chainKey = detectChain(address, hint);
  const provider = await getProviderForChain(chainKey);
  const result = { address, chain: chainKey, errors: [] };

  if (!provider) {
    result.errors.push(`No RPC provider for chain ${chainKey}. Set corresponding RPC env var.`);
    return result;
  }

  try {
    const nativeBalance = await provider.getBalance(address);
    result.nativeBalanceWei = nativeBalance.toString();
    result.nativeBalance = chainKey === 'arc-testnet'
      ? ethers.formatUnits(nativeBalance, 18)
      : ethers.formatEther(nativeBalance);
    result.nativeSymbol = chainKey === 'arc-testnet' ? 'USDC (native gas)' : 'ETH';
  } catch (e) { result.errors.push('nativeBalance:' + String(e)); }

  try {
    const txCount = await provider.getTransactionCount(address);
    result.txCount = txCount;
  } catch (e) { result.errors.push('txCount:' + String(e)); }

  // USDC balance if known
  const usdcAddr = (chains[chainKey] && chains[chainKey].usdc) || process.env.ARC_TESTNET_USDC_ERC20 || null;
  if (usdcAddr) {
    const usdc = await getUSDCBalance(provider, address, usdcAddr);
    if (usdc.error) result.errors.push('usdc:' + usdc.error);
    else result.usdcBalance = usdc;
  }

  // recent transfers - minimal: fetch latest block txs is expensive; skip unless provider supports eth_getLogs
  try {
    const iface = provider; // placeholder
    // leave recentTransfers empty for now
    result.recentTransfers = [];
  } catch (e) { result.errors.push('recentTransfers:' + String(e)); }

  // Circle CLI balance will be handled externally
  result.circleBalance = null;

  return result;
};
