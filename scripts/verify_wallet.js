require('dotenv').config();
const tracker = require('../cycux/blockchain/walletTracker');

const addr = process.env.CIRCLE_ARC_TESTNET_WALLET || process.env.CIRCLE_MAINNET_WALLET || '0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef';
const chain = 'arc-testnet';

(async function(){
  console.log('Verifying wallet tracker for', addr, 'on', chain);
  try {
    const r = await tracker.getSummary(addr, { chain });
    console.log(JSON.stringify(r, null, 2));
    if (!r || !r.address) process.exit(2);
  } catch (e) {
    console.error('verify_wallet failed:', e && e.message ? e.message : e);
    process.exit(3);
  }
})();
