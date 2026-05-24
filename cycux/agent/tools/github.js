const axios = require('axios');
require('dotenv').config();

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const BASE = 'https://api.github.com';

module.exports.search = async function search(query) {
  try {
    const headers = {
      Accept: 'application/vnd.github+json'
    };

    if (GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
    }

    const resp = await axios.get(`${BASE}/search/repositories`, {
      params: {
        q: query,
        sort: 'stars',
        order: 'desc',
        per_page: 3
      },
      headers
    });

    return resp.data;
  } catch (e) {
    return { error: String(e) };
  }
};
