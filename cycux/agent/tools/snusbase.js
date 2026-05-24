const axios = require('axios');
require('dotenv').config();

const SNUSBASE_KEY = process.env.SNUSBASE_API_KEY || '';
const BASE = 'https://api.snusbase.com/v1';

module.exports.search = async function search(query) {
  if (!SNUSBASE_KEY) return { error: 'No SNUSBASE_API_KEY set' };
  try {
    const resp = await axios.get(`${BASE}/search`, { params: { q: query }, headers: { Authorization: `Bearer ${SNUSBASE_KEY}` } });
    return { raw: resp.data };
  } catch (e) {
    // handle rate limit gracefully
    if (e.response && e.response.status === 429) return { error: 'Rate limited by Snusbase' };
    if (e.response && e.response.data) return { error: e.response.data };
    return { error: String(e) };
  }
};
