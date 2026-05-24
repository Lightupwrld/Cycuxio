Forensic Research AI Agent (scaffold)

Quick start

1. Copy `.env.example` to `.env` and set `OPENAI_API_KEY`.
2. Edit `cycux/prompts/forensic_prompt.txt` and paste your preferred system prompt.
3. Run the agent:

```bash
npm run start-agent -- "explain timeline reconstruction for a suspicious process"
```

Files
- `cycux/agent/index.js`: CLI runner that composes the prompt and calls OpenAI.
- `cycux/agent/tools/*`: connector tools for IntelX, Snusbase, Etherscan, Arkham, and GitHub.
- `cycux/agent/agents/*`: agent modules for wallet, bridge, OSINT, social, and report workflows.
- `cycux/prompts/forensic_prompt.txt`: place your detailed prompt here.

Run tests:

```bash
npm test
```
