const assert = require('assert');
const reportAgent = require('../cycux/agent/agents/reportAgent');
const fileParser = require('../cycux/agent/tools/file_parser');
const webSearch = require('../cycux/agent/tools/web_search');
const bridgeAgent = require('../cycux/agent/agents/bridgeAgent');
const osintAgent = require('../cycux/agent/agents/osintAgent');
const socialAgent = require('../cycux/agent/agents/socialAgent');

function testReportAgent() {
  const out = reportAgent.formatReport({ walletSummary: { address: '0x0', txCount: 0 }, openAI: 'findings' });
  assert(out.includes('Wallet Summary'));
  assert(out.includes('AI Findings'));
}

function testFileParser() {
  const snippet = fileParser.parseFile(__filename);
  assert(snippet && snippet.length > 0);
}

async function testWebSearchFallback() {
  const out = await webSearch.search('blockchain investigation');
  assert(Array.isArray(out));
  assert(out.length > 0);
  assert(out[0].title);
}

async function testBridgeAgentFallback() {
  const out = await bridgeAgent.scanForBridges('0x0000000000000000000000000000000000000000');
  assert(out.address === '0x0000000000000000000000000000000000000000');
  assert(out.hasOwnProperty('etherscan'));
  assert(out.hasOwnProperty('arkham'));
}

async function testOSINTAgentFallback() {
  const out = await osintAgent.runOSINT('investigate suspicious wallet');
  assert(out.intelx && out.snusbase && out.github);
}

async function testSocialAgentFallback() {
  const out = await socialAgent.monitor('github', 'crypto threat intelligence');
  assert(out.platform === 'github');
  assert(out.hasOwnProperty('github'));
}

async function main() {
  testReportAgent();
  testFileParser();
  await testWebSearchFallback();
  await testBridgeAgentFallback();
  await testOSINTAgentFallback();
  await testSocialAgentFallback();
  console.log('All tests passed');
}

main().catch(e => {
  console.error('Tests failed', e);
  process.exit(1);
});
