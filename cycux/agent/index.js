const fs = require('fs');
const path = require('path');
const axios = require('axios');
require('dotenv').config();

const webSearch = require('./tools/web_search');
const fileParser = require('./tools/file_parser');
const walletAgent = require('./agents/walletAgent');
const reportAgent = require('./agents/reportAgent');
const osintAgent = require('./agents/osintAgent');
const bridgeAgent = require('./agents/bridgeAgent');
const socialAgent = require('./agents/socialAgent');

const OPENAI_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

if (!OPENAI_KEY) {
  console.error('Missing OPENAI_API_KEY in environment. See .env.example');
  process.exit(1);
}

async function callOpenAI(messages) {
  const resp = await axios.post('https://api.openai.com/v1/chat/completions', {
    model: MODEL,
    messages,
    temperature: 0.2,
    max_tokens: 1500
  }, {
    headers: {
      Authorization: `Bearer ${OPENAI_KEY}`,
      'Content-Type': 'application/json'
    }
  });
  return resp.data;
}

function loadPromptTemplate() {
  const p = path.join(__dirname, '..', 'prompts', 'forensic_prompt.txt');
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p, 'utf8');
}

async function main() {
  const userQuery = process.argv.slice(2).join(' ') || 'Summarize recent Windows forensic techniques.';
  const template = loadPromptTemplate() || '';

  // Example tool usage — these are placeholders you can extend.
  const webResults = await webSearch.search(userQuery);
  const localFileSnippet = fileParser.parseFile(process.argv[2] || __filename);
  const walletAnalysis = await walletAgent.analyze(userQuery);
  const osintOutput = await osintAgent.runOSINT(userQuery);
  const bridgeOutput = await bridgeAgent.scanForBridges(userQuery);
  const socialOutput = await socialAgent.monitor('github', userQuery);

  const systemMessage = {
    role: 'system',
    content: 'You are a senior digital forensics researcher assisting with investigative workflows, hypotheses, and evidence interpretation.'
  };

  const assistantContext = `Tool outputs:\n- Web: ${JSON.stringify(webResults.slice(0,2))}\n- LocalSnippet: ${localFileSnippet.slice(0,200)}\n- WalletAnalysis: ${JSON.stringify(walletAnalysis)}\n- OSINT: ${JSON.stringify(osintOutput)}\n- Bridge: ${JSON.stringify(bridgeOutput)}\n- Social: ${JSON.stringify(socialOutput)}`;

  const messages = [
    systemMessage,
    { role: 'system', content: template },
    { role: 'user', content: `${userQuery}\n\nContext:\n${assistantContext}` }
  ];

  try {
    const out = await callOpenAI(messages);
    const choice = out.choices && out.choices[0];
    if (choice && choice.message) {
      const aiText = choice.message.content;
      const report = reportAgent.formatReport({
        walletSummary: walletAnalysis.walletSummary || walletAnalysis,
        openAI: aiText,
        webResults,
        osintOutput,
        bridgeOutput,
        socialOutput
      });
      console.log('=== Agent Response ===');
      console.log(report);
    } else {
      console.error('No valid response from OpenAI', out);
    }
  } catch (err) {
    console.error('OpenAI call failed:', err.message || err.toString());
  }
}

main();
