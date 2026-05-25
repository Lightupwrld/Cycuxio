/**
 * CycuX Forensic Intelligence Engine
 * Comprehensive Arc Testnet wallet investigation
 */

const { ethers } = require('ethers');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config();

const ARC_TESTNET_RPC = process.env.ARC_TESTNET_RPC_URL || 'https://rpc.testnet.arc.network';
const ARC_CHAIN_ID = 5042002;
const USDC_ERC20 = '0x3600000000000000000000000000000000000000'; // ERC-20 USDC (6 decimals)

// === DATABASE SETUP ===
let db;

function initDB() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(':memory:', (err) => {
      if (err) return reject(err);
      db.run(`
        CREATE TABLE investigations (
          id INTEGER PRIMARY KEY,
          address TEXT UNIQUE,
          risk_score REAL,
          classification TEXT,
          summary TEXT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `, resolve);
    });
  });
}

function getProvider() {
  return new ethers.JsonRpcProvider(ARC_TESTNET_RPC, ARC_CHAIN_ID, { staticNetwork: true });
}

// === WALLET SUMMARY ===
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

// === TRANSACTION HISTORY ===
async function getTransactionHistory(address, limit = 50) {
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    const transactions = [];
    const fromBlock = Math.max(0, blockNum - 1000);
    
    // Get all transaction receipts for address (incoming and outgoing)
    for (let i = blockNum - 100; i <= blockNum; i += 5) {
      const block = await provider.getBlock(i);
      if (!block) continue;
      
      for (const txHash of block.transactions) {
        try {
          const tx = await provider.getTransaction(txHash);
          
          if (tx && (tx.from.toLowerCase() === address.toLowerCase() || 
                     (tx.to && tx.to.toLowerCase() === address.toLowerCase()))) {
            const receipt = await provider.getTransactionReceipt(txHash);
            
            transactions.push({
              hash: tx.hash,
              from: tx.from,
              to: tx.to,
              value: ethers.formatUnits(tx.value, 18),
              gasUsed: receipt ? receipt.gasUsed.toString() : 'unknown',
              status: receipt ? (receipt.status ? 'success' : 'failed') : 'pending',
              blockNumber: tx.blockNumber,
              type: tx.from.toLowerCase() === address.toLowerCase() ? 'OUT' : 'IN',
              isContract: tx.data !== '0x' && tx.data.length > 2
            });
          }
        } catch (e) {
          // Continue scanning
        }
      }
    }
    
    return transactions.sort((a, b) => b.blockNumber - a.blockNumber).slice(0, limit);
  } catch (err) {
    return [];
  }
}

// === USDC FLOW ANALYSIS ===
async function analyzeUSDCFlows(address) {
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    const iface = new ethers.Interface(['event Transfer(address indexed from, address indexed to, uint256 value)']);
    
    const logs = await provider.getLogs({
      address: USDC_ERC20,
      fromBlock: Math.max(0, blockNum - 2000),
      toBlock: blockNum,
      topics: [
        ethers.id('Transfer(address,address,uint256)'),
        null,
        null
      ]
    });
    
    const transfers = [];
    const connectedAddresses = new Set();
    let inFlow = 0n;
    let outFlow = 0n;
    
    for (const log of logs) {
      try {
        const parsed = iface.parseLog(log);
        const from = parsed.args[0];
        const to = parsed.args[1];
        const amount = parsed.args[2];
        
        if (from.toLowerCase() === address.toLowerCase()) {
          transfers.push({
            type: 'OUT',
            to,
            amount: ethers.formatUnits(amount, 6),
            block: log.blockNumber
          });
          outFlow += amount;
          connectedAddresses.add(to);
        } else if (to.toLowerCase() === address.toLowerCase()) {
          transfers.push({
            type: 'IN',
            from,
            amount: ethers.formatUnits(amount, 6),
            block: log.blockNumber
          });
          inFlow += amount;
          connectedAddresses.add(from);
        }
      } catch (e) {
        // Continue
      }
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

// === BEHAVIORAL CLASSIFICATION ===
function classifyWallet(summary, txHistory, usdcFlows) {
  let classification = 'UNKNOWN';
  const indicators = [];
  
  const txCount = summary.txCount || 0;
  const usdcBalance = parseFloat(summary.usdcBalance) || 0;
  const nativeBalance = parseFloat(summary.nativeBalance) || 0;
  
  // Failed tx detector
  const failedTxs = txHistory.filter(t => t.status === 'failed').length;
  const successTxs = txHistory.filter(t => t.status === 'success').length;
  
  // Contract interaction detector
  const contractInteractions = txHistory.filter(t => t.isContract).length;
  
  // High-value transfers
  const largeTransfers = txHistory.filter(t => parseFloat(t.value) > 1).length;
  
  // Analysis logic
  if (txCount === 0) {
    classification = 'NEW_ACCOUNT';
    indicators.push('No transaction history');
  } else if (txCount > 100) {
    classification = 'ACTIVE_USER';
    indicators.push('High transaction count');
  } else if (contractInteractions > 5) {
    classification = 'TRADER';
    indicators.push('Frequent contract interactions');
  } else if (failedTxs > successTxs * 2) {
    classification = 'BOT_SUSPECT';
    indicators.push('Unusually high failed tx rate');
  } else if (usdcBalance > 1000 || nativeBalance > 10) {
    classification = 'WHALE';
    indicators.push('High balance holding');
  } else if (txCount < 5) {
    classification = 'MINIMAL_USER';
    indicators.push('Very few transactions');
  } else {
    classification = 'NORMAL_USER';
    indicators.push('Standard activity pattern');
  }
  
  return { classification, indicators };
}

// === RISK SCORING ===
function calculateRiskScore(summary, txHistory, usdcFlows, classification) {
  let riskScore = 0;
  const riskFactors = [];
  
  // 1. Transaction count analysis (high diversity = lower risk)
  if (summary.txCount === 0) {
    riskScore += 30;
    riskFactors.push('No transaction history (+30)');
  } else if (summary.txCount < 5) {
    riskScore += 15;
    riskFactors.push('Low transaction count (+15)');
  }
  
  // 2. Failed transaction ratio
  const failedTxs = txHistory.filter(t => t.status === 'failed').length;
  if (failedTxs > txHistory.length * 0.3) {
    riskScore += 20;
    riskFactors.push(`High failed tx ratio (${failedTxs}/${txHistory.length}) (+20)`);
  }
  
  // 3. Gas consumption patterns
  const highGasTxs = txHistory.filter(t => {
    try {
      return parseInt(t.gasUsed) > 21000; // Standard tx is 21k
    } catch {
      return false;
    }
  }).length;
  
  if (highGasTxs === txHistory.length && txHistory.length > 0) {
    riskScore += 15;
    riskFactors.push('All transactions use non-standard gas (+15)');
  }
  
  // 4. USDC flow balance
  const netFlow = parseFloat(usdcFlows.netFlow) || 0;
  if (netFlow < 0 && Math.abs(netFlow) > 100) {
    riskScore += 10;
    riskFactors.push(`Large outflow (-${Math.abs(netFlow)} USDC) (+10)`);
  }
  
  // 5. Counterparty concentration
  if (usdcFlows.connectedAddresses && usdcFlows.connectedAddresses.length === 1) {
    riskScore += 15;
    riskFactors.push('All USDC flows to/from single address (+15)');
  }
  
  // 6. Classification-based risk
  if (classification.includes('BOT')) {
    riskScore += 25;
    riskFactors.push('Bot-like behavior detected (+25)');
  }
  
  // Cap at 100
  riskScore = Math.min(riskScore, 100);
  
  return {
    score: riskScore,
    factors: riskFactors,
    level: riskScore < 20 ? 'LOW' : riskScore < 50 ? 'MEDIUM' : 'HIGH'
  };
}

// === SUSPICIOUS PATTERN DETECTION ===
function detectSuspiciousPatterns(summary, txHistory, usdcFlows) {
  const patterns = [];
  
  // Pattern 1: Zero balance + activity
  if (parseFloat(summary.nativeBalance) === 0 && summary.txCount > 0) {
    patterns.push('❌ Zero balance but active (possible drainage)');
  }
  
  // Pattern 2: Rapid USDC distribution
  if (usdcFlows.recentTransfers && usdcFlows.recentTransfers.length > 5) {
    const recentOut = usdcFlows.recentTransfers.filter(t => t.type === 'OUT').length;
    if (recentOut === usdcFlows.recentTransfers.length) {
      patterns.push('⚠️  Only outgoing USDC transfers (possible distributor)');
    }
  }
  
  // Pattern 3: Only contract interactions
  const contractTxs = txHistory.filter(t => t.isContract).length;
  if (contractTxs === txHistory.length && txHistory.length > 0) {
    patterns.push('⚠️  All transactions are contract interactions (possible bot)');
  }
  
  // Pattern 4: Address with many failures
  const failRate = txHistory.filter(t => t.status === 'failed').length / txHistory.length;
  if (failRate > 0.5) {
    patterns.push('❌ High transaction failure rate (possible griefing)');
  }
  
  // Pattern 5: Suspicious gas patterns
  const gasValues = txHistory.map(t => parseInt(t.gasUsed)).filter(v => !isNaN(v));
  if (gasValues.length > 0) {
    const avgGas = gasValues.reduce((a, b) => a + b, 0) / gasValues.length;
    if (avgGas > 100000) {
      patterns.push('⚠️  Unusually high average gas usage (possible complex operations)');
    }
  }
  
  return patterns;
}

// === MAIN FORENSIC ANALYSIS ===
async function investigateWallet(address) {
  console.log('\n' + '='.repeat(80));
  console.log('🔍 CYCUX FORENSIC INTELLIGENCE ENGINE - ARC TESTNET WALLET INVESTIGATION');
  console.log('='.repeat(80) + '\n');
  
  console.log(`🎯 Target Address: ${address}\n`);
  
  try {
    // Validate address
    if (!ethers.isAddress(address)) {
      throw new Error('Invalid Ethereum address');
    }
    
    // Gather data
    console.log('📊 GATHERING INTELLIGENCE...\n');
    
    const [summary, txHistory, usdcFlows] = await Promise.all([
      getWalletSummary(address),
      getTransactionHistory(address),
      analyzeUSDCFlows(address)
    ]);
    
    if (summary.error) throw new Error(summary.error);
    
    // Classify and score
    const { classification, indicators } = classifyWallet(summary, txHistory, usdcFlows);
    const riskAssessment = calculateRiskScore(summary, txHistory, usdcFlows, classification);
    const suspiciousPatterns = detectSuspiciousPatterns(summary, txHistory, usdcFlows);
    
    // === OUTPUT REPORT ===
    console.log('\n1️⃣  WALLET SUMMARY');
    console.log('─'.repeat(80));
    console.log(`Address:              ${address}`);
    console.log(`Native Balance:       ${summary.nativeBalance} Arc Native Token`);
    console.log(`USDC Balance:         ${summary.usdcBalance} USDC`);
    console.log(`Total Value:          $${summary.totalValue} (estimated)`);
    console.log(`Transaction Count:    ${summary.txCount}`);
    console.log(`Account Age:          Arc Testnet\n`);
    
    console.log('2️⃣  RISK SCORE');
    console.log('─'.repeat(80));
    console.log(`Overall Risk:         ${riskAssessment.score}/100 (${riskAssessment.level})`);
    console.log(`Risk Factors:`);
    riskAssessment.factors.forEach(factor => console.log(`  • ${factor}`));
    console.log();
    
    console.log('3️⃣  KEY FINDINGS');
    console.log('─'.repeat(80));
    console.log(`Classification:       ${classification}`);
    console.log(`Behavior Indicators:`);
    indicators.forEach(ind => console.log(`  • ${ind}`));
    console.log();
    
    console.log('4️⃣  TRANSACTION PATTERNS');
    console.log('─'.repeat(80));
    const successTxs = txHistory.filter(t => t.status === 'success').length;
    const failedTxs = txHistory.filter(t => t.status === 'failed').length;
    const contractTxs = txHistory.filter(t => t.isContract).length;
    
    console.log(`Total Transactions:   ${txHistory.length}`);
    console.log(`  → Successful:       ${successTxs}`);
    console.log(`  → Failed:           ${failedTxs}`);
    console.log(`  → Contract Calls:   ${contractTxs}`);
    
    if (txHistory.length > 0) {
      console.log(`\nRecent Activity:`);
      txHistory.slice(0, 5).forEach(tx => {
        console.log(`  • Block ${tx.blockNumber}: ${tx.type} ${tx.value} value [${tx.status}]`);
      });
    }
    console.log();
    
    console.log('5️⃣  USDC ACTIVITY');
    console.log('─'.repeat(80));
    console.log(`Total USDC Transfers: ${usdcFlows.totalTransfers}`);
    console.log(`Inflow:               ${usdcFlows.inFlow} USDC`);
    console.log(`Outflow:              ${usdcFlows.outFlow} USDC`);
    console.log(`Net Flow:             ${usdcFlows.netFlow} USDC`);
    console.log();
    
    console.log('6️⃣  CONNECTED WALLETS');
    console.log('─'.repeat(80));
    if (usdcFlows.connectedAddresses && usdcFlows.connectedAddresses.length > 0) {
      console.log(`Counterparties (${usdcFlows.connectedAddresses.length}):`);
      usdcFlows.connectedAddresses.forEach((addr, i) => {
        console.log(`  ${i + 1}. ${addr.substring(0, 10)}...${addr.substring(addr.length - 8)}`);
      });
    } else {
      console.log('No connected wallets detected');
    }
    console.log();
    
    console.log('7️⃣  SUSPICIOUS INDICATORS');
    console.log('─'.repeat(80));
    if (suspiciousPatterns.length > 0) {
      suspiciousPatterns.forEach(pattern => console.log(pattern));
    } else {
      console.log('✅ No suspicious patterns detected');
    }
    console.log();
    
    console.log('8️⃣  THREAT ASSESSMENT');
    console.log('─'.repeat(80));
    const threatLevel = riskAssessment.score < 20 ? '🟢 SAFE' : 
                        riskAssessment.score < 50 ? '🟡 CAUTION' : 
                        '🔴 THREAT';
    console.log(`Threat Level:         ${threatLevel}`);
    console.log(`Confidence:           ${txHistory.length > 10 ? 'HIGH' : txHistory.length > 3 ? 'MEDIUM' : 'LOW'}`);
    console.log();
    
    console.log('9️⃣  RECOMMENDED ACTIONS');
    console.log('─'.repeat(80));
    if (riskAssessment.score < 20) {
      console.log('✅ Safe to interact with');
      console.log('✅ Low risk for transactions');
    } else if (riskAssessment.score < 50) {
      console.log('⚠️  Monitor for suspicious behavior');
      console.log('⚠️  Use caution with large transfers');
    } else {
      console.log('🔴 AVOID INTERACTION');
      console.log('🔴 Flag for manual review');
      console.log('🔴 Alert security team if on mainnet');
    }
    console.log();
    
    console.log('🔟 CONFIDENCE LEVEL');
    console.log('─'.repeat(80));
    const confidence = txHistory.length > 10 ? 95 : txHistory.length > 5 ? 75 : txHistory.length > 1 ? 50 : 30;
    console.log(`Analysis Confidence:  ${confidence}%`);
    console.log(`(Based on ${txHistory.length} transactions analyzed)\n`);
    
    console.log('='.repeat(80));
    console.log('✅ FORENSIC ANALYSIS COMPLETE');
    console.log('='.repeat(80) + '\n');
    
  } catch (err) {
    console.error('❌ ANALYSIS FAILED:', err.message);
    process.exit(1);
  }
}

// === EXECUTION ===
const targetAddress = process.argv[2] || '0xAB18e0CCEE444D96d3F55DE56a08fDadf44f9408';

(async () => {
  await initDB();
  await investigateWallet(targetAddress);
})();
