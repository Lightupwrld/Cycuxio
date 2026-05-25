const { handleCommand } = require('../index');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const command = req.body && req.body.command;
  if (!command || typeof command !== 'string') {
    res.status(400).json({ error: 'Missing or invalid "command" in request body.' });
    return;
  }

  try {
    const reply = await handleCommand(command);
    res.status(200).json({ command, reply });
  } catch (error) {
    res.status(500).json({ error: error.message || String(error) });
  }
};
