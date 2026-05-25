/**
 * CycuX Gas Fee Tracker for Arc Testnet
 * Monitor and analyze gas fees in real-time
 */

const { ethers } = require('ethers');
require('dotenv').config();

const ARC_TESTNET_RPC = process.env.ARC_TESTNET_RPC_URL || 'https://rpc.testnet.arc.network';
const ARC_CHAIN_ID = 5042002;

function getProvider() {
  return new ethers.JsonRpcProvider(ARC_TESTNET_RPC, ARC_CHAIN_ID, { staticNetwork: true });
}

// === GET CURRENT GAS PRICE ===
async function getCurrentGasPrice() {
  const provider = getProvider();
  try {
    const feeData = await provider.getFeeData();
    
    return {
      gasPrice: ethers.formatUnits(feeData.gasPrice, 'gwei'),
      maxFeePerGas: feeData.maxFeePerGas ? ethers.formatUnits(feeData.maxFeePerGas, 'gwei') : null,
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas ? ethers.formatUnits(feeData.maxPriorityFeePerGas, 'gwei') : null,
    };
  } catch (err) {
    return { error: err.message };
  }
}

// === ESTIMATE TRANSACTION COSTS ===
async function estimateTransactionCosts(toAddress, value = '0.01') {
  const provider = getProvider();
  
  try {
    const feeData = await provider.getFeeData();
    const gasPrice = BigInt(feeData.gasPrice);
    
    // Standard transfer = 21000 gas
    const gasLimit = BigInt(21000);
    
    // Contract interaction estimate = 50000 gas
    const contractGasLimit = BigInt(50000);
    
    // Token transfer = 65000 gas
    const tokenGasLimit = BigInt(65000);
    
    // Transfer cost
    const transferCost = gasLimit * gasPrice;
    const transferCostFormatted = ethers.formatUnits(transferCost, 18);
    
    // Contract interaction cost
    const contractCost = contractGasLimit * gasPrice;
    const contractCostFormatted = ethers.formatUnits(contractCost, 18);
    
    // Token transfer cost
    const tokenCost = tokenGasLimit * gasPrice;
    const tokenCostFormatted = ethers.formatUnits(tokenCost, 18);
    
    return {
      currentGasPrice: ethers.formatUnits(gasPrice, 'gwei'),
      estimates: {
        simpleTransfer: {
          gas: '21000',
          costInArc: transferCostFormatted,
          costInUSD: (parseFloat(transferCostFormatted) * 0.5).toFixed(6) // rough estimate
        },
        contractInteraction: {
          gas: '50000',
          costInArc: contractCostFormatted,
          costInUSD: (parseFloat(contractCostFormatted) * 0.5).toFixed(6)
        },
        tokenTransfer: {
          gas: '65000',
          costInArc: tokenCostFormatted,
          costInUSD: (parseFloat(tokenCostFormatted) * 0.5).toFixed(6)
        }
      }
    };
  } catch (err) {
    return { error: err.message };
  }
}

// === ANALYZE WALLET TRANSACTION GAS USAGE ===
async function analyzeWalletGasUsage(address) {
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    const gasUsages = [];
    let totalGasUsed = 0n;
    let txCount = 0;
    let failedTxCount = 0;
    
    // Sample recent blocks
    for (let i = blockNum - 100; i <= blockNum; i += 5) {
      const block = await provider.getBlock(i);
      if (!block) continue;
      
      for (const txHash of block.transactions.slice(0, 10)) {
        try {
          const tx = await provider.getTransaction(txHash);
          const receipt = await provider.getTransactionReceipt(txHash);
          
          if (tx && (tx.from.toLowerCase() === address.toLowerCase() || 
                     (tx.to && tx.to.toLowerCase() === address.toLowerCase()))) {
            if (receipt) {
              const gasUsed = receipt.gasUsed;
              const gasPrice = tx.gasPrice;
              const txCost = gasUsed * gasPrice;
              
              gasUsages.push({
                hash: tx.hash.substring(0, 10),
                gasUsed: gasUsed.toString(),
                gasPrice: ethers.formatUnits(gasPrice, 'gwei'),
                txCost: ethers.formatUnits(txCost, 18),
                status: receipt.status ? 'success' : 'failed',
                type: tx.to === null ? 'contract_creation' : 'transfer'
              });
              
              totalGasUsed += gasUsed;
              txCount++;
              
              if (!receipt.status) failedTxCount++;
            }
          }
        } catch (e) {
          // Continue
        }
      }
    }
    
    const avgGasUsed = txCount > 0 ? (totalGasUsed / BigInt(txCount)).toString() : '0';
    
    return {
      totalTransactionsAnalyzed: txCount,
      totalGasUsed: totalGasUsed.toString(),
      averageGasUsed: avgGasUsed,
      failedTransactions: failedTxCount,
      recentTransactions: gasUsages.slice(0, 5)
    };
  } catch (err) {
    return { error: err.message };
  }
}

// === GAS FEE HISTORY ===
async function getGasFeeHistory() {
  const provider = getProvider();
  
  try {
    const blockNum = await provider.getBlockNumber();
    const history = await provider.getFeeHistory(10, blockNum);
    
    const baseFees = history.baseFeePerGas.map(f => ethers.formatUnits(f, 'gwei'));
    const totalBaseFee = history.baseFeePerGas.reduce((a, b) => a + b, BigInt(0));
    const avgGasPrice = totalBaseFee / BigInt(history.baseFeePerGas.length);
    
    // Find min and max
    let minBaseFee = history.baseFeePerGas[0];
    let maxBaseFee = history.baseFeePerGas[0];
    
    for (const fee of history.baseFeePerGas) {
      if (fee < minBaseFee) minBaseFee = fee;
      if (fee > maxBaseFee) maxBaseFee = fee;
    }
    
    return {
      blocksAnalyzed: 10,
      baseFeesPerBlock: baseFees,
      averageBaseFee: ethers.formatUnits(avgGasPrice, 'gwei'),
      minBaseFee: ethers.formatUnits(minBaseFee, 'gwei'),
      maxBaseFee: ethers.formatUnits(maxBaseFee, 'gwei')
    };
  } catch (err) {
    return { error: err.message };
  }
}

// === MAIN GAS TRACKER ===
async function trackGasFees(address) {
  console.log('\n' + '='.repeat(80));
  console.log('⛽ CYCUX ARC TESTNET GAS FEE TRACKER');
  console.log('='.repeat(80) + '\n');
  
  try {
    console.log(`🎯 Target Address: ${address}\n`);
    
    // 1. Current Gas Prices
    console.log('1️⃣  CURRENT GAS PRICES');
    console.log('─'.repeat(80));
    
    const currentGas = await getCurrentGasPrice();
    if (currentGas.error) {
      console.log(`⚠️  Error: ${currentGas.error}`);
    } else {
      console.log(`Gas Price:            ${currentGas.gasPrice} Gwei`);
      if (currentGas.maxFeePerGas) {
        console.log(`Max Fee Per Gas:      ${currentGas.maxFeePerGas} Gwei`);
      }
      if (currentGas.maxPriorityFeePerGas) {
        console.log(`Max Priority Fee:     ${currentGas.maxPriorityFeePerGas} Gwei`);
      }
    }
    console.log();
    
    // 2. Transaction Cost Estimates
    console.log('2️⃣  TRANSACTION COST ESTIMATES');
    console.log('─'.repeat(80));
    
    const estimates = await estimateTransactionCosts(address);
    if (estimates.error) {
      console.log(`⚠️  Error: ${estimates.error}`);
    } else {
      console.log(`Current Gas Price:    ${estimates.currentGasPrice} Gwei\n`);
      
      console.log('Simple Transfer (21k gas):');
      console.log(`  Gas:                ${estimates.estimates.simpleTransfer.gas}`);
      console.log(`  Cost:               ${estimates.estimates.simpleTransfer.costInArc} Arc (~$${estimates.estimates.simpleTransfer.costInUSD})`);
      console.log();
      
      console.log('Token Transfer (65k gas):');
      console.log(`  Gas:                ${estimates.estimates.tokenTransfer.gas}`);
      console.log(`  Cost:               ${estimates.estimates.tokenTransfer.costInArc} Arc (~$${estimates.estimates.tokenTransfer.costInUSD})`);
      console.log();
      
      console.log('Contract Interaction (50k gas):');
      console.log(`  Gas:                ${estimates.estimates.contractInteraction.gas}`);
      console.log(`  Cost:               ${estimates.estimates.contractInteraction.costInArc} Arc (~$${estimates.estimates.contractInteraction.costInUSD})`);
    }
    console.log();
    
    // 3. Wallet Gas History
    console.log('3️⃣  WALLET GAS USAGE HISTORY');
    console.log('─'.repeat(80));
    
    const gasUsage = await analyzeWalletGasUsage(address);
    if (gasUsage.error) {
      console.log(`⚠️  Error: ${gasUsage.error}`);
    } else {
      console.log(`Transactions Analyzed: ${gasUsage.totalTransactionsAnalyzed}`);
      console.log(`Total Gas Used:        ${gasUsage.totalGasUsed}`);
      console.log(`Average Gas/Tx:        ${Math.floor(parseInt(gasUsage.averageGasUsed)).toLocaleString()}`);
      console.log(`Failed Transactions:   ${gasUsage.failedTxCount}`);
      
      if (gasUsage.recentTransactions.length > 0) {
        console.log('\nRecent Transactions:');
        gasUsage.recentTransactions.forEach((tx, i) => {
          console.log(`  ${i + 1}. Gas Used: ${parseInt(tx.gasUsed).toLocaleString()} | Price: ${tx.gasPrice} Gwei | Cost: ${tx.txCost} Arc [${tx.status}]`);
        });
      }
    }
    console.log();
    
    // 4. Gas Fee History
    console.log('4️⃣  BASE FEE HISTORY (Last 10 Blocks)');
    console.log('─'.repeat(80));
    
    const feeHistory = await getGasFeeHistory();
    if (feeHistory.error) {
      console.log(`⚠️  Error: ${feeHistory.error}`);
    } else {
      console.log(`Average Base Fee:     ${feeHistory.averageBaseFee} Gwei`);
      console.log(`Min Base Fee:         ${feeHistory.minBaseFee} Gwei`);
      console.log(`Max Base Fee:         ${feeHistory.maxBaseFee} Gwei`);
      console.log(`Trend:                ${parseFloat(feeHistory.maxBaseFee) > parseFloat(feeHistory.minBaseFee) ? '📈 Rising' : '📉 Falling'}`);
    }
    console.log();
    
    // 5. Gas Optimization Tips
    console.log('5️⃣  GAS OPTIMIZATION TIPS');
    console.log('─'.repeat(80));
    console.log('✅ Use testnet for low-cost experimentation');
    console.log('✅ Batch multiple transactions when possible');
    console.log('✅ Use simple transfers (21k gas) for cost savings');
    console.log('✅ Monitor base fee trends for optimal timing');
    console.log('✅ Token transfers (65k gas) are cheaper than complex contracts');
    console.log();
    
    console.log('='.repeat(80));
    console.log('✅ GAS FEE TRACKING COMPLETE');
    console.log('='.repeat(80) + '\n');
    
  } catch (err) {
    console.error('❌ TRACKING FAILED:', err.message);
    process.exit(1);
  }
}

// === EXECUTION ===
const targetAddress = process.argv[2] || '0xAB18e0CCEE444D96d3F55DE56a08fDadf44f9408';
trackGasFees(targetAddress);
