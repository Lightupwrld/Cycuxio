const github = require('../tools/github');

module.exports.monitor = async function monitor(platform, query) {
  if (platform === 'github') {
    const result = await github.search(query);
    return { platform, query, github: result };
  }

  return {
    platform,
    query,
    note: 'Social monitors for Twitter, Telegram, and Discord are not configured. Add API integrations to enable them.'
  };
};
