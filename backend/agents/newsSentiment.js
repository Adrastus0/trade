const Anthropic = require("@anthropic-ai/sdk");

const MODEL = "claude-sonnet-4-20250514";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Agent 2 — News & Sentiment Agent
 * Searches for latest headlines, analyst ratings, upcoming events, market mood.
 * Returns structured JSON.
 */
async function runNewsSentimentAgent(asset) {
  const userPrompt = `You are a financial news and sentiment analyst. Search the web right now for the latest news and analyst sentiment on: "${asset}".

Search for:
- The 3 most recent and relevant news headlines
- Any recent analyst upgrades or downgrades (last 30 days)
- Upcoming events that could move the price (earnings, central bank decisions, product launches, etc.)
- Overall market sentiment — are most people bullish (optimistic) or bearish (pessimistic)?

Then return ONLY a valid JSON object — no markdown, no code fences, no explanation — in exactly this format:
{
  "asset": "full name of the asset",
  "headlines": [
    "Headline 1 — short summary of news",
    "Headline 2",
    "Headline 3"
  ],
  "analystConsensus": "Strong Buy or Buy or Hold or Sell or Strong Sell or N/A",
  "analystPriceTarget": "e.g. $210 (average analyst target) or N/A",
  "recentUpgrades": "e.g. 'Goldman Sachs upgraded to Buy on May 1' or 'None in last 30 days'",
  "recentDowngrades": "e.g. 'Morgan Stanley downgraded to Hold on Apr 20' or 'None in last 30 days'",
  "upcomingEvents": [
    "e.g. Q2 earnings report expected July 22",
    "e.g. Fed interest rate decision June 12"
  ],
  "overallSentiment": "BULLISH or BEARISH or NEUTRAL",
  "sentimentScore": 65,
  "sentimentExplanation": "2-3 sentences explaining in plain language what the market mood is and why. Explain any terms you use.",
  "keyRisks": [
    "Risk 1 — plain language explanation",
    "Risk 2"
  ],
  "keyCatalysts": [
    "Positive driver 1 — plain language explanation",
    "Positive driver 2"
  ]
}

sentimentScore must be a number from 0 to 100 where:
- 0–30 = very bearish
- 31–45 = somewhat bearish
- 46–55 = neutral
- 56–70 = somewhat bullish
- 71–100 = very bullish`;

  const messages = [{ role: "user", content: userPrompt }];

  let response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    tools: [{ type: "web_search_20250305", name: "web_search" }],
    messages,
    betas: ["web-search-2025-03-05"],
  });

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
  if (!textBlock) throw new Error("No text response from News & Sentiment Agent");
  const text = textBlock.text.trim().replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
  return JSON.parse(text);
}

module.exports = { runNewsSentimentAgent };
