const axios = require('axios');
require('dotenv').config();

const ARKHAM_KEY = process.env.ARKHAM_API_KEY || '';
const BASE = 'https://api.arkhamintelligence.com';

module.exports.searchAddress = async function searchAddress(address) {
  if (!ARKHAM_KEY) return { error: 'No ARKHAM_API_KEY set' };
  try {
    const resp = await axios.get(`${BASE}/v1/address/${address}`, {
      headers: { Authorization: `Bearer ${ARKHAM_KEY}` }
    });
    // normalize some useful fields
    const data = resp.data || {};
    const labels = data.labels || (data.entity && data.entity.labels) || [];
    const summary = {
      raw: data,
      labels,
      score: data.risk_score || data.score || null
    };
    return summary;
  } catch (e) {
    // surface HTTP errors more clearly
    if (e.response && e.response.data) return { error: e.response.data };
    return { error: String(e) };
  }
};
