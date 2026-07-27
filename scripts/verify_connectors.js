'use strict';
require('dotenv').config();

const etherscan  = require('../cycux/agent/tools/etherscan');
const basescan   = require('../cycux/agent/tools/basescan');
const arkham     = require('../cycux/agent/tools/arkham');
const intelx     = require('../cycux/agent/tools/intelx');
const snusbase   = require('../cycux/agent/tools/snusbase');
const walletTracker = require('../cycux/blockchain/walletTracker');

const TEST_ADDR  = process.env.CIRCLE_ARC_TESTNET_WALLET || '0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef';
const ETH_ADDR   = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'; // vitalik.eth

async function check(name, keyEnv, fn) {
  const key = keyEnv ? process.env[keyEnv] : 'N/A';
  if (keyEnv && !key) {
    console.log(`  SKIP (no ${keyEnv})  ${name}`);
    return;
  }
  try {
    const result = await fn();
    const hasError = result && result.error;
    const icon = hasError ? '⚠ FAIL' : '✓ OK  ';
    console.log(`  ${icon}               ${name}${hasError ? ': ' + result.error : ''}`);
  } catch (e) {
    console.log(`  ✗ ERROR             ${name}: ${e.message || e}`);
  }
}

async function main() {
  console.log('\n=== CYCUX Connector Verification ===\n');
  console.log(`Test address (Arc): ${TEST_ADDR}`);
  console.log(`Test address (ETH): ${ETH_ADDR}\n`);

  await check('Wallet tracker (arc-testnet)', null,
    () => walletTracker.getSummary(TEST_ADDR, { chain: 'arc-testnet' }));

  await check('Etherscan getTxList', 'ETHERSCAN_API_KEY',
    () => etherscan.getTxList(ETH_ADDR));

  await check('Basescan getTxList', null,
    () => basescan.getTxList(ETH_ADDR));

  await check('Arkham searchAddress', 'ARKHAM_API_KEY',
    () => arkham.searchAddress(ETH_ADDR));

  await check('IntelX search', 'INTELX_API_KEY',
    () => intelx.search ? intelx.search(TEST_ADDR) : Promise.resolve({ skipped: true }));

  await check('Snusbase search', 'SNUSBASE_API_KEY',
    () => snusbase.search ? snusbase.search(TEST_ADDR) : Promise.resolve({ skipped: true }));

  console.log('\n✅ Connector verification complete.\n');
}

main().catch(e => {
  console.error('Fatal:', e.message || e);
  process.exit(1);
});
