const { ethers } = require('ethers');
const { detectChain, rpcForChain, chains } = require('./chains');
require('dotenv').config();

async function getProviderForChain(chainKey) {
  const rpc = rpcForChain(chainKey);
  if (!rpc) return null;
  try {
    return new ethers.JsonRpcProvider(rpc);
  } catch (e) {
    try { return new ethers.providers.JsonRpcProvider(rpc); } catch (e2) { return null; }
  }
}

async function getUSDCBalance(provider, address, usdcAddress) {
  try {
    const ERC20 = [
      'function balanceOf(address) view returns (uint256)',
      'function decimals() view returns (uint8)'
    ];
    const contract = new ethers.Contract(usdcAddress, ERC20, provider);
    const [bal, dec] = await Promise.all([contract.balanceOf(address), contract.decimals()]);
    return { raw: bal.toString(), decimals: dec };
  } catch (e) {
    return { error: String(e) };
  }
}

module.exports.getSummary = async function getSummary(address, options = {}) {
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
    result.nativeBalance = nativeBalance.toString();
    result.nativeSymbol = chainKey === 'arc-testnet' ? 'USDC(arc)' : 'ETH';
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
