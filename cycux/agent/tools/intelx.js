const axios = require('axios');
require('dotenv').config();

const INTELX_KEY = process.env.INTELX_API_KEY || '';
const BASE = 'https://liveapi.intelx.io';

module.exports.lookup = async function lookup(query) {
  if (!INTELX_KEY) return { error: 'No INTELX_API_KEY set' };
  try {
    // IntelX API can accept GET search or POST job creation depending on plan. Use GET for simple queries.
    const resp = await axios.get(`${BASE}/?q=${encodeURIComponent(query)}`, {
      headers: { 'x-key': INTELX_KEY, Accept: 'application/json' }
    });
    // return a compact summary
    return { raw: resp.data };
  } catch (e) {
    if (e.response && e.response.data) return { error: e.response.data };
    return { error: String(e) };
  }
};
