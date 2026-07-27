'use strict';
require('dotenv').config();
const { investigate } = require('../investigate');

const query = process.argv.slice(2).join(' ').trim() || 'Summarize current blockchain threats.';

if (!process.env.OPENAI_API_KEY) {
  console.error('\n[CYCUX] ERROR: OPENAI_API_KEY is not set.');
  console.error('Add it to .env — see .env.example for all required variables.\n');
  process.exit(1);
}

console.log(`\n[CYCUX] Investigating: "${query}"\n`);

investigate(query)
  .then(({ report }) => {
    console.log(report);
    process.exit(0);
  })
  .catch(e => {
    console.error('[CYCUX] Fatal:', e.message || String(e));
    process.exit(1);
  });
