'use strict';
const { execFile } = require('child_process');
require('dotenv').config();

const CHAIN_MAP = {
  'ethereum':    'ETH',
  'base':        'BASE',
  'arc-testnet': 'ARC-TESTNET'
};

function runCircleCli(args, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    execFile('circle', args, { timeout: timeoutMs }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      try { resolve(JSON.parse(stdout)); }
      catch (e) { resolve({ raw: stdout }); }
    });
  });
}

function isKnownWallet(address) {
  const known = [
    process.env.CIRCLE_MAINNET_WALLET,
    process.env.CIRCLE_ARC_TESTNET_WALLET
  ].filter(Boolean).map(a => a.toLowerCase());
  return known.includes((address || '').toLowerCase());
}

async function getBalance(address, chainKey) {
  if (!isKnownWallet(address)) {
    return { skipped: true, reason: 'Address is not a known Circle agent wallet' };
  }
  const chainFlag = CHAIN_MAP[chainKey] || 'ETH';
  try {
    const result = await runCircleCli([
      'wallet', 'balance',
      '--address', address,
      '--chain', chainFlag,
      '--output', 'json'
    ]);
    const balances = result && result.data && result.data.balances;
    return { ok: true, chainFlag, balances: balances || result };
  } catch (e) {
    const msg = e.message || String(e);
    if (msg.includes('terms') || msg.includes('login') || msg.includes('auth')) {
      return { error: 'Circle CLI not logged in. Run: circle login' };
    }
    return { error: msg };
  }
}

module.exports = { getBalance, isKnownWallet };
