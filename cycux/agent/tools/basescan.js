'use strict';
/**
 * basescan.js — Basescan API connector (mirrors etherscan.js for Base network).
 */
const axios = require('axios');
require('dotenv').config();

const BASE_URL = 'https://api.basescan.org/api';

function getApiKey() {
  return process.env.BASESCAN_API_KEY || process.env.ETHERSCAN_API_KEY || '';
}

async function getTxList(address, options = {}) {
  const apiKey = getApiKey();
  const params = {
    module: 'account',
    action: 'txlist',
    address,
    startblock: options.startblock || 0,
    endblock: options.endblock || 99999999,
    sort: 'desc',
    offset: options.limit || 50,
    page: 1
  };
  if (apiKey) params.apikey = apiKey;

  try {
    const resp = await axios.get(BASE_URL, { params, timeout: 10000 });
    if (resp.data && resp.data.status === '0') {
      // Basescan returns status=0 for "no transactions" too — distinguish
      if (resp.data.message === 'No transactions found') return { result: [] };
      return { error: resp.data.message || 'Basescan API error', raw: resp.data };
    }
    return resp.data;
  } catch (e) {
    return { error: `Basescan request failed (HTTP ${e.response && e.response.status}): ${e.message}` };
  }
}

async function getTokenTransfers(address, contractAddress) {
  const apiKey = getApiKey();
  const params = {
    module: 'account',
    action: 'tokentx',
    address,
    contractaddress: contractAddress,
    sort: 'desc',
    offset: 20,
    page: 1
  };
  if (apiKey) params.apikey = apiKey;

  try {
    const resp = await axios.get(BASE_URL, { params, timeout: 10000 });
    if (resp.data && resp.data.status === '0') {
      if (resp.data.message === 'No transactions found') return { result: [] };
      return { error: resp.data.message || 'Basescan token tx error' };
    }
    return resp.data;
  } catch (e) {
    return { error: `Basescan token tx failed (HTTP ${e.response && e.response.status}): ${e.message}` };
  }
}

module.exports = { getTxList, getTokenTransfers, getApiKey };
