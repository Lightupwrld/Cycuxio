require('dotenv').config();
const etherscan = require('../cycux/agent/tools/etherscan');
const basescanPath = '../cycux/agent/tools/basescan';
const arkham = require('../cycux/agent/tools/arkham');
const intelx = require('../cycux/agent/tools/intelx');
const snusbase = require('../cycux/agent/tools/snusbase');

const addr = process.env.CIRCLE_ARC_TESTNET_WALLET || '0x77d2d6eea7a88ce4a7d64e7eeb7f5724606820ef';

async function check() {
  console.log('Connector checks for address', addr);

  // Etherscan
  try {
    const e = await etherscan.getTxList(addr).catch(e => e);
    if (e && e.error) console.log('Etherscan: SKIP/NO_KEY or ERROR:', e.error);
    else console.log('Etherscan: OK (response present)');
  } catch (e) { console.log('Etherscan: FAIL', e.toString()); }

  // Arkham
  try {
    const a = await arkham.searchAddress(addr).catch(e => e);
    if (a && a.error) console.log('Arkham: SKIP/NO_KEY or ERROR:', a.error);
    else console.log('Arkham: OK (response present)');
  } catch (e) { console.log('Arkham: FAIL', e.toString()); }

  // IntelX
  try {
    const i = await intelx.lookup(addr).catch(e => e);
    if (i && i.error) console.log('IntelX: SKIP/NO_KEY or ERROR:', i.error);
    else console.log('IntelX: OK (response present)');
  } catch (e) { console.log('IntelX: FAIL', e.toString()); }

  // Snusbase
  try {
    const s = await snusbase.search(addr).catch(e => e);
    if (s && s.error) console.log('Snusbase: SKIP/NO_KEY or ERROR:', s.error);
    else console.log('Snusbase: OK (response present)');
  } catch (e) { console.log('Snusbase: FAIL', e.toString()); }

  console.log('Connector checks complete.');
}

check().catch(e => { console.error('verify_connectors failed', e); process.exit(1); });
