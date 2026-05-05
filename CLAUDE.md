# Trading Advisor — Project Context

## What this project is
A beginner-friendly multi-agent AI trading analysis tool. The user inputs an asset name and account size (in NOK), and four specialized Claude agents run in sequence to produce a structured trading verdict.

## Architecture
- **Backend**: Node.js + Express, runs on port 3001
- **Frontend**: Vanilla HTML/CSS/JS (single file each), served as static files from Express
- **AI**: Anthropic Claude API (`claude-sonnet-4-20250514`) with `web_search_20250305` tool enabled

## The 4 Agents (run sequentially)
1. **marketData.js** — searches for live price, 7d/30d trend, 52w high/low, volume, support/resistance levels
2. **newsSentiment.js** — searches for headlines, analyst ratings, upcoming events, sentiment score
3. **analysis.js** — takes Agent 1+2 output, produces entry zone / stop-loss / target / risk-reward in plain English
4. **riskManager.js** — takes Agent 3 output, calculates NOK position size, gives GO/WAIT/AVOID verdict

## Key Rules (baked into every agent prompt)
- Always explain financial terms in plain language
- Always include a stop-loss — never suggest a trade without one
- Warn if risk/reward is below 1:2
- Recommend XTB demo account for practice
- Never encourage overleveraging
- Account size is in NOK (Norwegian Krone)
- Max risk per trade: 1–2% of account

## API Pattern
All agents use the Anthropic web search agentic loop:
- Call `client.messages.create` with `tools: [{ type: "web_search_20250305", name: "web_search" }]` and `betas: ["web-search-2025-03-05"]`
- Loop while `stop_reason === "tool_use"`, appending assistant content and empty tool_results
- Parse final text block as JSON

## SSE Streaming
`GET /api/analyze?asset=...&accountSize=...` streams Server-Sent Events:
- `agent_start` — agent begins
- `agent_done` — agent finished with result JSON
- `agent_error` — agent failed
- `complete` — all done
- `error` — fatal error

## Running the app
```bash
cp .env.example .env   # add your ANTHROPIC_API_KEY
npm install
npm start              # serves on http://localhost:3001
```

## File structure
```
trading-advisor/
  backend/
    server.js
    agents/
      marketData.js
      newsSentiment.js
      analysis.js
      riskManager.js
  frontend/
    index.html
    app.js
    style.css
  CLAUDE.md
  package.json
  .env.example
```
