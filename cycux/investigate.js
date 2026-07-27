'use strict';
/**
 * investigate.js — Central forensic investigation pipeline.
 *
 * investigate(userQuery, options?) → { report: string, raw: object }
 */
const fs   = require('fs');
const path = require('path');
const axios = require('axios');
require('dotenv').config();

const webSearch    = require('./agent/tools/web_search');
const walletAgent  = require('./agent/agents/walletAgent');
const osintAgent   = require('./agent/agents/osintAgent');
const bridgeAgent  = require('./agent/agents/bridgeAgent');
const socialAgent  = require('./agent/agents/socialAgent');
const riskAgent    = require('./agent/agents/riskAgent');
const reportAgent  = require('./agent/agents/reportAgent');

const OPENAI_KEY = process.env.OPENAI_API_KEY;
const MODEL      = process.env.OPENAI_MODEL || 'gpt-4o-mini';

function loadPrompt() {
  const p = path.join(__dirname, 'prompts', 'forensic_prompt.txt');
  if (!fs.existsSync(p)) return 'You are an elite blockchain forensic investigator.';
  return fs.readFileSync(p, 'utf8').slice(0, 4000);
}

async function callOpenAI(systemPrompt, userMessage) {
  if (!OPENAI_KEY) throw new Error('OPENAI_API_KEY not set. Add it to .env — see .env.example.');
  const resp = await axios.post('https://api.openai.com/v1/chat/completions', {
    model: MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ],
    temperature: 0.2,
    max_tokens: 1500
  }, {
    headers: {
      Authorization: `Bearer ${OPENAI_KEY}`,
      'Content-Type': 'application/json'
    },
    timeout: 30000
  });
  return resp.data.choices[0].message.content;
}

function short(obj) {
  if (!obj) return '{}';
  try { return JSON.stringify(obj).slice(0, 800); } catch (e) { return String(obj).slice(0, 800); }
}

async function investigate(userQuery, options = {}) {
  const startedAt = new Date().toISOString();

  // ── Run all tools in parallel (errors are non-fatal) ─────────────────────
  const [webRes, walletRes, osintRes, bridgeRes, socialRes] = await Promise.all([
    webSearch.search(userQuery).catch(e => ({ error: String(e) })),
    walletAgent.analyze(userQuery).catch(e => ({ error: String(e) })),
    osintAgent.runOSINT(userQuery).catch(e => ({ error: String(e) })),
    bridgeAgent.scanForBridges(userQuery).catch(e => ({ error: String(e) })),
    socialAgent.monitor('github', userQuery).catch(e => ({ error: String(e) }))
  ]);

  const walletSummary = walletRes.walletSummary || walletRes;
  const walletByChain = walletRes.byChain || null;

  // ── Risk assessment ───────────────────────────────────────────────────────
  const riskRes = riskAgent.assess({
    walletSummary,
    osintOutput: osintRes,
    bridgeOutput: bridgeRes
  });

  // ── AI synthesis ──────────────────────────────────────────────────────────
  let aiText = null;
  try {
    const systemPrompt = loadPrompt();
    const userMsg = [
      `Query: ${userQuery}`,
      `Wallet: ${short(walletSummary)}`,
      `Bridge activity: ${short(bridgeRes)}`,
      `OSINT: ${short(osintRes)}`,
      `Risk score: ${riskRes.score}/100 (${riskRes.level}) — signals: ${riskRes.signals.join('; ')}`
    ].join('\n\n');
    aiText = await callOpenAI(systemPrompt, userMsg);
  } catch (e) {
    aiText = `AI synthesis unavailable: ${e.message}`;
  }

  // ── Build report ──────────────────────────────────────────────────────────
  const report = reportAgent.formatReport({
    query: userQuery,
    timestamp: startedAt,
    walletSummary,
    walletByChain,
    webResults: webRes,
    osintOutput: osintRes,
    bridgeOutput: bridgeRes,
    socialOutput: socialRes,
    riskOutput: riskRes,
    openAI: aiText
  });

  const raw = {
    query: userQuery,
    timestamp: startedAt,
    walletSummary,
    walletByChain,
    webResults: webRes,
    osintOutput: osintRes,
    bridgeOutput: bridgeRes,
    socialOutput: socialRes,
    riskOutput: riskRes,
    aiText
  };

  return { report, raw };
}

module.exports = { investigate };
