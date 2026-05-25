/**
 * CycuX Arc Testnet Forensic Scanner
 * Scans for: high-risk patterns, honeypots, unusual deployments, token movements
 */

const { ethers } = require('ethers');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config();

const ARC_TESTNET_RPC = process.env.ARC_TESTNET_RPC_URL || 'https://rpc.testnet.arc.network';
const ARC_CHAIN_ID = 5042002;

// USDC contracts on Arc Testnet
const USDC_NATIVE = '0x0000000000000000000000000000000000000000'; // Native USDC (18 decimals)
const USDC_ERC20 = '0x3600000000000000000000000000000000000000'; // ERC-20 USDC (6 decimals)

let db;

// Initialize SQLite
function initDB() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(':memory:', (err) => {
      if (err) return reject(err);
      db.run(`
        CREATE TABLE IF NOT EXISTS arc_scans (
          id INTEGER PRIMARY KEY,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          scan_type TEXT,
          target_address TEXT,
          findings TEXT,
          risk_level TEXT
        )
      `, resolve);
    });
  });
}

// Get Arc Testnet provider
function getProvider() {
  return new ethers.JsonRpcProvider(ARC_TESTNET_RPC, ARC_CHAIN_ID, { staticNetwork: true });
}

// Scan for recent transactions and patterns
async function scanRecentActivity() {
  console.log('\n📊 SCANNING RECENT ACTIVITY ON ARC TESTNET...\n');
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    console.log(`📍 Current Block: ${blockNum}`);
    
    // Get last 10 blocks
    const blockRange = Math.max(0, blockNum - 20);
    const transactions = [];
    const suspiciousPatterns = [];
    
    console.log(`\n🔍 Analyzing blocks ${blockRange} to ${blockNum}...\n`);
    
    for (let i = blockNum - 10; i <= blockNum; i++) {
      try {
        const block = await provider.getBlock(i);
        if (!block) continue;
        
        console.log(`Block ${i}: ${block.transactions.length} transactions`);
        
        for (const txHash of block.transactions) {
          const tx = await provider.getTransaction(txHash);
          if (!tx) continue;
          
          transactions.push(tx);
          
          // Pattern detection
          if (tx.value > ethers.parseUnits('1', 18)) {
            suspiciousPatterns.push({
              type: 'LARGE_VALUE_TRANSFER',
              hash: tx.hash,
              from: tx.from,
              to: tx.to,
              value: ethers.formatUnits(tx.value, 18),
              block: i
            });
          }
          
          if (tx.data === '0x' && tx.value === 0n && tx.to === null) {
            suspiciousPatterns.push({
              type: 'POTENTIAL_HONEYPOT',
              hash: tx.hash,
              from: tx.from,
              block: i,
              reason: 'Contract deployment with no calldata'
            });
          }
        }
      } catch (e) {
        // Continue scanning
      }
    }
    
    return { blockNum, transactions, suspiciousPatterns };
  } catch (err) {
    console.error('❌ Activity scan error:', err.message);
    return { error: err.message };
  }
}

// Analyze USDC flows
async function analyzeUSDCFlows() {
  console.log('\n💰 ANALYZING USDC FLOWS ON ARC TESTNET...\n');
  const provider = getProvider();
  
  try {
    // Query ERC-20 USDC transfers
    const erc20Filter = {
      address: USDC_ERC20,
      topics: [
        ethers.id('Transfer(address,address,uint256)') // Transfer event signature
      ]
    };
    
    const blockNum = await provider.getBlockNumber();
    const fromBlock = Math.max(0, blockNum - 1000);
    
    console.log(`📊 Querying USDC transfers from block ${fromBlock} to ${blockNum}...\n`);
    
    const logs = await provider.getLogs({
      address: USDC_ERC20,
      fromBlock,
      toBlock: blockNum,
      topics: [ethers.id('Transfer(address,address,uint256)')]
    });
    
    console.log(`📈 Found ${logs.length} USDC transfer events\n`);
    
    const transfers = logs.map(log => {
      const iface = new ethers.Interface(['event Transfer(address indexed from, address indexed to, uint256 value)']);
      const parsed = iface.parseLog(log);
      return {
        from: parsed.args[0],
        to: parsed.args[1],
        amount: ethers.formatUnits(parsed.args[2], 6), // USDC is 6 decimals
        blockNumber: log.blockNumber,
        transactionHash: log.transactionHash
      };
    });
    
    // Detect suspicious patterns
    const addressStats = {};
    transfers.forEach(t => {
      addressStats[t.from] = (addressStats[t.from] || 0) + 1;
      addressStats[t.to] = (addressStats[t.to] || 0) + 1;
    });
    
    const activeAddresses = Object.entries(addressStats)
      .filter(([addr, count]) => count > 5)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    
    return { transfers, activeAddresses, totalTransfers: logs.length };
  } catch (err) {
    console.error('❌ USDC flow analysis error:', err.message);
    return { error: err.message };
  }
}

// Scan for contract deployments
async function scanContractDeployments() {
  console.log('\n🏗️  SCANNING CONTRACT DEPLOYMENTS ON ARC TESTNET...\n');
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    const fromBlock = Math.max(0, blockNum - 500);
    
    console.log(`🔎 Scanning blocks ${fromBlock} to ${blockNum} for contract creation...\n`);
    
    const deployments = [];
    let contractCount = 0;
    
    // Sample blocks for contract creation opcodes
    for (let i = blockNum - 100; i <= blockNum; i++) {
      try {
        const block = await provider.getBlock(i);
        if (!block || block.transactions.length === 0) continue;
        
        for (const txHash of block.transactions) {
          const tx = await provider.getTransaction(txHash);
          const receipt = await provider.getTransactionReceipt(txHash);
          
          if (tx && receipt && receipt.contractAddress) {
            contractCount++;
            deployments.push({
              blockNumber: i,
              transactionHash: tx.hash,
              deployer: tx.from,
              contractAddress: receipt.contractAddress,
              gasUsed: receipt.gasUsed.toString(),
              codeSize: (receipt.contractAddress ? await provider.getCode(receipt.contractAddress) : '0x').length
            });
          }
        }
      } catch (e) {
        // Continue scanning
      }
    }
    
    console.log(`✅ Found ${contractCount} contract deployments\n`);
    return { deployments, totalDeployments: contractCount };
  } catch (err) {
    console.error('❌ Contract deployment scan error:', err.message);
    return { error: err.message };
  }
}

// Detect honeypots and scams
async function detectHoneypots() {
  console.log('\n⚠️  DETECTING HONEYPOTS & SCAMS ON ARC TESTNET...\n');
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    const honeypots = [];
    
    // Pattern indicators:
    // 1. High gas usage for simple transfers
    // 2. Failed transactions with high gas consumption
    // 3. Contracts with suspicious selectors
    // 4. Multiple rapid deployments from same address
    
    console.log('🔍 Analyzing transaction patterns for honeypot indicators...\n');
    
    const fromBlock = Math.max(0, blockNum - 200);
    for (let i = blockNum - 50; i <= blockNum; i++) {
      try {
        const block = await provider.getBlock(i);
        if (!block) continue;
        
        for (const txHash of block.transactions) {
          const tx = await provider.getTransaction(txHash);
          const receipt = await provider.getTransactionReceipt(txHash);
          
          if (!tx || !receipt) continue;
          
          // Indicator 1: Failed transaction with high gas
          if (!receipt.status && receipt.gasUsed > ethers.parseUnits('200', 'gwei')) {
            honeypots.push({
              type: 'FAILED_TX_HIGH_GAS',
              txHash: tx.hash,
              from: tx.from,
              to: tx.to,
              gasUsed: receipt.gasUsed.toString(),
              status: receipt.status ? 'success' : 'failed',
              riskLevel: 'MEDIUM'
            });
          }
          
          // Indicator 2: Complex function call (long calldata)
          if (tx.data.length > 200 && !receipt.status) {
            honeypots.push({
              type: 'COMPLEX_FAILED_CALL',
              txHash: tx.hash,
              from: tx.from,
              calldataLength: tx.data.length,
              riskLevel: 'MEDIUM'
            });
          }
        }
      } catch (e) {
        // Continue
      }
    }
    
    return { honeypots, totalDetected: honeypots.length };
  } catch (err) {
    console.error('❌ Honeypot detection error:', err.message);
    return { error: err.message };
  }
}

// Risk assessment
function assessRisk(findings) {
  console.log('\n🚨 RISK ASSESSMENT SUMMARY\n');
  
  const riskFactors = [];
  
  if (findings.suspiciousPatterns && findings.suspiciousPatterns.length > 0) {
    riskFactors.push(`⚠️  ${findings.suspiciousPatterns.length} suspicious transaction patterns detected`);
  }
  
  if (findings.deployments && findings.deployments.totalDeployments > 50) {
    riskFactors.push(`🏗️  High contract deployment activity (${findings.deployments.totalDeployments} in last 500 blocks)`);
  }
  
  if (findings.honeypots && findings.honeypots.totalDetected > 5) {
    riskFactors.push(`⚠️  Multiple honeypot indicators (${findings.honeypots.totalDetected} found)`);
  }
  
  if (findings.usdcFlows && findings.usdcFlows.totalTransfers > 100) {
    riskFactors.push(`💰 High USDC transfer volume (${findings.usdcFlows.totalTransfers} transfers)`);
  }
  
  let overallRisk = 'LOW';
  if (riskFactors.length >= 3) overallRisk = 'CRITICAL';
  else if (riskFactors.length === 2) overallRisk = 'HIGH';
  else if (riskFactors.length === 1) overallRisk = 'MEDIUM';
  
  console.log(`📊 Overall Risk Level: ${overallRisk}\n`);
  
  if (riskFactors.length > 0) {
    console.log('Risk Factors:');
    riskFactors.forEach(factor => console.log(`  ${factor}`));
  } else {
    console.log('✅ No significant risk factors detected');
  }
  
  return { overallRisk, riskFactors };
}

// Generate report
function generateReport(findings) {
  console.log('\n' + '='.repeat(70));
  console.log('CYCUX FORENSIC ANALYSIS - ARC TESTNET SCAN REPORT');
  console.log('='.repeat(70) + '\n');
  
  console.log(`Scan Time: ${new Date().toISOString()}`);
  console.log(`Network: Arc Testnet (Chain ID: ${ARC_CHAIN_ID})\n`);
  
  if (findings.activity) {
    console.log(`📊 ACTIVITY OVERVIEW`);
    console.log(`  Current Block: ${findings.activity.blockNum}`);
    console.log(`  Transactions Analyzed: ${findings.activity.transactions.length}`);
    console.log(`  Suspicious Patterns: ${findings.activity.suspiciousPatterns.length}\n`);
  }
  
  if (findings.usdcFlows) {
    console.log(`💰 USDC FLOW ANALYSIS`);
    console.log(`  Total Transfers: ${findings.usdcFlows.totalTransfers}`);
    console.log(`  Active Addresses: ${findings.usdcFlows.activeAddresses.length}`);
    if (findings.usdcFlows.activeAddresses.length > 0) {
      console.log(`  Top Active Address: ${findings.usdcFlows.activeAddresses[0][0]} (${findings.usdcFlows.activeAddresses[0][1]} transfers)\n`);
    }
  }
  
  if (findings.deployments) {
    console.log(`🏗️  CONTRACT DEPLOYMENT ACTIVITY`);
    console.log(`  Total Deployments: ${findings.deployments.totalDeployments}\n`);
  }
  
  if (findings.honeypots) {
    console.log(`⚠️  HONEYPOT & SCAM DETECTION`);
    console.log(`  Suspicious Indicators: ${findings.honeypots.totalDetected}\n`);
  }
  
  console.log(`🚨 RISK ASSESSMENT`);
  console.log(`  Overall Risk: ${findings.risk.overallRisk}`);
  if (findings.risk.riskFactors.length > 0) {
    console.log(`  Detected Factors:`);
    findings.risk.riskFactors.forEach(factor => console.log(`    - ${factor}`));
  }
  
  console.log('\n' + '='.repeat(70) + '\n');
}

// Main execution
async function main() {
  try {
    console.log('🔬 CYCUX ARC TESTNET FORENSIC SCANNER\n');
    
    await initDB();
    
    // Run all scans in parallel
    const [activity, usdcFlows, deployments, honeypots] = await Promise.all([
      scanRecentActivity(),
      analyzeUSDCFlows(),
      scanContractDeployments(),
      detectHoneypots()
    ]);
    
    const findings = {
      activity,
      usdcFlows,
      deployments,
      honeypots,
      risk: assessRisk({ activity, usdcFlows, deployments, honeypots })
    };
    
    generateReport(findings);
    
  } catch (err) {
    console.error('❌ FATAL ERROR:', err);
    process.exit(1);
  }
}

main();
