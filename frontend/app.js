/* ─────────────────────────────────────────────────────────
   Trading Advisor — Frontend App
   Connects to SSE stream, renders agent progress + results
───────────────────────────────────────────────────────── */

const API_BASE = "/api";

// ── State ────────────────────────────────────────────────
let currentEventSource = null;
let results = {};

// ── DOM refs ─────────────────────────────────────────────
const analyzeForm      = document.getElementById("analyzeForm");
const assetInput       = document.getElementById("assetInput");
const accountInput     = document.getElementById("accountInput");
const analyzeBtn       = document.getElementById("analyzeBtn");
const inputSection     = document.getElementById("inputSection");
const progressSection  = document.getElementById("progressSection");
const resultsSection   = document.getElementById("resultsSection");
const progressMessage  = document.getElementById("progressMessage");
const errorBanner      = document.getElementById("errorBanner");
const errorText        = document.getElementById("errorText");
const newAnalysisBtn   = document.getElementById("newAnalysisBtn");

// ── Utility ───────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const show = (el) => el.classList.remove("hidden");
const hide = (el) => el.classList.add("hidden");
const esc = (str) => String(str ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

function fmt(val) {
  if (val === null || val === undefined || val === "") return "<span class='na'>—</span>";
  return esc(val);
}

function pill(text, cls) {
  return `<span class="pill pill--${cls}">${esc(text)}</span>`;
}

function renderList(items, cls = "") {
  if (!items || !items.length) return "<span class='na'>None listed</span>";
  return `<ul class="result-list ${cls}">${items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
}

function formatNOK(num) {
  if (!num) return "—";
  return Number(num).toLocaleString("nb-NO") + " NOK";
}

// ── Quick example pills ────────────────────────────────────
document.querySelectorAll(".example-pill").forEach(btn => {
  btn.addEventListener("click", () => {
    assetInput.value = btn.dataset.asset;
    assetInput.focus();
  });
});

// ── Collapsible cards ─────────────────────────────────────
document.addEventListener("click", (e) => {
  const toggle = e.target.closest(".card-toggle");
  if (!toggle) return;
  const targetId = toggle.dataset.target;
  const body = $(targetId);
  if (!body) return;
  const isOpen = body.classList.contains("open");
  body.classList.toggle("open", !isOpen);
  toggle.querySelector(".chevron").textContent = isOpen ? "▼" : "▲";
});

// ── New analysis button ────────────────────────────────────
newAnalysisBtn.addEventListener("click", resetUI);

// ── Error dismiss ─────────────────────────────────────────
document.getElementById("errorDismiss").addEventListener("click", () => hide(errorBanner));

// ── Form submit ────────────────────────────────────────────
analyzeForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const asset = assetInput.value.trim();
  const accountSize = parseInt(accountInput.value, 10) || 100000;
  if (!asset) return;
  startAnalysis(asset, accountSize);
});

// ── Main analysis flow ────────────────────────────────────
function startAnalysis(asset, accountSize) {
  resetUI(false);
  results = {};

  // Show progress, hide input
  hide(inputSection);
  show(progressSection);
  hide(resultsSection);
  hide(errorBanner);

  analyzeBtn.disabled = true;
  analyzeBtn.querySelector(".btn-text").textContent = "Analyzing...";

  const url = `${API_BASE}/analyze?asset=${encodeURIComponent(asset)}&accountSize=${accountSize}`;
  currentEventSource = new EventSource(url);

  currentEventSource.onmessage = (e) => {
    let parsed;
    try { parsed = JSON.parse(e.data); } catch { return; }
    handleEvent(parsed.type, parsed.data);
  };

  currentEventSource.onerror = () => {
    showError("Connection to server lost. Please try again.");
    currentEventSource.close();
    resetAnalyzeBtn();
  };
}

function handleEvent(type, data) {
  switch (type) {
    case "agent_start":
      setAgentState(data.agent, "running");
      progressMessage.textContent = data.message || "";
      break;

    case "agent_done":
      setAgentState(data.agent, "done");
      results[data.agent] = data.result;
      // Render each card as soon as its data arrives
      if (data.agent === 1) renderMarketCard(data.result);
      if (data.agent === 2) renderSentimentCard(data.result);
      if (data.agent === 3) renderAnalysisCard(data.result);
      if (data.agent === 4) renderVerdictCard(data.result);
      break;

    case "agent_error":
      setAgentState(data.agent, "error");
      showError(`Agent ${data.agent} failed: ${data.error}`);
      break;

    case "complete":
      progressMessage.textContent = "✅ All agents complete!";
      show(resultsSection);
      currentEventSource.close();
      resetAnalyzeBtn();
      resultsSection.scrollIntoView({ behavior: "smooth" });
      break;

    case "error":
      showError(data.message);
      currentEventSource.close();
      resetAnalyzeBtn();
      break;
  }
}

// ── Agent step state ──────────────────────────────────────
function setAgentState(agentNum, state) {
  const step = $(`step-${agentNum}`);
  const dot = step?.querySelector(".step-dot");
  const status = $(`status-${agentNum}`);
  if (!step || !dot || !status) return;

  // Reset classes
  step.classList.remove("running", "done", "error");
  step.classList.add(state);

  if (state === "running") {
    dot.innerHTML = `<span class="spinner"></span>`;
    status.textContent = "Running...";
    status.className = "step-status running";
  } else if (state === "done") {
    dot.innerHTML = `✓`;
    status.textContent = "Done";
    status.className = "step-status done";
    // Fill the connector line before this agent
    const line = $(`line-${agentNum - 1}`);
    if (line) line.classList.add("done");
  } else if (state === "error") {
    dot.innerHTML = `✗`;
    status.textContent = "Error";
    status.className = "step-status error";
  }
}

// ── Reset UI ──────────────────────────────────────────────
function resetUI(showInput = true) {
  if (currentEventSource) { currentEventSource.close(); currentEventSource = null; }
  results = {};

  if (showInput) {
    show(inputSection);
    hide(progressSection);
    hide(resultsSection);
    hide(errorBanner);
    resetAnalyzeBtn();
  }

  // Reset agent steps
  [1, 2, 3, 4].forEach(n => {
    const step = $(`step-${n}`);
    const dot = step?.querySelector(".step-dot");
    const status = $(`status-${n}`);
    if (step) step.classList.remove("running", "done", "error");
    if (dot) dot.innerHTML = "";
    if (status) { status.textContent = ""; status.className = "step-status"; }
    const line = $(`line-${n}`);
    if (line) line.classList.remove("done");
  });

  progressMessage.textContent = "";

  // Clear result bodies
  ["marketBody","sentimentBody","analysisBody","riskBody"].forEach(id => {
    const el = $(id);
    if (el) { el.innerHTML = ""; el.classList.remove("open"); }
  });
  ["marketSubtitle","sentimentSubtitle","analysisSubtitle","riskSubtitle"].forEach(id => {
    const el = $(id); if (el) el.textContent = "";
  });
  const verdictCard = $("verdictCard");
  if (verdictCard) verdictCard.className = "verdict-card";
  $("verdictAsset").textContent = "";
  $("verdictBadge").textContent = "";
  $("verdictBody").innerHTML = "";
  $("verdictStats").innerHTML = "";
}

function resetAnalyzeBtn() {
  analyzeBtn.disabled = false;
  analyzeBtn.querySelector(".btn-text").textContent = "Analyze Asset";
}

function showError(msg) {
  errorText.textContent = msg;
  show(errorBanner);
}

// ── Render: Market Data Card ──────────────────────────────
function renderMarketCard(d) {
  $("marketSubtitle").textContent = `${d.currentPrice || ""} · ${d.trend || ""}`;

  const changeClass7 = (d.priceChange7d || "").startsWith("+") ? "up" : "down";
  const changeClass30 = (d.priceChange30d || "").startsWith("+") ? "up" : "down";

  $("marketBody").innerHTML = `
    <div class="market-hero">
      <div class="market-price">${fmt(d.currentPrice)}</div>
      <div class="market-changes">
        <span class="change-chip ${changeClass7}">7d: ${fmt(d.priceChange7d)}</span>
        <span class="change-chip ${changeClass30}">30d: ${fmt(d.priceChange30d)}</span>
        ${pill(d.trend, trendPillClass(d.trend))}
        ${d.trendStrength ? pill(d.trendStrength, "neutral") : ""}
      </div>
    </div>

    <div class="data-grid">
      <div class="data-item"><div class="data-label">52W High</div><div class="data-value green">${fmt(d.week52High)}</div></div>
      <div class="data-item"><div class="data-label">52W Low</div><div class="data-value red">${fmt(d.week52Low)}</div></div>
      <div class="data-item"><div class="data-label">Daily Volume</div><div class="data-value">${fmt(d.volume)}</div></div>
    </div>

    <div class="levels-row">
      <div class="levels-group">
        <div class="levels-title">🟢 Support Levels</div>
        <div class="levels-list">${(d.supportLevels||[]).map(l=>`<span class="level-tag green">${esc(l)}</span>`).join("")}</div>
      </div>
      <div class="levels-group">
        <div class="levels-title">🔴 Resistance Levels</div>
        <div class="levels-list">${(d.resistanceLevels||[]).map(l=>`<span class="level-tag red">${esc(l)}</span>`).join("")}</div>
      </div>
    </div>

    ${d.priceContext ? `
    <div class="context-box">
      <div class="context-label">💡 What this means for you</div>
      <p>${esc(d.priceContext)}</p>
    </div>` : ""}
  `;
  $("marketBody").classList.add("open");
}

// ── Render: Sentiment Card ────────────────────────────────
function renderSentimentCard(d) {
  const score = d.sentimentScore || 50;
  $("sentimentSubtitle").textContent = `${d.overallSentiment || ""} · Score: ${score}/100`;

  const scoreColor = score >= 60 ? "#22c55e" : score <= 40 ? "#ef4444" : "#f59e0b";
  const sentClass = (d.overallSentiment || "").toLowerCase();

  $("sentimentBody").innerHTML = `
    <div class="sentiment-meter-wrap">
      <div class="sentiment-labels"><span>Bearish</span><span>Neutral</span><span>Bullish</span></div>
      <div class="sentiment-meter">
        <div class="sentiment-fill" style="width:${score}%;background:${scoreColor}"></div>
        <div class="sentiment-needle" style="left:${score}%"></div>
      </div>
      <div class="sentiment-score-text" style="color:${scoreColor}">
        ${pill(d.overallSentiment || "NEUTRAL", sentClass)} Sentiment score: <strong>${score}/100</strong>
      </div>
    </div>

    <div class="sub-section">
      <div class="sub-title">📰 Latest Headlines</div>
      ${(d.headlines||[]).map(h=>`<div class="headline-row"><span class="headline-arrow">→</span>${esc(h)}</div>`).join("")}
    </div>

    <div class="data-grid">
      <div class="data-item"><div class="data-label">Analyst Consensus</div><div class="data-value">${fmt(d.analystConsensus)}</div></div>
      <div class="data-item"><div class="data-label">Price Target</div><div class="data-value">${fmt(d.analystPriceTarget)}</div></div>
    </div>

    <div class="data-grid">
      <div class="data-item"><div class="data-label">🟢 Upgrades</div><div class="data-value">${fmt(d.recentUpgrades)}</div></div>
      <div class="data-item"><div class="data-label">🔴 Downgrades</div><div class="data-value">${fmt(d.recentDowngrades)}</div></div>
    </div>

    ${(d.upcomingEvents||[]).length ? `
    <div class="sub-section">
      <div class="sub-title">⏰ Upcoming Events</div>
      ${renderList(d.upcomingEvents)}
    </div>` : ""}

    <div class="two-col">
      ${(d.keyCatalysts||[]).length ? `
      <div class="sub-section">
        <div class="sub-title">🚀 Catalysts (positive drivers)</div>
        ${renderList(d.keyCatalysts, "green-list")}
      </div>` : ""}

      ${(d.keyRisks||[]).length ? `
      <div class="sub-section">
        <div class="sub-title">⚠️ Key Risks</div>
        ${renderList(d.keyRisks, "red-list")}
      </div>` : ""}
    </div>

    ${d.sentimentExplanation ? `
    <div class="context-box">
      <div class="context-label">💡 What this means for you</div>
      <p>${esc(d.sentimentExplanation)}</p>
    </div>` : ""}
  `;
  $("sentimentBody").classList.add("open");
}

// ── Render: Analysis Card ─────────────────────────────────
function renderAnalysisCard(d) {
  const dirClass = d.tradeDirection?.includes("LONG") ? "long" : d.tradeDirection?.includes("SHORT") ? "short" : "neutral";
  $("analysisSubtitle").textContent = `${d.tradeDirection || ""} · RR ${d.riskRewardRatio || ""}`;

  $("analysisBody").innerHTML = `
    <div class="analysis-direction">
      <span class="direction-badge ${dirClass}">${esc(d.tradeDirection || "NO CLEAR SETUP")}</span>
      <span class="confidence-badge">${esc(d.setupConfidence || "")} confidence</span>
      <span class="timeframe-badge">${esc(d.timeframe || "")}</span>
    </div>

    ${d.setupSummary ? `
    <div class="context-box setup-summary">
      <div class="context-label">📋 Setup Summary</div>
      <p>${esc(d.setupSummary)}</p>
    </div>` : ""}

    ${d.riskRewardWarning ? `
    <div class="warning-box">
      <span class="warning-icon">⚠️</span> ${esc(d.riskRewardWarning)}
    </div>` : ""}

    <div class="trade-levels">
      <div class="level-card entry">
        <div class="level-label">🎯 Entry Zone</div>
        <div class="level-value">${fmt(d.entryZone?.low)} – ${fmt(d.entryZone?.high)}</div>
        <div class="level-note">${esc(d.entryZone?.rationale || "")}</div>
      </div>
      <div class="level-card stop">
        <div class="level-label">🛑 Stop-Loss</div>
        <div class="level-value">${fmt(d.stopLoss?.level)}</div>
        <div class="level-badge">${fmt(d.stopLoss?.distancePercent)}</div>
        <div class="level-note">${esc(d.stopLoss?.rationale || "")}</div>
      </div>
      <div class="level-card target">
        <div class="level-label">🏆 Target</div>
        <div class="level-value">${fmt(d.target?.level)}</div>
        <div class="level-badge">${fmt(d.target?.distancePercent)}</div>
        <div class="level-note">${esc(d.target?.rationale || "")}</div>
      </div>
      <div class="level-card rr">
        <div class="level-label">⚖️ Risk/Reward</div>
        <div class="level-value">${fmt(d.riskRewardRatio)}</div>
        <div class="level-note">For every 1 NOK risked, potential gain shown above.</div>
      </div>
    </div>

    <div class="two-col">
      ${(d.technicalSignals||[]).length ? `
      <div class="sub-section">
        <div class="sub-title">📊 Technical Signals</div>
        ${renderList(d.technicalSignals)}
      </div>` : ""}

      ${(d.fundamentalSignals||[]).length ? `
      <div class="sub-section">
        <div class="sub-title">📰 Fundamental Signals</div>
        ${renderList(d.fundamentalSignals)}
      </div>` : ""}
    </div>

    ${(d.keyLevelsToWatch||[]).length ? `
    <div class="sub-section">
      <div class="sub-title">👀 Key Levels to Watch</div>
      ${renderList(d.keyLevelsToWatch)}
    </div>` : ""}

    ${d.setupConfidenceReason ? `
    <div class="context-box">
      <div class="context-label">💡 Why ${d.setupConfidence} confidence</div>
      <p>${esc(d.setupConfidenceReason)}</p>
    </div>` : ""}
  `;
  $("analysisBody").classList.add("open");
}

// ── Render: Verdict Card (Risk Manager) ───────────────────
function renderVerdictCard(d) {
  const verdict = (d.verdict || "").toUpperCase();
  const verdictCls = verdict === "GO" ? "go" : verdict === "WAIT" ? "wait" : "avoid";

  const verdictCard = $("verdictCard");
  verdictCard.className = `verdict-card verdict--${verdictCls}`;

  $("verdictAsset").textContent = d.asset || "";
  $("verdictBadge").innerHTML = `${d.verdictEmoji || ""} ${verdict}`;
  $("verdictBadge").className = `verdict-badge verdict-badge--${verdictCls}`;

  $("verdictBody").innerHTML = `<p>${esc(d.verdictExplanation || "")}</p>`;

  $("verdictStats").innerHTML = `
    <div class="verdict-stat">
      <div class="vs-label">Account Size</div>
      <div class="vs-value">${formatNOK(d.accountSize)}</div>
    </div>
    <div class="verdict-stat">
      <div class="vs-label">Max Risk per Trade</div>
      <div class="vs-value red">${formatNOK(d.riskAmount?.nok)} <span class="vs-pct">(${d.riskAmount?.percentage || "1.5%"})</span></div>
    </div>
    <div class="verdict-stat">
      <div class="vs-label">Suggested Position</div>
      <div class="vs-value">${fmt(d.positionSize?.suggestion)}</div>
    </div>
  `;

  // Risk body
  $("riskSubtitle").textContent = `${verdict} · Max risk ${formatNOK(d.riskAmount?.nok)}`;

  $("riskBody").innerHTML = `
    ${d.riskAmount?.explanation ? `
    <div class="context-box">
      <div class="context-label">💰 Your Risk Amount Explained</div>
      <p>${esc(d.riskAmount.explanation)}</p>
    </div>` : ""}

    ${d.positionSize?.calculationExplanation ? `
    <div class="context-box">
      <div class="context-label">📐 Position Size Calculation</div>
      <p>${esc(d.positionSize.calculationExplanation)}</p>
    </div>` : ""}

    ${d.positionSize?.warningIfLarge ? `
    <div class="warning-box">⚠️ ${esc(d.positionSize.warningIfLarge)}</div>` : ""}

    <div class="context-box leverage-warning">
      <div class="context-label">⚡ Leverage Warning (XTB)</div>
      <p>${esc(d.leverageWarning || "")}</p>
    </div>

    <div class="two-col">
      ${(d.greenFlags||[]).length ? `
      <div class="sub-section">
        <div class="sub-title">✅ Green Flags</div>
        ${renderList(d.greenFlags, "green-list")}
      </div>` : ""}

      ${(d.redFlags||[]).length ? `
      <div class="sub-section">
        <div class="sub-title">🚩 Red Flags</div>
        ${renderList(d.redFlags, "red-list")}
      </div>` : ""}
    </div>

    ${(d.xtbSpecificTips||[]).length ? `
    <div class="sub-section">
      <div class="sub-title">💡 XTB Platform Tips</div>
      ${renderList(d.xtbSpecificTips)}
    </div>` : ""}

    ${(d.beginnerWarnings||[]).length ? `
    <div class="sub-section">
      <div class="sub-title">⚠️ Beginner Warnings</div>
      ${renderList(d.beginnerWarnings, "red-list")}
    </div>` : ""}

    ${d.demoAccountAdvice ? `
    <div class="context-box">
      <div class="context-label">🎮 Demo Account Advice</div>
      <p>${esc(d.demoAccountAdvice)}</p>
    </div>` : ""}

    ${d.finalNote ? `
    <div class="final-note">${esc(d.finalNote)}</div>` : ""}
  `;
  $("riskBody").classList.add("open");
}

// ── Helpers ───────────────────────────────────────────────
function trendPillClass(trend) {
  if (!trend) return "neutral";
  if (trend.includes("UP")) return "bullish";
  if (trend.includes("DOWN")) return "bearish";
  return "neutral";
}
