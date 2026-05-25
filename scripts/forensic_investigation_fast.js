/**
 * CycuX Forensic Intelligence Engine (Optimized)
 * Fast wallet investigation with minimal RPC calls
 */

const { ethers } = require('ethers');
require('dotenv').config();

const ARC_TESTNET_RPC = process.env.ARC_TESTNET_RPC_URL || 'https://rpc.testnet.arc.network';
const ARC_CHAIN_ID = 5042002;
const USDC_ERC20 = '0x3600000000000000000000000000000000000000';

function getProvider() {
  return new ethers.JsonRpcProvider(ARC_TESTNET_RPC, ARC_CHAIN_ID, { staticNetwork: true });
}

// === FAST WALLET SUMMARY ===
async function getWalletSummary(address) {
  const provider = getProvider();
  
  try {
    const [nativeBalance, txCount] = await Promise.all([
      provider.getBalance(address),
      provider.getTransactionCount(address)
    ]);
    
    // Get USDC balance
    const erc20ABI = ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)'];
    const contract = new ethers.Contract(USDC_ERC20, erc20ABI, provider);
    const [usdcRaw, decimals] = await Promise.all([
      contract.balanceOf(address),
      contract.decimals()
    ]);
    
    return {
      address,
      nativeBalance: ethers.formatUnits(nativeBalance, 18),
      txCount: Number(txCount),
      usdcBalance: ethers.formatUnits(usdcRaw, Number(decimals)),
      totalValue: (parseFloat(ethers.formatUnits(nativeBalance, 18)) + parseFloat(ethers.formatUnits(usdcRaw, Number(decimals)))).toFixed(2)
    };
  } catch (err) {
    return { error: err.message };
  }
}

// === FAST USDC ANALYSIS (Limited Range) ===
async function analyzeUSDCFlows(address) {
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    const iface = new ethers.Interface(['event Transfer(address indexed from, address indexed to, uint256 value)']);
    
    // Smaller block range
    const logs = await provider.getLogs({
      address: USDC_ERC20,
      fromBlock: Math.max(0, blockNum - 500),
      toBlock: blockNum,
      topics: [ethers.id('Transfer(address,address,uint256)')]
    });
    
    const connectedAddresses = new Set();
    let inFlow = 0n;
    let outFlow = 0n;
    let transfers = [];
    
    for (const log of logs) {
      try {
        const parsed = iface.parseLog(log);
        const from = parsed.args[0];
        const to = parsed.args[1];
        const amount = parsed.args[2];
        
        if (from.toLowerCase() === address.toLowerCase()) {
          outFlow += amount;
          connectedAddresses.add(to);
          transfers.push({ type: 'OUT', to, amount: ethers.formatUnits(amount, 6) });
        } else if (to.toLowerCase() === address.toLowerCase()) {
          inFlow += amount;
          connectedAddresses.add(from);
          transfers.push({ type: 'IN', from, amount: ethers.formatUnits(amount, 6) });
        }
      } catch (e) { }
    }
    
    return {
      totalTransfers: transfers.length,
      inFlow: ethers.formatUnits(inFlow, 6),
      outFlow: ethers.formatUnits(outFlow, 6),
      netFlow: ethers.formatUnits(inFlow - outFlow, 6),
      connectedAddresses: Array.from(connectedAddresses).slice(0, 10),
      recentTransfers: transfers.slice(0, 10)
    };
  } catch (err) {
    return { error: err.message };
  }
}

// === CLASSIFICATION ===
function classifyWallet(summary, usdcFlows) {
  const txCount = summary.txCount || 0;
  const usdcBalance = parseFloat(summary.usdcBalance) || 0;
  const nativeBalance = parseFloat(summary.nativeBalance) || 0;
  const totalValue = parseFloat(summary.totalValue) || 0;
  
  if (txCount === 0) return 'NEW_ACCOUNT';
  if (usdcBalance > 1000 || nativeBalance > 10) return 'WHALE';
  if (txCount > 100) return 'ACTIVE_USER';
  if (txCount < 5) return 'MINIMAL_USER';
  return 'NORMAL_USER';
}

// === RISK SCORING ===
function calculateRiskScore(summary, usdcFlows) {
  let riskScore = 0;
  const factors = [];
  
  if (summary.txCount === 0) {
    riskScore += 25;
    factors.push('No transaction history (+25)');
  } else if (summary.txCount < 3) {
    riskScore += 10;
    factors.push('Very low transaction count (+10)');
  }
  
  const netFlow = parseFloat(usdcFlows.netFlow) || 0;
  if (netFlow < -100) {
    riskScore += 15;
    factors.push('Large outflow pattern (+15)');
  }
  
  if (usdcFlows.connectedAddresses.length === 1 && usdcFlows.totalTransfers > 1) {
    riskScore += 10;
    factors.push('Single counterparty concentration (+10)');
  }
  
  return {
    score: Math.min(riskScore, 100),
    factors,
    level: riskScore < 20 ? 'LOW' : riskScore < 50 ? 'MEDIUM' : 'HIGH'
  };
}

// === MAIN ===
async function investigateWallet(address) {
  console.log('\n' + '='.repeat(80));
  console.log('🔍 CYCUX FORENSIC INTELLIGENCE - WALLET INVESTIGATION');
  console.log('='.repeat(80) + '\n');
  
  console.log(`🎯 Target: ${address}\n`);
  
  try {
    if (!ethers.isAddress(address)) throw new Error('Invalid address');
    
    console.log('📊 GATHERING INTELLIGENCE...\n');
    
    const [summary, usdcFlows] = await Promise.all([
      getWalletSummary(address),
      analyzeUSDCFlows(address)
    ]);
    
    if (summary.error) throw new Error(summary.error);
    if (usdcFlows.error) {
      usdcFlows.totalTransfers = 0;
      usdcFlows.inFlow = '0';
      usdcFlows.outFlow = '0';
      usdcFlows.netFlow = '0';
      usdcFlows.connectedAddresses = [];
      usdcFlows.recentTransfers = [];
    }
    
    const classification = classifyWallet(summary, usdcFlows);
    const riskAssessment = calculateRiskScore(summary, usdcFlows);
    
    // === REPORT ===
    console.log('1️⃣  WALLET SUMMARY');
    console.log('─'.repeat(80));
    console.log(`Address:              ${address}`);
    console.log(`Native Balance:       ${summary.nativeBalance} Arc tokens`);
    console.log(`USDC Balance:         ${summary.usdcBalance} USDC`);
    console.log(`Total Value:          $${summary.totalValue}`);
    console.log(`On-Chain Txs:         ${summary.txCount}\n`);
    
    console.log('2️⃣  RISK SCORE');
    console.log('─'.repeat(80));
    console.log(`Score:                ${riskAssessment.score}/100 (${riskAssessment.level})`);
    if (riskAssessment.factors.length > 0) {
      riskAssessment.factors.forEach(f => console.log(`  • ${f}`));
    } else {
      console.log('  No risk factors detected');
    }
    console.log();
    
    console.log('3️⃣  KEY FINDINGS');
    console.log('─'.repeat(80));
    console.log(`Classification:       ${classification}`);
    console.log(`Account Status:       ${summary.txCount === 0 ? 'Fresh/Untouched' : 'Active'}\n`);
    
    console.log('4️⃣  TRANSACTION PATTERNS');
    console.log('─'.repeat(80));
    console.log(`Confirmed Txs:        ${summary.txCount}`);
    console.log(`Status:               ${summary.txCount === 0 ? 'No history' : 'Established'}\n`);
    
    console.log('5️⃣  USDC ACTIVITY');
    console.log('─'.repeat(80));
    console.log(`USDC Transfers:       ${usdcFlows.totalTransfers}`);
    console.log(`Inflow:               ${usdcFlows.inFlow} USDC`);
    console.log(`Outflow:              ${usdcFlows.outFlow} USDC`);
    console.log(`Net:                  ${usdcFlows.netFlow} USDC\n`);
    
    console.log('6️⃣  CONNECTED WALLETS');
    console.log('─'.repeat(80));
    if (usdcFlows.connectedAddresses.length > 0) {
      console.log(`Counterparties (${usdcFlows.connectedAddresses.length}):`);
      usdcFlows.connectedAddresses.slice(0, 5).forEach((addr, i) => {
        console.log(`  ${i + 1}. ${addr.substring(0, 10)}...${addr.substring(addr.length - 8)}`);
      });
    } else {
      console.log('None detected');
    }
    console.log();
    
    console.log('7️⃣  SUSPICIOUS INDICATORS');
    console.log('─'.repeat(80));
    if (summary.txCount === 0) {
      console.log('⚠️  Fresh account - no history to analyze');
    } else if (parseFloat(summary.nativeBalance) === 0 && summary.txCount > 0) {
      console.log('❌ Zero balance but active (possible drainage)');
    } else if (usdcFlows.totalTransfers === 0 && summary.txCount > 5) {
      console.log('⚠️  Active on-chain but no USDC movement');
    } else {
      console.log('✅ No critical indicators');
    }
    console.log();
    
    console.log('8️⃣  THREAT ASSESSMENT');
    console.log('─'.repeat(80));
    const threat = riskAssessment.score < 20 ? '🟢 SAFE' : 
                   riskAssessment.score < 50 ? '🟡 CAUTION' : 
                   '🔴 HIGH RISK';
    console.log(`Level:                ${threat}`);
    console.log(`Assessment:           ${summary.txCount === 0 ? 'Unproven' : 'Evaluable'}\n`);
    
    console.log('9️⃣  RECOMMENDED ACTIONS');
    console.log('─'.repeat(80));
    if (summary.txCount === 0) {
      console.log('• New account - low historical data');
      console.log('• Monitor future activity');
      console.log('• Safe for small test transactions');
    } else if (riskAssessment.score < 20) {
      console.log('✅ Safe for transactions');
      console.log('✅ Low risk profile');
    } else {
      console.log('⚠️  Monitor closely');
      console.log('⚠️  Limit exposure');
    }
    console.log();
    
    console.log('🔟 CONFIDENCE LEVEL');
    console.log('─'.repeat(80));
    const conf = summary.txCount > 10 ? 95 : summary.txCount > 3 ? 70 : summary.txCount > 0 ? 40 : 25;
    console.log(`Confidence:           ${conf}%`);
    console.log(`(Based on ${summary.txCount} on-chain transactions)\n`);
    
    console.log('='.repeat(80));
    console.log('✅ FORENSIC ANALYSIS COMPLETE');
    console.log('='.repeat(80) + '\n');
    
  } catch (err) {
    console.error('❌ ANALYSIS FAILED:', err.message);
    process.exit(1);
  }
}

const targetAddress = process.argv[2] || '0xAB18e0CCEE444D96d3F55DE56a08fDadf44f9408';
investigateWallet(targetAddress);
