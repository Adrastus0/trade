require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const express = require("express");
const path = require("path");
const { runMarketDataAgent } = require("./agents/marketData");
const { runNewsSentimentAgent } = require("./agents/newsSentiment");
const { runAnalysisAgent } = require("./agents/analysis");
const { runRiskManagerAgent } = require("./agents/riskManager");

const app = express();
const PORT = process.env.PORT || 3001;

// Serve frontend static files
app.use(express.static(path.join(__dirname, "../frontend")));

// SSE helper
function send(res, type, data) {
  res.write(`data: ${JSON.stringify({ type, data })}\n\n`);
}

/**
 * Main analysis endpoint — streams progress via Server-Sent Events.
 * Query params: asset (string), accountSize (number, NOK)
 */
app.get("/api/analyze", async (req, res) => {
  const { asset, accountSize } = req.query;

  if (!asset || asset.trim() === "") {
    return res.status(400).json({ error: "asset is required" });
  }

  const nokAmount = parseInt(accountSize, 10) || 100000;

  // Set SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Keep connection alive
  const keepAlive = setInterval(() => res.write(": ping\n\n"), 15000);

  const cleanup = () => {
    clearInterval(keepAlive);
    res.end();
  };

  try {
    // ── Agent 1: Market Data ──────────────────────────────────────────────
    send(res, "agent_start", {
      agent: 1,
      name: "Market Data Agent",
      icon: "📊",
      message: `Searching for live market data on ${asset.trim()}...`,
    });

    let marketData;
    try {
      marketData = await runMarketDataAgent(asset.trim());
      send(res, "agent_done", { agent: 1, name: "Market Data Agent", result: marketData });
    } catch (err) {
      send(res, "agent_error", { agent: 1, name: "Market Data Agent", error: err.message });
      send(res, "error", { message: `Market Data Agent failed: ${err.message}` });
      return cleanup();
    }

    // ── Agent 2: News & Sentiment ─────────────────────────────────────────
    send(res, "agent_start", {
      agent: 2,
      name: "News & Sentiment Agent",
      icon: "📰",
      message: `Scanning latest news and analyst sentiment for ${asset.trim()}...`,
    });

    let sentimentData;
    try {
      sentimentData = await runNewsSentimentAgent(asset.trim());
      send(res, "agent_done", { agent: 2, name: "News & Sentiment Agent", result: sentimentData });
    } catch (err) {
      send(res, "agent_error", { agent: 2, name: "News & Sentiment Agent", error: err.message });
      send(res, "error", { message: `News & Sentiment Agent failed: ${err.message}` });
      return cleanup();
    }

    // ── Agent 3: Analysis ─────────────────────────────────────────────────
    send(res, "agent_start", {
      agent: 3,
      name: "Analysis Agent",
      icon: "🔍",
      message: "Analyzing data and building trade setup...",
    });

    let analysisData;
    try {
      analysisData = await runAnalysisAgent(asset.trim(), marketData, sentimentData);
      send(res, "agent_done", { agent: 3, name: "Analysis Agent", result: analysisData });
    } catch (err) {
      send(res, "agent_error", { agent: 3, name: "Analysis Agent", error: err.message });
      send(res, "error", { message: `Analysis Agent failed: ${err.message}` });
      return cleanup();
    }

    // ── Agent 4: Risk Manager ─────────────────────────────────────────────
    send(res, "agent_start", {
      agent: 4,
      name: "Risk Manager Agent",
      icon: "🛡️",
      message: `Calculating position size and final verdict for ${nokAmount.toLocaleString()} NOK account...`,
    });

    let riskData;
    try {
      riskData = await runRiskManagerAgent(asset.trim(), analysisData, nokAmount);
      send(res, "agent_done", { agent: 4, name: "Risk Manager Agent", result: riskData });
    } catch (err) {
      send(res, "agent_error", { agent: 4, name: "Risk Manager Agent", error: err.message });
      send(res, "error", { message: `Risk Manager Agent failed: ${err.message}` });
      return cleanup();
    }

    // All done
    send(res, "complete", { marketData, sentimentData, analysisData, riskData });
  } catch (err) {
    send(res, "error", { message: err.message });
  } finally {
    cleanup();
  }
});

// Fallback — serve frontend for any non-API route
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

app.listen(PORT, () => {
  console.log(`\n🚀 Trading Advisor running at http://localhost:${PORT}\n`);
});
