require('dotenv').config();
const required = [
  'OPENAI_API_KEY', 'OPENAI_MODEL', 'AGENT_NAME', 'AGENT_PERSONALITY',
  'ALCHEMY_API_KEY', 'QUICKNODE_URL', 'ETHERSCAN_API_KEY', 'BASESCAN_API_KEY',
  'ARKHAM_API_KEY', 'INTELX_API_KEY', 'SNUSBASE_API_KEY', 'GITHUB_TOKEN',
  'CIRCLE_MAINNET_WALLET', 'CIRCLE_ARC_TESTNET_WALLET', 'ARC_TESTNET_RPC_URL',
  'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'
];

console.log('Verifying required environment variables (presence only)...');
let missing = [];
for (const k of required) {
  const ok = !!process.env[k];
  console.log(`${k}: ${ok ? 'OK' : 'MISSING'}`);
  if (!ok) missing.push(k);
}

if (missing.length) {
  console.log('\nPlease add the missing keys to your .env (do NOT commit .env):');
  missing.forEach(k => console.log(`- ${k}`));
  process.exit(2);
}

console.log('\nAll required env vars are present.');
process.exit(0);
