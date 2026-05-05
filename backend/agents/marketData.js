const Anthropic = require("@anthropic-ai/sdk");

const MODEL = "claude-sonnet-4-20250514";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Agent 1 — Market Data Agent
 * Searches for live price, trend, 52w range, volume, support/resistance levels.
 * Returns structured JSON.
 */
async function runMarketDataAgent(asset) {
  const userPrompt = `You are a market data specialist. Search the web right now for current market data on: "${asset}".

Search for:
- Current price (as of today)
- Price change over the last 7 days and 30 days
- 52-week high and 52-week low
- Current daily trading volume
- Key support and resistance price levels
- Whether the asset is in an uptrend, downtrend, or moving sideways

Then return ONLY a valid JSON object — no markdown, no code fences, no explanation — in exactly this format:
{
  "asset": "full name of the asset",
  "ticker": "ticker symbol if applicable, else null",
  "currentPrice": "e.g. $185.42 or NOK 2340",
  "currency": "USD or NOK or EUR etc",
  "priceChange7d": "+3.2% (e.g. up 3.2% in 7 days)",
  "priceChange30d": "-1.5%",
  "week52High": "e.g. $220.00",
  "week52Low": "e.g. $140.00",
  "volume": "e.g. 52.3M shares/day",
  "supportLevels": ["$175", "$168"],
  "resistanceLevels": ["$192", "$200"],
  "trend": "UPTREND or DOWNTREND or SIDEWAYS",
  "trendStrength": "STRONG or MODERATE or WEAK",
  "priceContext": "2-3 sentences explaining in plain beginner language where the price is right now relative to recent history. Avoid jargon or explain any term you use."
}`;

  const messages = [{ role: "user", content: userPrompt }];

  let response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    tools: [{ type: "web_search_20250305", name: "web_search" }],
    messages,
    betas: ["web-search-2025-03-05"],
  });

  // Agentic loop: continue until the model stops using tools
  while (response.stop_reason === "tool_use") {
    messages.push({ role: "assistant", content: response.content });

    const toolResults = response.content
      .filter((b) => b.type === "tool_use")
      .map((b) => ({
        type: "tool_result",
        tool_use_id: b.id,
        content: "",
      }));

    messages.push({ role: "user", content: toolResults });

    response = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages,
      betas: ["web-search-2025-03-05"],
    });
  }

  return parseJsonFromResponse(response);
}

function parseJsonFromResponse(response) {
  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new Error("No text response from Market Data Agent");
  const text = textBlock.text.trim().replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
  return JSON.parse(text);
}

module.exports = { runMarketDataAgent };
