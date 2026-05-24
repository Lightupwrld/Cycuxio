const axios = require('axios');
require('dotenv').config();

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is not set in .env');
  process.exit(1);
}

async function check() {
  try {
    const resp = await axios.get(`https://api.telegram.org/bot${token}/getMe`);
    if (resp.data && resp.data.ok) {
      console.log('Telegram token is valid. Bot info:');
      console.log(JSON.stringify(resp.data.result, null, 2));
      process.exit(0);
    }
    console.error('Telegram API returned:', resp.data);
    process.exit(2);
  } catch (e) {
    console.error('Failed to call Telegram API:', e.message || e.toString());
    process.exit(3);
  }
}

check();
