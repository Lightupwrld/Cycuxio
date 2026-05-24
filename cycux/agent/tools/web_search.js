const axios = require('axios');
require('dotenv').config();
const Etherscan = require('../tools/etherscan');
const Arkham = require('../tools/arkham');
const Intelx = require('../tools/intelx');
const Snusbase = require('../tools/snusbase');

function extractAddress(query) {
  const match = query.match(/0x[a-fA-F0-9]{40}/);
  return match ? match[0] : null;
}

module.exports.search = async function search(query) {
  const address = extractAddress(query);
  if (address) {
    const [eth, arkham, intelx, snus] = await Promise.allSettled([
      Etherscan.getTxList(address),
      Arkham.searchAddress(address),
      Intelx.lookup(address),
      Snusbase.search(address)
    ]);

    return [
      {
        title: 'Etherscan',
        snippet: eth.status === 'fulfilled' ? JSON.stringify(eth.value).slice(0, 500) : eth.reason?.toString()
      },
      {
        title: 'Arkham',
        snippet: arkham.status === 'fulfilled' ? JSON.stringify(arkham.value).slice(0, 500) : arkham.reason?.toString()
      },
      {
        title: 'IntelX',
        snippet: intelx.status === 'fulfilled' ? JSON.stringify(intelx.value).slice(0, 500) : intelx.reason?.toString()
      },
      {
        title: 'Snusbase',
        snippet: snus.status === 'fulfilled' ? JSON.stringify(snus.value).slice(0, 500) : snus.reason?.toString()
      }
    ];
  }

  const intelxResponse = await Intelx.lookup(query);
  if (intelxResponse && !intelxResponse.error) {
    return [{ title: 'IntelX', snippet: JSON.stringify(intelxResponse).slice(0, 500) }];
  }

  return [{ title: 'Search fallback', snippet: `Unable to resolve query via connectors. Query: ${query}` }];
};
