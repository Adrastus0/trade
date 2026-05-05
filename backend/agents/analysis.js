const Anthropic = require("@anthropic-ai/sdk");

const MODEL = "claude-sonnet-4-20250514";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Agent 3 — Analysis Agent
 * Synthesizes market data + sentiment into a structured trade setup.
 * No web search needed — works from Agent 1 and 2 outputs.
 */
async function runAnalysisAgent(asset, marketData, sentimentData) {
  const userPrompt = `You are a trading analyst who specializes in explaining trades to beginners.

You have received the following data for: "${asset}"

=== MARKET DATA (from Agent 1) ===
${JSON.stringify(marketData, null, 2)}

=== NEWS & SENTIMENT (from Agent 2) ===
${JSON.stringify(sentimentData, null, 2)}

Based on this data, produce a structured trade analysis. Important rules:
- ALWAYS include a stop-loss. Never suggest a trade without one.
- If risk/reward ratio is below 1:2, warn the user explicitly.
- Explain every financial term in plain language (brackets are fine, e.g. "resistance (a price ceiling where selling pressure tends to be strong)").
- Write for someone who has never traded before.
- If the setup is unclear or risky, say so honestly.

Return ONLY a valid JSON object — no markdown, no code fences, no explanation — in exactly this format:
{
  "asset": "full name of the asset",
  "tradeDirection": "LONG (buy, betting price goes up) or SHORT (sell, betting price goes down) or NO CLEAR SETUP",
  "setupSummary": "4-5 sentences in plain English summarizing the trade setup. What is the market doing? Why does this opportunity exist? Explain any terms.",
  "entryZone": {
    "low": "e.g. $180.00",
    "high": "e.g. $183.50",
    "rationale": "1-2 sentences explaining why this is the entry zone in plain language"
  },
  "stopLoss": {
    "level": "e.g. $172.00",
    "rationale": "1-2 sentences explaining what a stop-loss is and why this specific level. A stop-loss is the price at which you exit the trade to limit your losses if the trade goes against you.",
    "distancePercent": "e.g. 4.5% below entry"
  },
  "target": {
    "level": "e.g. $198.00",
    "rationale": "1-2 sentences explaining why this target in plain language",
    "distancePercent": "e.g. 8.2% above entry"
  },
  "riskRewardRatio": "1:1.8 (for every 1 NOK risked, potential gain is 1.8 NOK)",
  "riskRewardWarning": "This ratio is below the recommended 1:2 minimum. Consider waiting for a better setup." or null,
  "technicalSignals": [
    "Signal 1 explained in plain English (e.g. 'The price has bounced off support three times — this usually means buyers are defending that level')",
    "Signal 2"
  ],
  "fundamentalSignals": [
    "Signal 1 in plain English",
    "Signal 2"
  ],
  "setupConfidence": "HIGH or MEDIUM or LOW",
  "setupConfidenceReason": "1-2 sentences explaining the confidence level in plain language",
  "timeframe": "e.g. Short-term (days to 2 weeks) or Medium-term (2-8 weeks)",
  "keyLevelsToWatch": ["Level 1 with explanation", "Level 2 with explanation"]
}`;

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 3000,
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new Error("No text response from Analysis Agent");
  const text = textBlock.text.trim().replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
  return JSON.parse(text);
}

module.exports = { runAnalysisAgent };
