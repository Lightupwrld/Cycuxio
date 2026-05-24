const dotenv = require('dotenv');
dotenv.config();

const OpenAI = require('openai');
let TelegramBot;
try { TelegramBot = require('node-telegram-bot-api'); } catch (e) { /* not installed */ }

const walletAgent = require('./cycux/agent/agents/walletAgent');
const bridgeAgent = require('./cycux/agent/agents/bridgeAgent');
const osintAgent = require('./cycux/agent/agents/osintAgent');
const reportAgent = require('./cycux/agent/agents/reportAgent');
const db = require('./cycux/db');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

function safeStringify(x) {
  try { return JSON.stringify(x, null, 2); } catch (e) { return String(x); }
}

console.log(`${process.env.AGENT_NAME || 'CYCUX'} online...`);

async function respondWithAI(prompt) {
  try {
    const resp = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: process.env.AGENT_PERSONALITY || 'Elite blockchain forensic investigator' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.2
    });
    return resp.choices && resp.choices[0] && resp.choices[0].message ? resp.choices[0].message.content : null;
  } catch (e) {
    return `AI error: ${e && e.message ? e.message : e}`;
  }
}

function shortify(obj) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return safeStringify(obj).slice(0, 1500);
}

async function handleCommand(text) {
  const parts = (text || '').trim().split(/\s+/);
  const cmd = parts[0] ? parts[0].toLowerCase() : '';
  if (cmd === '/trace' && parts[1]) {
    const addr = parts[1];
    const res = await walletAgent.analyze(addr);
    return shortify(res);
  }
  if (cmd === '/risk' && parts[1]) {
    const addr = parts[1];
    const wallet = await walletAgent.analyze(addr);
    const osint = await osintAgent.runOSINT(addr);
    const prompt = `Produce a risk summary for ${addr} given wallet=${safeStringify(wallet)} and osint=${safeStringify(osint)}`;
    const ai = await respondWithAI(prompt);
    return `${shortify(wallet)}\n\nOSINT: ${shortify(osint)}\n\nAI: ${ai}`;
  }
  if (cmd === '/bridge' && parts[1]) {
    const tx = parts[1];
    const res = await bridgeAgent.scanForBridges(tx);
    return shortify(res);
  }
  if (cmd === '/report' && parts[1]) {
    const addr = parts[1];
    const wallet = await walletAgent.analyze(addr);
    const osint = await osintAgent.runOSINT(addr);
    const aiPrompt = `Generate a concise forensic report for ${addr} using wallet=${safeStringify(wallet)} and osint=${safeStringify(osint)}`;
    const ai = await respondWithAI(aiPrompt);
    const report = reportAgent.formatReport({ walletSummary: wallet.walletSummary || wallet, osintOutput: osint, openAI: ai });
    // persist
    try {
      db.db.run('INSERT INTO investigations(address, notes) VALUES(?,?)', [addr, ai]);
    } catch (e) { /* ignore */ }
    return report;
  }

  // default: ask AI directly
  const ai = await respondWithAI(text || 'Please summarize current blockchain threats.');
  return ai;
}

if (process.env.TELEGRAM_BOT_TOKEN && TelegramBot) {
  const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });
  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text || '';
    try {
      const reply = await handleCommand(text);
      await bot.sendMessage(chatId, reply);
    } catch (e) {
      await bot.sendMessage(chatId, `Error: ${e && e.message ? e.message : e}`);
    }
  });
} else {
  console.log('Telegram bot not started (missing token or dependency). You can still call handleCommand from code.');
}

module.exports = { handleCommand, respondWithAI };
