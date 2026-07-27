'use strict';
require('dotenv').config();
const walletTracker = require('../cycux/blockchain/walletTracker');

const addr = process.env.CIRCLE_ARC_TESTNET_WALLET || '0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef';

console.log(`\n[verify_wallet] Testing wallet: ${addr} on arc-testnet\n`);

walletTracker.getSummary(addr, { chain: 'arc-testnet' }).then(r => {
  console.log(JSON.stringify(r, null, 2));
  if (!r.address) {
    console.error('FAIL: result has no address field');
    process.exit(1);
  }
  if (r.errors && r.errors.length > 0) {
    console.warn('\nWarnings:', r.errors.join('; '));
  }
  console.log('\n✅ Wallet tracker OK\n');
  process.exit(0);
}).catch(e => {
  console.error('FAIL:', e.message);
  process.exit(1);
});
