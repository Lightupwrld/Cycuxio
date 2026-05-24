// Demo script: call the runtime's handleCommand to simulate a Telegram /trace command
require('dotenv').config();
const runtime = require('../index');

async function run() {
  const cmd = '/trace 0x0000000000000000000000000000000000000000';
  console.log('Running demo command:', cmd);
  try {
    const out = await runtime.handleCommand(cmd);
    console.log('Demo output:\n', out);
  } catch (e) {
    console.error('Demo failed:', e && e.stack ? e.stack : e);
  }
}

run();
