/**
 * CycuX Arc Testnet Forensic Scanner (Optimized)
 * Fast analysis without excessive RPC calls
 */

const { ethers } = require('ethers');
require('dotenv').config();

const ARC_TESTNET_RPC = process.env.ARC_TESTNET_RPC_URL || 'https://rpc.testnet.arc.network';
const ARC_CHAIN_ID = 5042002;
const USDC_ERC20 = '0x3600000000000000000000000000000000000000'; // ERC-20 USDC (6 decimals)

function getProvider() {
  return new ethers.JsonRpcProvider(ARC_TESTNET_RPC, ARC_CHAIN_ID, { staticNetwork: true });
}

async function main() {
  try {
    console.log('\n🔬 CYCUX ARC TESTNET FORENSIC SCANNER (Fast Mode)\n');
    console.log('=' .repeat(70));
    
    const provider = getProvider();
    
    // Get current block
    const blockNum = await provider.getBlockNumber();
    console.log(`\n📍 Current Block: ${blockNum}`);
    console.log(`🔗 Network: Arc Testnet (Chain ID: ${ARC_CHAIN_ID})`);
    console.log(`⏰ Timestamp: ${new Date().toISOString()}\n`);
    
    // 1. Analyze recent blocks for patterns
    console.log('📊 SCANNING RECENT ACTIVITY...\n');
    const fromBlock = Math.max(0, blockNum - 20);
    let transactionCount = 0;
    let largeTransactions = [];
    let failedTransactions = [];
    
    for (let i = blockNum - 20; i <= blockNum; i++) {
      const block = await provider.getBlock(i);
      if (block && block.transactions.length > 0) {
        transactionCount += block.transactions.length;
        
        // Fetch first few transactions only
        const txsToAnalyze = block.transactions.slice(0, 5);
        
        for (const txHash of txsToAnalyze) {
          try {
            const tx = await provider.getTransaction(txHash);
            const receipt = await provider.getTransactionReceipt(txHash);
            
            if (tx && receipt) {
              if (tx.value > ethers.parseUnits('1', 18)) {
                largeTransactions.push({
                  block: i,
                  hash: tx.hash.substring(0, 10) + '...',
                  value: ethers.formatUnits(tx.value, 18),
                  from: tx.from.substring(0, 10) + '...',
                  to: tx.to ? tx.to.substring(0, 10) + '...' : 'contract'
                });
              }
              
              if (!receipt.status) {
                failedTransactions.push({
                  block: i,
                  hash: tx.hash.substring(0, 10) + '...',
                  reason: 'revert'
                });
              }
            }
          } catch (e) {
            // Continue
          }
        }
      }
    }
    
    console.log(`✅ Transactions in last 20 blocks: ${transactionCount}`);
    console.log(`⚠️  Large transfers detected: ${largeTransactions.length}`);
    console.log(`❌ Failed transactions: ${failedTransactions.length}\n`);
    
    if (largeTransactions.length > 0) {
      console.log('🔴 Large Transfers (>1 native token):');
      largeTransactions.slice(0, 5).forEach(tx => {
        console.log(`   Block ${tx.block}: ${tx.value} from ${tx.from} to ${tx.to}`);
      });
      console.log();
    }
    
    // 2. Analyze USDC transfers
    console.log('💰 ANALYZING USDC FLOWS...\n');
    const usdcFromBlock = Math.max(0, blockNum - 500);
    
    const logs = await provider.getLogs({
      address: USDC_ERC20,
      fromBlock: usdcFromBlock,
      toBlock: blockNum,
      topics: [ethers.id('Transfer(address,address,uint256)')]
    });
    
    console.log(`📈 USDC Transfer Events (last 500 blocks): ${logs.length}`);
    
    // Parse and analyze transfers
    const iface = new ethers.Interface(['event Transfer(address indexed from, address indexed to, uint256 value)']);
    const addressActivity = {};
    let highValueTransfers = 0;
    
    for (const log of logs.slice(0, 100)) { // Sample first 100
      try {
        const parsed = iface.parseLog(log);
        const amount = ethers.formatUnits(parsed.args[2], 6);
        
        const from = parsed.args[0];
        const to = parsed.args[1];
        
        addressActivity[from] = (addressActivity[from] || 0) + 1;
        addressActivity[to] = (addressActivity[to] || 0) + 1;
        
        if (parseFloat(amount) > 1000) {
          highValueTransfers++;
        }
      } catch (e) {
        // Continue
      }
    }
    
    const topAddresses = Object.entries(addressActivity)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    
    console.log(`💎 High-value transfers (>1000 USDC): ${highValueTransfers}`);
    console.log(`👥 Top active USDC addresses (sample):`);
    topAddresses.forEach(([ addr, count ]) => {
      console.log(`   ${addr.substring(0, 10)}... → ${count} transfers`);
    });
    console.log();
    
    // 3. Scan for contract deployments
    console.log('🏗️  CONTRACT DEPLOYMENT ACTIVITY...\n');
    let deploymentCount = 0;
    
    for (let i = blockNum - 100; i <= blockNum; i += 5) { // Sample blocks
      const block = await provider.getBlock(i);
      if (!block) continue;
      
      for (const txHash of block.transactions.slice(0, 10)) {
        try {
          const receipt = await provider.getTransactionReceipt(txHash);
          if (receipt && receipt.contractAddress) {
            deploymentCount++;
          }
        } catch (e) {
          // Continue
        }
      }
    }
    
    console.log(`📦 Contract deployments detected (sampled): ~${deploymentCount}`);
    console.log();
    
    // 4. Risk Assessment
    console.log('🚨 RISK ASSESSMENT SUMMARY\n');
    
    const riskFactors = [];
    
    if (largeTransactions.length > 10) {
      riskFactors.push('⚠️  Multiple large transfers detected');
    }
    
    if (failedTransactions.length > 5) {
      riskFactors.push('⚠️  High volume of failed transactions');
    }
    
    if (highValueTransfers > 10) {
      riskFactors.push('💰 High-value USDC transfers detected');
    }
    
    if (deploymentCount > 20) {
      riskFactors.push('🏗️  Unusual contract deployment activity');
    }
    
    let riskLevel = 'LOW';
    if (riskFactors.length >= 3) riskLevel = 'CRITICAL';
    else if (riskFactors.length === 2) riskLevel = 'HIGH';
    else if (riskFactors.length === 1) riskLevel = 'MEDIUM';
    
    console.log(`Risk Level: ${riskLevel}\n`);
    
    if (riskFactors.length > 0) {
      console.log('Detected Factors:');
      riskFactors.forEach(factor => console.log(`  ${factor}`));
    } else {
      console.log('✅ No significant anomalies detected on Arc Testnet');
    }
    
    console.log('\n' + '='.repeat(70));
    console.log('✅ FORENSIC SCAN COMPLETE');
    console.log('='.repeat(70) + '\n');
    
  } catch (err) {
    console.error('❌ FATAL ERROR:', err.message);
    process.exit(1);
  }
}

main();
