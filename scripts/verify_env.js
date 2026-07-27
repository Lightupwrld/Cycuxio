'use strict';
require('dotenv').config();

const REQUIRED = [
  'OPENAI_API_KEY',
  'AGENT_NAME',
  'AGENT_PERSONALITY',
  'ARC_TESTNET_RPC_URL',
  'ARC_TESTNET_CHAIN_ID',
  'CIRCLE_MAINNET_WALLET',
  'CIRCLE_ARC_TESTNET_WALLET',
];

const OPTIONAL = [
  'ALCHEMY_API_KEY',
  'QUICKNODE_URL',
  'ETHERSCAN_API_KEY',
  'BASESCAN_API_KEY',
  'ARKHAM_API_KEY',
  'INTELX_API_KEY',
  'SNUSBASE_API_KEY',
  'GITHUB_TOKEN',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
  'DISCORD_WEBHOOK',
  'OPENAI_MODEL',
  'CYCUX_STREAM_ADDRESS',
  'SERVER_PAYOUT_ADDRESS',
];

let allOk = true;

console.log('\n=== CYCUX Environment Check ===\n');

console.log('Required variables:');
for (const key of REQUIRED) {
  const present = !!process.env[key];
  if (!present) allOk = false;
  const icon = present ? '✓' : '✗ MISSING';
  console.log(`  ${icon.padEnd(10)} ${key}`);
}

console.log('\nOptional variables:');
for (const key of OPTIONAL) {
  const present = !!process.env[key];
  const icon = present ? '✓' : '–';
  console.log(`  ${icon.padEnd(10)} ${key}`);
}

console.log('');
if (allOk) {
  console.log('✅ All required variables are set.\n');
  process.exit(0);
} else {
  console.log('❌ Some required variables are missing. Edit .env and add them.\n');
  process.exit(1);
}
