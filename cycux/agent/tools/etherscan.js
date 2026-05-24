const axios = require('axios');
require('dotenv').config();

const ETHERSCAN_KEY = process.env.ETHERSCAN_API_KEY || '';
const BASE = 'https://api.etherscan.io/api';

module.exports.getTxList = async function getTxList(address, startblock = 0, endblock = 99999999) {
  if (!ETHERSCAN_KEY) return { error: 'No ETHERSCAN_API_KEY set' };
  try {
    const resp = await axios.get(BASE, {
      params: {
        module: 'account',
        action: 'txlist',
        address,
        startblock,
        endblock,
        apikey: ETHERSCAN_KEY
      }
    });
    // Etherscan returns { status: '1', message: 'OK', result: [...] } on success
    if (resp.data && (resp.data.result || resp.data.status === '1')) {
      return resp.data;
    }
    return { error: resp.data && (resp.data.message || resp.data.result) ? (resp.data.message || resp.data.result) : 'Unknown response from Etherscan' };
  } catch (e) {
    return { error: String(e) };
  }
};
