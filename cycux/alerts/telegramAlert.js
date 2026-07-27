'use strict';

async function sendAlert(message) {
  const token  = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return; // silently skip if not configured

  try {
    const axios = require('axios');
    await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
      chat_id: chatId,
      text: message,
      parse_mode: 'Markdown'
    }, { timeout: 8000 });
  } catch (e) {
    console.error('[TelegramAlert] Failed:', e.message);
  }
}

module.exports = { sendAlert };
