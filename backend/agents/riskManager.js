const Anthropic = require("@anthropic-ai/sdk");

const MODEL = "claude-sonnet-4-20250514";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Agent 4 — Risk Manager Agent
 * Applies beginner risk rules, calculates position size in NOK, gives final GO/WAIT/AVOID verdict.
 * No web search needed — works from Agent 3 output and account size.
 */
async function runRiskManagerAgent(asset, analysisData, accountSizeNOK) {
  const userPrompt = `You are a risk management expert for beginner traders. Your job is to protect beginners from losing too much money.

The trader is using the XTB platform and has an account of ${accountSizeNOK} NOK.

Here is the trade analysis for "${asset}":
${JSON.stringify(analysisData, null, 2)}

Apply these beginner risk management rules:
1. Maximum risk per trade: 1–2% of account (never more)
2. Always warn about leverage (XTB offers leverage which can multiply both gains and losses)
3. If the risk/reward ratio is below 1:2, strongly discourage the trade
4. If the setup confidence is LOW, recommend WAIT or AVOID
5. Encourage using XTB's demo account first if this is a new type of trade
6. Never encourage overleveraging

Calculate the position size based on:
- Account size: ${accountSizeNOK} NOK
- Max risk (1.5% of account): ${Math.round(accountSizeNOK * 0.015)} NOK
- Stop-loss distance from analysis data above

Return ONLY a valid JSON object — no markdown, no code fences, no explanation — in exactly this format:
{
  "asset": "full name of the asset",
  "verdict": "GO or WAIT or AVOID",
  "verdictEmoji": "✅ or ⏳ or ❌",
  "verdictExplanation": "3-4 sentences in plain English explaining the verdict. Be direct and honest. Explain why this verdict makes sense for a beginner.",
  "accountSize": ${accountSizeNOK},
  "accountCurrency": "NOK",
  "riskAmount": {
    "nok": calculated as 1.5% of account (round to nearest whole NOK),
    "percentage": "1.5%",
    "explanation": "This is the maximum you should lose on this single trade. If the trade hits your stop-loss, you lose this amount — no more."
  },
  "positionSize": {
    "suggestion": "e.g. 10 shares or 0.5 lots",
    "calculationExplanation": "Step-by-step plain English: 'Your max risk is X NOK. The stop-loss is Y% below your entry. So your position size should be...'",
    "warningIfLarge": "Warning text if the position is large relative to account, or null"
  },
  "leverageWarning": "Plain English explanation of leverage risk specific to XTB. Explain what leverage is (e.g. 'leverage means you can control $10,000 of stock with only $1,000 in your account — but losses are also multiplied'). Mention what leverage XTB likely offers for this asset type.",
  "xtbSpecificTips": [
    "XTB tip 1 (e.g. about spreads, overnight fees, or order types)",
    "XTB tip 2",
    "XTB tip 3"
  ],
  "beginnerWarnings": [
    "Warning 1 in plain language",
    "Warning 2"
  ],
  "greenFlags": [
    "Positive factor 1 for this trade",
    "Positive factor 2"
  ],
  "redFlags": [
    "Risk factor 1",
    "Risk factor 2"
  ],
  "demoAccountAdvice": "1-2 sentences about whether to practice this trade on XTB demo first and why",
  "finalNote": "1 encouraging but honest sentence to the beginner trader"
}`;

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 3000,
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new Error("No text response from Risk Manager Agent");
  const text = textBlock.text.trim().replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
  return JSON.parse(text);
}

module.exports = { runRiskManagerAgent };
