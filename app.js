
(() => {
  "use strict";

  const DAILY_LIMIT = 500;
  const MAX_TRADES = 3;
  const STORAGE_KEY = "paperTradeHistoryV8";
  const IMAGE_DB = "aiOptionsAssistantV6";
  const MAX_IMAGES = 12;
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
  const OLD_KEY = "paperRealised";
  const TIMEZONE = "Asia/Kolkata";
  let latestOptionSnapshot = { received: false, fresh: false, changed: false, fetchedAt: null, sessionWindow: false, exchangeStatus: "UNKNOWN", exchangeAgeMs: null };
  let latestChainData = [];
  let latestChainMeta = { spot: null, expiry: null, atmStrike: null, fetchedAt: null, pcr: null };

  const $ = id => document.getElementById(id);

  const money = n =>
    "₹" + Math.abs(n).toLocaleString("en-IN", {
      maximumFractionDigits: 2
    });

  function today() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());

    const p = Object.fromEntries(
      parts.map(x => [x.type, x.value])
    );

    return `${p.year}-${p.month}-${p.day}`;
  }

  function newId() {
    return Date.now().toString(36) +
      Math.random().toString(36).slice(2);
  }

  function loadTrades() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        const data = JSON.parse(saved);
        return Array.isArray(data) ? data : [];
      }

      // Migrate the original V3 history key without deleting the old copy.
      for (const oldKey of ["paperTradeHistoryV6", "paperTradeHistoryV5", "paperTradeHistoryV4", "paperTradeHistoryV3"]) {
        const previous = localStorage.getItem(oldKey);
        if (previous !== null) {
          const data = JSON.parse(previous);
          if (Array.isArray(data)) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            return data;
          }
        }
      }

      const old = Number(localStorage.getItem(OLD_KEY) || 0);

      if (Number.isFinite(old) && old !== 0) {
        return [{
          id: newId(),
          date: today(),
          pnl: old,
          createdAt: new Date().toISOString()
        }];
      }
    } catch (e) {
      console.error(e);
    }

    return [];
  }

  let trades = loadTrades();

  function todaysTrades() {
    return trades.filter(t => t.date === today());
  }

  function totalPnl() {
    return todaysTrades().reduce(
      (sum, t) => sum + Number(t.pnl), 0
    );
  }

  function totalLoss() {
    return Math.max(0, -totalPnl());
  }

  function save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(trades)
      );

      localStorage.setItem(
        OLD_KEY,
        String(totalPnl())
      );

      return true;
    } catch (e) {
      alert("Unable to save paper-trading history.");
      return false;
    }
  }

  function canAccept(value, excludedId = null) {
    const current = trades
      .filter(t =>
        t.date === today() && t.id !== excludedId
      )
      .reduce((sum, t) => sum + Number(t.pnl), 0);

    return Math.max(0, -(current + value)) <= DAILY_LIMIT;
  }

  function render() {
    // Legacy paper-trading UI is not part of V10.6.6. Keep old handlers inert.
    if (!$("lossValue")) return;
    const pnl = totalPnl();
    const loss = totalLoss();
    const remaining = Math.max(0, DAILY_LIMIT - loss);
    const count = todaysTrades().length;

    const locked = loss >= DAILY_LIMIT;
    const maxTrades = count >= MAX_TRADES;

    $("lossValue").textContent =
      (pnl < 0 ? "−" : pnl > 0 ? "+" : "") + money(pnl);

    $("lossMeter").style.width =
      Math.min(100, loss / DAILY_LIMIT * 100) + "%";

    $("lossRemaining").textContent = locked
      ? "Daily paper loss limit reached."
      : money(remaining) + " daily loss capacity remaining";

    $("tradeCount").textContent =
      `${count} / ${MAX_TRADES} trades recorded today`;

    $("limitStatus").textContent =
      locked ? "Daily limit reached" : "Within daily limit";

    $("recordBtn").disabled = locked || maxTrades;
    $("paperLoss").disabled = locked || maxTrades;

    $("recordBtn").textContent = locked
      ? "Daily limit reached"
      : maxTrades ? "3-trade limit reached" : "Record";

    $("todayLabel").textContent = today();

    renderHistory();
    renderAnalytics();
  }

  function renderAnalytics() {
    const count = trades.length;
    const winners = trades.filter(t => Number(t.pnl) > 0);
    const losers = trades.filter(t => Number(t.pnl) < 0);
    const grossProfit = winners.reduce((s,t) => s + Number(t.pnl), 0);
    const grossLoss = Math.abs(losers.reduce((s,t) => s + Number(t.pnl), 0));
    const net = grossProfit - grossLoss;
    const rate = count ? winners.length / count * 100 : 0;
    const put = (id, value, cls) => { const el = $(id); if (el) { el.textContent = value; if (cls) el.className = cls; } };
    put("allTrades", String(count));
    put("winRate", rate.toFixed(1) + "%");
    put("netPnl", (net < 0 ? "−" : net > 0 ? "+" : "") + money(net), net < 0 ? "negative" : net > 0 ? "positive" : "");
    put("grossProfit", "+" + money(grossProfit), "positive");
    put("grossLoss", "−" + money(grossLoss), "negative");
    put("profitFactor", grossLoss ? (grossProfit / grossLoss).toFixed(2) : grossProfit ? "∞" : "—");
    renderDailyReports();
  }

  function dailyRows() {
    return [...new Set(trades.map(t => t.date))].sort().reverse().map(date => {
      const day = trades.filter(t => t.date === date);
      const wins = day.filter(t => Number(t.pnl) > 0);
      const profit = wins.reduce((s,t) => s + Number(t.pnl), 0);
      const loss = Math.abs(day.filter(t => Number(t.pnl) < 0).reduce((s,t) => s + Number(t.pnl), 0));
      return {date, count:day.length, wins:wins.length, rate:day.length ? wins.length/day.length*100 : 0, profit, loss, net:profit-loss};
    });
  }

  function renderDailyReports() {
    const body = $("dailyReports"); if (!body) return;
    body.replaceChildren();
    const rows = dailyRows();
    if (!rows.length) { const tr=document.createElement("tr"), td=document.createElement("td"); td.colSpan=6; td.textContent="No report data yet."; tr.append(td); body.append(tr); return; }
    rows.forEach(r => {
      const tr=document.createElement("tr");
      [r.date,String(r.count),r.rate.toFixed(1)+"%",money(r.profit),money(r.loss),(r.net<0?"−":r.net>0?"+":"")+money(r.net)].forEach((v,i)=>{
        const td=document.createElement("td"); td.textContent=v;
        if(i===5) td.className=r.net<0?"negative":r.net>0?"positive":"";
        tr.append(td);
      });
      body.append(tr);
    });
  }

  function renderHistory() {
    const list = $("historyList");
    list.replaceChildren();

    const sorted = [...trades].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    $("historyCount").textContent =
      sorted.length + " entries";

    if (!sorted.length) {
      list.textContent = "No paper trades recorded yet.";
      return;
    }

    sorted.forEach(trade => {
      const row = document.createElement("div");
      row.className = "trade";

      const info = document.createElement("span");
      const detail = [trade.symbol, trade.side, trade.quantity ? "Qty " + trade.quantity : ""].filter(Boolean).join(" · ");
      info.textContent =
        trade.date + " · " +
        new Date(trade.createdAt).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: TIMEZONE
        }) + (detail ? " · " + detail : "");

      const amount = document.createElement("b");
      amount.textContent =
        (trade.pnl < 0 ? "−" : "+") + money(trade.pnl);
      amount.className = trade.pnl < 0 ? "red" : "green";

      const edit = document.createElement("button");
      edit.textContent = "Edit";
      edit.onclick = () => editTrade(trade.id);

      const del = document.createElement("button");
      del.textContent = "Delete";
      del.className = "secondary";
      del.onclick = () => deleteTrade(trade.id);

      row.append(info, amount, edit, del);
      list.append(row);
    });
  }

  function recordTrade() {
    const field = $("paperLoss");
    const raw = field.value.trim();
    const value = Number(raw);

    if (!raw || !Number.isFinite(value) || value === 0) {
      alert("Enter a valid non-zero P&L.");
      return;
    }

    if (todaysTrades().length >= MAX_TRADES) {
      alert("Maximum 3 trades per day.");
      return;
    }

    if (!canAccept(value)) {
      alert(
        "Trade rejected!\nDaily loss limit: ₹500\n" +
        "Remaining capacity: " +
        money(Math.max(0, DAILY_LIMIT - totalLoss()))
      );
      return;
    }

    const plannedRisk = Number($("tradeRisk")?.value || 150);
    if (!Number.isFinite(plannedRisk) || plannedRisk < 0 || plannedRisk > 150) {
      alert("Planned risk must be between ₹0 and ₹150."); return;
    }
    const optionalNumber = id => {
      const raw = $(id)?.value.trim() || "";
      if (!raw) return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? n : null;
    };
    trades.push({
      id: newId(), date: today(), pnl: Math.round(value * 100) / 100,
      symbol: $("tradeSymbol")?.value.trim().slice(0,40) || "",
      side: $("tradeSide")?.value || "",
      entry: optionalNumber("tradeEntry"), exit: optionalNumber("tradeExit"),
      quantity: optionalNumber("tradeQty"), plannedRisk: Math.round(plannedRisk * 100) / 100,
      createdAt: new Date().toISOString()
    });

    if (!save()) {
      trades.pop();
      return;
    }

    field.value = "";
    ["tradeSymbol","tradeEntry","tradeExit","tradeQty"].forEach(id => { if ($(id)) $(id).value = ""; });
    if ($("tradeSide")) $("tradeSide").value = "";
    if ($("tradeRisk")) $("tradeRisk").value = "150";
    render();
  }

  function editTrade(id) {
    const trade = trades.find(t => t.id === id);
    if (!trade) return;

    const answer = prompt(
      "Enter corrected P&L in ₹:",
      String(trade.pnl)
    );

    if (answer === null) return;

    const value = Number(answer.trim());

    if (!Number.isFinite(value) || value === 0) {
      alert("Enter a valid non-zero amount.");
      return;
    }

    const old = trade.pnl;
    trade.pnl = Math.round(value * 100) / 100;

    if (trade.date === today() &&
        !canAccept(trade.pnl, trade.id)) {
      trade.pnl = old;
      alert("Edit rejected: daily loss limit exceeded.");
      return;
    }

    if (!save()) trade.pnl = old;

    render();
  }

  function deleteTrade(id) {
    const index = trades.findIndex(t => t.id === id);
    if (index < 0) return;

    if (!confirm("Delete this paper-trade entry?")) return;

    const removed = trades.splice(index, 1)[0];

    if (!save()) trades.splice(index, 0, removed);

    render();
  }

  // Optional legacy paper/notification controls are not present in the
  // V10.6.6 live dashboard HTML. Guard them so missing elements cannot
  // abort startup and prevent the live dashboard/Kite handlers from binding.
  const recordBtn = $("recordBtn");
  if (recordBtn) {
    recordBtn.addEventListener("click", recordTrade);
  }

  const paperLoss = $("paperLoss");
  if (paperLoss) {
    paperLoss.addEventListener("keydown", e => {
      if (e.key === "Enter") recordTrade();
    });
  }

  const resetBtn = $("resetBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (!confirm("Delete all today's entries?")) return;

      const old = trades;
      trades = trades.filter(t => t.date !== today());

      if (!save()) trades = old;

      render();
    });
  }

  const notifyBtn = $("notifyBtn");
  if (notifyBtn) {
    notifyBtn.addEventListener("click", async () => {
      const notifyStatus = $("notifyStatus");
      if (!("Notification" in window)) {
        if (notifyStatus) notifyStatus.textContent = "Notifications not supported.";
        return;
      }

      const permission = await Notification.requestPermission();

      if (notifyStatus) {
        notifyStatus.textContent =
          permission === "granted"
            ? "Permission granted. Live push alerts are not connected."
            : "Permission: " + permission;
      }

      if (permission === "granted") {
        new Notification("AI Trading Assistant", {
          body: "Demo notifications enabled."
        });
      }
    });
  }

  function isNseSessionWindow(now = new Date()) {
    const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(
      new Intl.DateTimeFormat("en-US", { timeZone: TIMEZONE, weekday: "short" }).format(now)
    );
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(now).split(":").map(Number);
    const minutes = parts[0] * 60 + parts[1];
    return weekday && minutes >= 555 && minutes < 930;
  }

  function updateMarket() {
    const inWindow = isNseSessionWindow();
    const status = latestOptionSnapshot.exchangeStatus;
    const labels = {
      LIVE: "LIVE · exchange quote timestamp recent",
      DELAYED: "DELAYED · exchange quote timestamp old",
      CLOSED: "MARKET CLOSED · outside NSE session window",
      UNKNOWN: inWindow ? "SESSION WINDOW · awaiting exchange timestamp" : "MARKET CLOSED · outside NSE session window"
    };
    if ($("marketStatus")) $("marketStatus").textContent = labels[status] || labels.UNKNOWN;
  }


  // Zerodha integration is deliberately backend-mediated. Browser never receives Kite API secret/access token.
  const KITE_SETTINGS_KEY = "aiOptionsKiteReadOnlySettingsV8";
  function readKiteSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(KITE_SETTINGS_KEY) || "{}");
      return { backend: saved.backend || "https://ai-trading-backend.ekailaskeshavpatil.workers.dev", apiKey: saved.apiKey || "" };
    } catch {
      return { backend: "https://ai-trading-backend.ekailaskeshavpatil.workers.dev", apiKey: "" };
    }
  }
  function setKiteMessage(message) { if ($("kiteMessage")) $("kiteMessage").textContent = message; }
  function validBackendUrl(value) {
    try {
      const u = new URL(value);
      return u.protocol === "https:" || ["localhost","127.0.0.1"].includes(u.hostname);
    } catch { return false; }
  }
  function saveKiteSettings() {
    const backend = $("kiteBackend").value.trim().replace(/\/+$/, "");
    const apiKey = $("kiteApiKey").value.trim();
    if (!validBackendUrl(backend)) { setKiteMessage("Enter a valid HTTPS backend URL (localhost is allowed for development)."); return null; }
    if (!apiKey || apiKey.length > 128) { setKiteMessage("Enter your Kite API key. Do not enter your API secret or access token."); return null; }
    const settings = {backend, apiKey};
    localStorage.setItem(KITE_SETTINGS_KEY, JSON.stringify(settings));
    return settings;
  }

  async function readBackendJson(response, endpointLabel) {
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    const raw = await response.text();
    if (!contentType.includes("application/json")) {
      const preview = raw.replace(/\s+/g, " ").slice(0, 120);
      throw new Error(endpointLabel + " returned non-JSON content (HTTP " + response.status + "). Check Worker route/deployment. Response starts: " + preview);
    }
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error(endpointLabel + " returned invalid JSON (HTTP " + response.status + ")."); }
    if (!response.ok) throw new Error(data.error || (endpointLabel + " returned HTTP " + response.status));
    return data;
  }

  async function checkKiteConnection() {
    const settings = saveKiteSettings();
    if (!settings) return;
    setKiteMessage("Checking secure backend session…");
    try {
      const sessionId = sessionStorage.getItem("aiOptionsKiteSessionV8") || "";
      const headers = { "Accept": "application/json" };
      if (sessionId) headers.Authorization = "Bearer " + sessionId;
      const response = await fetch(settings.backend + "/api/zerodha/summary", {
        method: "GET", credentials: "omit", headers
      });
      const data = await readBackendJson(response, "/api/zerodha/summary");
      if (!data.connected) {
        $("zerodhaStatus").textContent = "Not connected";
        setKiteMessage("Backend is reachable, but no authenticated Kite session was found. Select Connect read-only.");
        $("kiteReadings").hidden = true; return;
      }
      $("zerodhaStatus").textContent = "Connected · read-only";
      const profile = data.profile || {};
      const holdings = Array.isArray(data.holdings) ? data.holdings.length : Number(data.holdings_count || 0);
      const positionData = data.positions || {};
      const netPositions = Array.isArray(positionData.net) ? positionData.net : [];
      const dayPositions = Array.isArray(positionData.day) ? positionData.day : [];
      const equity = data.margins?.equity || {};
      const available = equity.available || {};
      const utilised = equity.utilised || {};
      $("kiteReadings").hidden = false;
      $("kiteReadings").innerHTML = "<strong>Account:</strong> " + escapeHtml(profile.user_name || profile.user_id || "Verified") +
        "<br><strong>Available cash:</strong> ₹" + fmtMoney(available.cash ?? available.live_balance ?? null) +
        " &nbsp; <strong>Net:</strong> ₹" + fmtMoney(available.live_balance ?? null) +
        "<br><strong>Holdings:</strong> " + holdings + " &nbsp; <strong>Net positions:</strong> " + netPositions.length +
        " &nbsp; <strong>Day positions:</strong> " + dayPositions.length +
        "<br><strong>Utilised margin:</strong> ₹" + fmtMoney(utilised.debits ?? null);
      setKiteMessage("Read-only account summary retrieved. No orders or account changes were requested.");
    } catch (error) {
      $("zerodhaStatus").textContent = "Connection unavailable";
      $("kiteReadings").hidden = true;
      setKiteMessage("Could not reach the backend: " + error.message + ". Check your backend URL, CORS and session configuration.");
    }
  }
  function fmtMoney(value) { return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? Number(value).toLocaleString("en-IN", {minimumFractionDigits:2, maximumFractionDigits:2}) : "Not reported"; }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  let optionQuotesBusy = false;
  async function refreshOptionQuotes() {
    if (optionQuotesBusy) return;
    const settings = readKiteSettings();
    const sessionId = sessionStorage.getItem("aiOptionsKiteSessionV8") || "";
    if (!sessionId) { $("optionChainStatus").textContent = "Connect Zerodha first to retrieve option quotes."; return; }
    optionQuotesBusy = true;
    $("optionChainStatus").textContent = "Fetching NIFTY option quotes from Kite…";
    try {
      const response = await fetch(settings.backend + "/api/zerodha/market", {
        method: "GET", credentials: "omit",
        headers: {"Accept":"application/json", "Authorization":"Bearer " + sessionId},
        cache:"no-store"
      });
      const data = await readBackendJson(response, "/api/zerodha/market");
      latestChainData = Array.isArray(data.chain) ? data.chain : [];
      latestChainMeta = { spot: data.spot ?? null, expiry: data.expiry ?? null, atmStrike: data.atmStrike ?? null, fetchedAt: data.fetchedAt ?? null, pcr: null };
      $("niftySpot").textContent = "₹" + fmtMoney(data.spot);
      $("niftyMarketTime").textContent = "Snapshot: " + new Date(data.fetchedAt).toLocaleTimeString("en-IN");
      $("optionExpiry").textContent = "Expiry " + data.expiry + " · ATM " + data.atmStrike;

      const map = new Map();
      (data.chain || []).forEach(q => { const row = map.get(q.strike) || {strike:q.strike}; row[q.type] = q; map.set(q.strike,row); });
      const rows = [...map.values()].sort((a,b) => Number(a.strike)-Number(b.strike));
      const sessionWindow = isNseSessionWindow();
      const baselineKey = "aiOptionsOiBaselineV97:" + today() + ":" + String(data.expiry || "");
      let previous = {};
      if (sessionWindow) {
        try { previous = JSON.parse(localStorage.getItem(baselineKey) || "{}"); } catch (_) { previous = {}; }
      }
      const hasSessionBaseline = sessionWindow && Object.keys(previous).some(k => k !== "pcr");
      let totalCeOi = 0, totalPeOi = 0, totalCeVol = 0, totalPeVol = 0;
      let ceOiDeltaTotal = 0, peOiDeltaTotal = 0, ceDeltaCount = 0, peDeltaCount = 0;
      const rowReadings = {};
      const next = {};
      const n = value => value == null || value === "" ? null : (Number.isFinite(Number(value)) ? Number(value) : null);
      const fmtInt = value => value == null ? "—" : Math.round(value).toLocaleString("en-IN");
      const fmtDelta = value => value == null ? "—" : (value > 0 ? "+" : "") + Math.round(value).toLocaleString("en-IN");
      const fmtPct = value => value == null ? "—" : (value > 0 ? "+" : "") + value.toFixed(2) + "%";
      const ageMs = Date.now() - new Date(data.fetchedAt).getTime();
      const fresh = Number.isFinite(ageMs) && ageMs >= -60000 && ageMs <= 180000;
      const parseExchangeTimestamp = value => {
        if (value == null || value === "") return NaN;
        let parsed;
        if (typeof value === "number" || (typeof value === "string" && /^\\d+(\\.\\d+)?$/.test(String(value).trim()))) {
          const raw = Number(value);
          if (!Number.isFinite(raw) || raw <= 0) return NaN;
          parsed = raw < 1e12 ? raw * 1000 : raw;
        } else {
          const rawText = String(value).trim();
          const hasTimezone = /(?:Z|[+-]\\d{2}:?\\d{2})$/i.test(rawText);
          parsed = Date.parse(hasTimezone ? rawText : rawText.replace(" ", "T") + "+05:30");
        }
        // Reject epoch/default placeholders; populated 1970 timestamps are not valid market data.
        return Number.isFinite(parsed) && parsed >= Date.UTC(2000, 0, 1) ? parsed : NaN;
      };
      const nowMs = Date.now();
      const quoteTimestampValues = (data.chain || []).map(q => q.exchangeTimestamp);
      const validQuoteTimes = quoteTimestampValues.map(parseExchangeTimestamp)
        .filter(t => Number.isFinite(t) && t <= nowMs + 60000);
      const quoteTimestampCount = quoteTimestampValues.length;
      const quoteTimestampCoverage = quoteTimestampCount ? validQuoteTimes.length / quoteTimestampCount : 0;
      const staleQuoteCount = validQuoteTimes.filter(t => nowMs - t > 180000).length;
      const newestQuoteTime = validQuoteTimes.length ? Math.max(...validQuoteTimes) : NaN;
      const oldestQuoteTime = validQuoteTimes.length ? Math.min(...validQuoteTimes) : NaN;
      const exchangeTime = parseExchangeTimestamp(data.exchangeDataTimestamp);
      const exchangeAgeMs = nowMs - exchangeTime;
      const exchangeTimestampValid = Number.isFinite(exchangeAgeMs) && exchangeAgeMs >= -60000;
      const aggregateTimestampFresh = exchangeTimestampValid && exchangeAgeMs <= 180000;
      const quoteCoverageGood = quoteTimestampCoverage >= 0.8;
      const quoteFreshnessGood = quoteCoverageGood && staleQuoteCount === 0 && validQuoteTimes.length > 0;
      const exchangeStatus = !sessionWindow ? "CLOSED" :
        (!aggregateTimestampFresh || !quoteCoverageGood ? "UNKNOWN" :
          (!quoteFreshnessGood ? "DELAYED" : "LIVE"));
      let changed = false;
      $("optionChainBody").innerHTML = rows.map(r => {
        const ceOi = n(r.CE?.oi), peOi = n(r.PE?.oi);
        // Volume is intentionally disabled until Kite's unusually large raw values are verified.
        const ceVol = null, peVol = null;
        const ceLtp = n(r.CE?.ltp), peLtp = n(r.PE?.ltp);
        const key = String(r.strike);
        const prev = previous[key] || {};
        const cePrev = n(prev.CE), pePrev = n(prev.PE);
        const ceDelta = !hasSessionBaseline || ceOi == null || cePrev == null ? null : ceOi-cePrev;
        const peDelta = !hasSessionBaseline || peOi == null || pePrev == null ? null : peOi-pePrev;
        const cePremiumBefore = n(prev.CEltp), pePremiumBefore = n(prev.PEltp);
        rowReadings[key] = {
          ceDelta, peDelta, cePremiumBefore, pePremiumBefore,
          cePremiumChange: ceLtp != null && cePremiumBefore != null ? ceLtp-cePremiumBefore : null,
          pePremiumChange: peLtp != null && pePremiumBefore != null ? peLtp-pePremiumBefore : null
        };
        if (ceOi != null) totalCeOi += ceOi;
        if (peOi != null) totalPeOi += peOi;
        if (ceVol != null) totalCeVol += ceVol;
        if (peVol != null) totalPeVol += peVol;
        if (ceDelta != null) { ceOiDeltaTotal += ceDelta; ceDeltaCount++; }
        if (peDelta != null) { peOiDeltaTotal += peDelta; peDeltaCount++; }
        const ceVolNow = ceVol, peVolNow = peVol;
        if (hasSessionBaseline && sessionWindow && (
            ceOi !== cePrev || peOi !== pePrev ||
            (ceLtp != null && n(prev.CEltp) != null && ceLtp !== n(prev.CEltp)) ||
            (peLtp != null && n(prev.PEltp) != null && peLtp !== n(prev.PEltp)) ||
            false
          )) changed = true;
        next[key] = {CE:ceOi,PE:peOi,CEltp:ceLtp,PEltp:peLtp};
        return `<tr><td>${ceLtp == null ? "—" : fmtMoney(ceLtp)}</td><td>${fmtInt(ceVol)}</td><td>${fmtInt(ceOi)}</td><td>${fmtDelta(ceDelta)}</td><th>${r.strike}</th><td>${fmtDelta(peDelta)}</td><td>${fmtInt(peOi)}</td><td>${fmtInt(peVol)}</td><td>${peLtp == null ? "—" : fmtMoney(peLtp)}</td></tr>`;
      }).join("") || `<tr><td colspan="9">No option quotes returned.</td></tr>`;
      const pcr = totalCeOi > 0 ? totalPeOi/totalCeOi : null;
      latestChainMeta.pcr = pcr;
      const prevPCR = Number(previous.pcr);
      const pcrDelta = hasSessionBaseline && Number.isFinite(prevPCR) && pcr != null ? pcr-prevPCR : null;
      const maxCe = rows.reduce((a,b) => n(b.CE?.oi) > n(a?.CE?.oi) ? b : a, null);
      const maxPe = rows.reduce((a,b) => n(b.PE?.oi) > n(a?.PE?.oi) ? b : a, null);
      const ceWall = maxCe ? maxCe.strike : "—", peWall = maxPe ? maxPe.strike : "—";
      const ceWallLtpChange = maxCe && n(previous[String(maxCe.strike)]?.CEltp) != null && n(maxCe.CE?.ltp) != null ? n(maxCe.CE.ltp)-n(previous[String(maxCe.strike)].CEltp) : null;
      const peWallLtpChange = maxPe && n(previous[String(maxPe.strike)]?.PEltp) != null && n(maxPe.PE?.ltp) != null ? n(maxPe.PE.ltp)-n(previous[String(maxPe.strike)].PEltp) : null;
      const oiRead = ceDeltaCount && peDeltaCount ? `Snapshot ΔOI totals: CE ${fmtDelta(ceOiDeltaTotal)} · PE ${fmtDelta(peOiDeltaTotal)}` : "Snapshot ΔOI baseline saved; refresh again to compare.";
      const pcrRead = pcr == null ? "PCR unavailable" : `PCR ${pcr.toFixed(2)}${pcrDelta == null ? "" : ` (${pcrDelta>0?"+":""}${pcrDelta.toFixed(3)} vs previous)`}`;
      const classify = (oiDelta, premiumNow, premiumBefore) => {
        if (oiDelta == null || premiumNow == null || premiumBefore == null || oiDelta === 0 || premiumNow === premiumBefore) return "Unclear / no change";
        if (oiDelta > 0 && premiumNow > premiumBefore) return "Long buildup (OI↑, premium↑)";
        if (oiDelta > 0 && premiumNow < premiumBefore) return "Short buildup (OI↑, premium↓)";
        if (oiDelta < 0 && premiumNow > premiumBefore) return "Short covering (OI↓, premium↑)";
        if (oiDelta < 0 && premiumNow < premiumBefore) return "Long unwinding (OI↓, premium↓)";
        return "Unclear";
      };
      const ceReading = maxCe ? rowReadings[String(maxCe.strike)] : null;
      const peReading = maxPe ? rowReadings[String(maxPe.strike)] : null;
      const ceClass = ceReading ? classify(ceReading.ceDelta, n(maxCe.CE?.ltp), ceReading.cePremiumBefore) : "Unavailable";
      const peClass = peReading ? classify(peReading.peDelta, n(maxPe.PE?.ltp), peReading.pePremiumBefore) : "Unavailable";
      const signedPremium = value => value == null ? "unavailable" : (value > 0 ? "+" : "") + value.toFixed(2);
      const ceDiagnostic = maxCe && ceReading ? `CE ${maxCe.strike}: ΔOI ${fmtDelta(ceReading.ceDelta)}, premium change ${signedPremium(ceReading.cePremiumChange)}` : "CE diagnostic unavailable";
      const peDiagnostic = maxPe && peReading ? `PE ${maxPe.strike}: ΔOI ${fmtDelta(peReading.peDelta)}, premium change ${signedPremium(peReading.pePremiumChange)}` : "PE diagnostic unavailable";
      const dailyOi = "Exchange-reported daily Change in OI: unavailable from this quote response";
      latestOptionSnapshot = { received: true, fresh, changed, fetchedAt: data.fetchedAt, sessionWindow, exchangeStatus, exchangeAgeMs };
      updateMarket();
      const ageText = Number.isFinite(ageMs) && ageMs >= 0 ? Math.floor(ageMs / 1000) + " sec old" : "timestamp unavailable";
      const exchangeAgeText = exchangeTimestampValid
        ? new Date(exchangeTime).toLocaleString("en-IN", { timeZone: TIMEZONE, dateStyle: "medium", timeStyle: "medium" }) +
          " IST · " + Math.max(0, Math.floor(exchangeAgeMs / 1000)) + " sec age"
        : "not supplied / invalid from Kite";
      const quoteQualityRead = `Quote timestamp coverage: ${validQuoteTimes.length}/${quoteTimestampCount} (${(quoteTimestampCoverage*100).toFixed(0)}%) · stale quotes (>180 sec): ${staleQuoteCount}`;
      const quoteAgeRead = validQuoteTimes.length
        ? `Oldest quote age: ${Math.max(0, Math.floor((nowMs-oldestQuoteTime)/1000))} sec · newest quote age: ${Math.max(0, Math.floor((nowMs-newestQuoteTime)/1000))} sec`
        : "Per-contract exchange timestamps: unavailable";
      const activityRead = !sessionWindow ? "Signal gate: BLOCKED — outside NSE session window" :
        (!hasSessionBaseline ? "Signal gate: BLOCKED — first in-session snapshot; waiting for a second snapshot" :
        (!quoteCoverageGood ? "Signal gate: BLOCKED — insufficient per-contract timestamp coverage" :
        (!quoteFreshnessGood ? "Signal gate: BLOCKED — one or more option quotes are stale" :
        (exchangeStatus !== "LIVE" ? `Signal gate: BLOCKED — exchange data ${exchangeStatus.toLowerCase()}` :
        (!fresh ? "Signal gate: BLOCKED — API response timestamp is stale" :
        (!changed ? "Signal gate: BLOCKED — no material change from previous snapshot" :
        "Signal gate: quote snapshot changed; other confirmations still required"))))));
      if ($("optionChainMetrics")) $("optionChainMetrics").innerHTML =
        `<strong>NIFTY displayed-chain analytics (only strikes shown below)</strong><br>${pcrRead}<br>Total CE OI: ${fmtInt(totalCeOi)} · Total PE OI: ${fmtInt(totalPeOi)}<br>Volume: DISABLED — raw Kite volume values require validation<br>Potential resistance OI concentration: ${ceWall} · Potential support OI concentration: ${peWall}<br>Largest CE OI strike read: ${ceClass}<br>${ceDiagnostic}<br>Largest PE OI strike read: ${peClass}<br>${peDiagnostic}<br>${oiRead}<br>${dailyOi}<br>API response: ${fresh ? "recent" : "stale / invalid"} · ${ageText}<br>Oldest NIFTY displayed-chain exchange timestamp (displayed strikes ±₹250; conservative aggregate): ${exchangeAgeText}<br>Timestamp source: ${escapeHtml(data.exchangeDataTimestampSource||"Kite exchange timestamp / last-trade fallback")}. Automatic-market PCR uses a wider ATM ±₹500 strike set, so its PCR and quote-age aggregate are not directly comparable with this panel.<br>${quoteQualityRead}<br>${quoteAgeRead}<br>Quote quality status: ${exchangeStatus}<br>Snapshot activity: ${changed ? "Changed" : "Unchanged / baseline only"}<br>OI comparison: ${!sessionWindow ? "Overnight comparison suppressed" : (!hasSessionBaseline ? "First snapshot today — baseline initialized" : "Same-session baseline")}<br><strong>${activityRead}</strong><br><small>OI concentrations are not guaranteed support/resistance. Build-up labels compare OI and premium across refreshes only; they are not exchange-reported daily classifications.</small>`;
      next.pcr = pcr;
      if (sessionWindow) localStorage.setItem(baselineKey, JSON.stringify(next));
      $("optionChainStatus").textContent = "Kite quote snapshot received at " + new Date(data.fetchedAt).toLocaleTimeString("en-IN") +
        (fresh ? ". API response " + ageText + "." : ". Warning: API response may be stale.") +
        " Exchange data: " + exchangeStatus + ". " + quoteQualityRead + ". " + quoteAgeRead + "." +
        (!sessionWindow ? " Outside session: reference snapshot only; no intraday activity classification." :
          (!hasSessionBaseline ? " First in-session snapshot: baseline initialized." :
            (changed ? " Market fields changed since the previous in-session snapshot." : " No material market-field change detected."))) +
        " Volume is disabled pending raw-data validation. ΔOI is same-session consecutive-refresh change only.";
    } catch (error) { $("optionChainStatus").textContent = "Could not load option quotes: " + error.message; }
    finally { optionQuotesBusy = false; }
  }

  function connectKite() {
    const settings = saveKiteSettings();
    if (!settings) return;
    // Backend creates the Kite login URL and owns request_token/API-secret exchange.
    const url = settings.backend + "/auth/zerodha/login?api_key=" + encodeURIComponent(settings.apiKey) + "&mode=read_only";
    window.location.assign(url);
  }


  async function loadHistoricalReplayDefaults() {
    const dateInput = $("replayDate"), expiryInput = $("replayExpiry");
    const status = $("historicalReplayStatus");
    const sessionId = sessionStorage.getItem("aiOptionsKiteSessionV8") || "";
    const settings = readKiteSettings();
    if (!sessionId || !settings?.backend || !dateInput || !expiryInput) return;
    try {
      const response = await fetch(settings.backend + "/api/zerodha/historical-replay/defaults", {
        method:"GET", credentials:"omit", cache:"no-store",
        headers:{Accept:"application/json",Authorization:"Bearer "+sessionId}
      });
      const data = await readBackendJson(response,"/api/zerodha/historical-replay/defaults");
      if (!data.marketDate || !data.expiry) throw new Error("Worker did not return valid replay defaults.");
      dateInput.value = data.marketDate;
      expiryInput.value = data.expiry;
      if (status) status.textContent = `Defaults loaded from Kite: latest completed NIFTY session ${data.marketDate}; nearest currently listed expiry on or after that date ${data.expiry}. You can change either field manually.`;
    } catch (error) {
      if (status) status.textContent = `Could not auto-load historical replay defaults: ${error.message}. You can still select the market date and expiry manually.`;
    }
  }

  async function runHistoricalReplay() {
    const status = $("historicalReplayStatus"), summary = $("historicalReplaySummary"), body = $("historicalReplayBody");
    const sessionId = sessionStorage.getItem("aiOptionsKiteSessionV8") || "";
    if (!sessionId) { if(status) status.textContent = "Connect Zerodha read-only first. No historical data requested."; return; }
    const date = $("replayDate")?.value || "", expiry = $("replayExpiry")?.value || "";
    if (!date || !expiry || expiry < date) { if(status) status.textContent = "Choose a market date and an expiry on or after that date."; return; }
    const settings = readKiteSettings();
    if (!settings?.backend) { if(status) status.textContent = "Secure Cloudflare Worker URL is missing."; return; }
    const button = $("runHistoricalReplayBtn");
    if (button) { button.disabled = true; button.textContent = "Loading historical candles…"; }
    if (status) status.textContent = "Fetching NIFTY and ten option-contract 5-minute histories from Kite. This may take a little time…";
    if (summary) summary.hidden = true;
    try {
      const url = settings.backend + "/api/zerodha/historical-replay?date=" + encodeURIComponent(date) + "&expiry=" + encodeURIComponent(expiry);
      const response = await fetch(url,{method:"GET",credentials:"omit",cache:"no-store",headers:{Accept:"application/json",Authorization:"Bearer "+sessionId}});
      const data = await readBackendJson(response,"/api/zerodha/historical-replay");
      const rows = Array.isArray(data.rows) ? data.rows : [];
      const ceSetups = rows.filter(r=>r.cePriceSetup).length, peSetups = rows.filter(r=>r.pePriceSetup).length;
      const ceQualified = rows.filter(r=>r.ceQualified).length, peQualified = rows.filter(r=>r.peQualified).length;
      const ceFailed = rows.filter(r=>r.ceQualified && r.outcomes?.[3]?.ce && r.outcomes[3].ce.directionalPoints <= 0).length;
      const peFailed = rows.filter(r=>r.peQualified && r.outcomes?.[3]?.pe && r.outcomes[3].pe.directionalPoints <= 0).length;
      const outcomeRows = rows.filter(r=>r.ceQualified || r.peQualified);
      const completedCe = outcomeRows.filter(r=>r.ceQualified && r.outcomes?.[3]?.ce);
      const completedPe = outcomeRows.filter(r=>r.peQualified && r.outcomes?.[3]?.pe);
      const cePositive = completedCe.filter(r=>r.outcomes[3].ce.directionalPoints > 0).length;
      const pePositive = completedPe.filter(r=>r.outcomes[3].pe.directionalPoints > 0).length;
      const horizonStats = [3,6,12].map(h=>{
        const ce=rows.filter(r=>r.ceQualified&&r.outcomes?.[h]?.ce);
        const pe=rows.filter(r=>r.peQualified&&r.outcomes?.[h]?.pe);
        return `${h} candles: CE ${ce.filter(r=>r.outcomes[h].ce.directionalPoints>0).length}/${ce.length} positive · PE ${pe.filter(r=>r.outcomes[h].pe.directionalPoints>0).length}/${pe.length} positive`;
      }).join(" · ");
      const fmt = v => v == null || !Number.isFinite(Number(v)) ? "—" : Number(v).toLocaleString("en-IN",{maximumFractionDigits:2});
      const signed = v => v == null ? "—" : (Number(v)>0?"+":"")+Number(v).toLocaleString("en-IN",{maximumFractionDigits:0});
      if (summary) {
        summary.hidden = false;
        summary.innerHTML = `<strong>Replay loaded: ${escapeHtml(data.date)} · expiry ${escapeHtml(data.expiry)}</strong><br>Underlying candles: ${fmt(data.underlyingCount)} · option contracts: ${fmt(data.contractCount)} · first-candle ATM: ${fmt(data.atmReference)}<br>CE price setups: ${ceSetups} (${ceQualified} with ≥3/5 premium breadth) · PE price setups: ${peSetups} (${peQualified} with ≥3/5 breadth)<br>3-candle directional follow-through: CE ${cePositive}/${completedCe.length} · PE ${pePositive}/${completedPe.length} · Negative 3-candle follow-through: CE ${ceFailed} · PE ${peFailed}<br>Forward outcomes: ${horizonStats}<br><strong>CE contracts:</strong> ${data.ce.map(x=>escapeHtml(x.symbol)).join(", ")}<br><strong>PE contracts:</strong> ${data.pe.map(x=>escapeHtml(x.symbol)).join(", ")}<br><strong>Limitations:</strong><ul>${(data.limitations||[]).map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul>`;
      }
      if (body) {
        body.replaceChildren();
        rows.forEach(r=>{
          const tr=document.createElement("tr");
          const time = r.timestamp ? new Date(r.timestamp).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:false}) : "—";
          const setup = r.cePriceSetup ? `CE ${r.ceSetupType}${r.ceQualified?" · VALIDATED":" · breadth wait"}` : r.pePriceSetup ? `PE ${r.peSetupType}${r.peQualified?" · VALIDATED":" · breadth wait"}` : "—";
          const ce3=r.outcomes?.[3]?.ce, pe3=r.outcomes?.[3]?.pe;
          const outcomeText = r.ceQualified ? (ce3?`CE ${ce3.directionalPoints>0?"+":""}${fmt(ce3.directionalPoints)} pts · ${ce3.premiumPct==null?"—":ce3.premiumPct.toFixed(2)+"%"}`:"CE pending") : r.peQualified ? (pe3?`PE ${pe3.directionalPoints>0?"+":""}${fmt(pe3.directionalPoints)} pts · ${pe3.premiumPct==null?"—":pe3.premiumPct.toFixed(2)+"%"}`:"PE pending") : "—";
          [time,fmt(r.spot),fmt(r.ema20),fmt(r.rsi14),
            r.ceContracts===5?`${r.cePremiumRising}/5`:"Partial",
            r.peContracts===5?`${r.pePremiumRising}/5`:"Partial",
            signed(r.ceOiDelta),signed(r.peOiDelta),setup,outcomeText].forEach(value=>{const td=document.createElement("td");td.textContent=value;tr.append(td);});
          body.append(tr);
        });
        if (!rows.length) body.innerHTML='<tr><td colspan="10">Kite returned no aligned replay rows.</td></tr>';
      }
      if (status) status.textContent = `Historical replay complete. ${rows.length} aligned 5-minute bars. Historical only; no live signal or order was generated.`;
    } catch (error) {
      if (status) status.textContent = "Historical replay failed: " + (error?.message || error) + ". Check Kite historical access, contract expiry availability and Worker deployment.";
      if (body) body.innerHTML='<tr><td colspan="9">Replay unavailable. No values have been inferred.</td></tr>';
    } finally {
      if (button) { button.disabled = false; button.textContent = "Run historical replay"; }
    }
  }

  function initKite() {
    // Cloudflare Worker returns the short-lived opaque session ID in the URL fragment.
    // Store it only in sessionStorage; never put the Kite access token in the browser.
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const returnedSession = fragment.get("kite_session");
    if (returnedSession && /^[a-f0-9]{64}$/i.test(returnedSession)) {
      sessionStorage.setItem("aiOptionsKiteSessionV8", returnedSession);
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const settings = readKiteSettings();
    if ($("kiteBackend")) $("kiteBackend").value = settings.backend || "";
    if ($("kiteApiKey")) $("kiteApiKey").value = settings.apiKey || "";
    $("kiteConnectBtn")?.addEventListener("click", connectKite);
    $("kiteCheckBtn")?.addEventListener("click", checkKiteConnection);
    $("refreshOptionsBtn")?.addEventListener("click", refreshOptionQuotes);
    $("runHistoricalReplayBtn")?.addEventListener("click", runHistoricalReplay);
    $("kiteDisconnectBtn")?.addEventListener("click", () => {
      localStorage.removeItem(KITE_SETTINGS_KEY);
      sessionStorage.removeItem("aiOptionsKiteSessionV8");
      $("kiteBackend").value = ""; $("kiteApiKey").value = "";
      $("zerodhaStatus").textContent = "Not connected"; $("kiteReadings").hidden = true;
      setKiteMessage("Local connection settings cleared. Revoke the session from your backend/Kite developer console if needed.");
    });
  }
  // V8 screenshot journal: IndexedDB keeps image blobs out of localStorage.
  function imageDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(IMAGE_DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("screenshots", { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function imageStore(action, value) {
    const db = await imageDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("screenshots", action === "getAll" ? "readonly" : "readwrite");
      const store = tx.objectStore("screenshots");
      const req = action === "getAll" ? store.getAll() : action === "put" ? store.put(value) : store.delete(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function renderImages() {
    const gallery = $("imageGallery");
    if (!gallery) return;
    gallery.replaceChildren();
    try {
      const items = (await imageStore("getAll")).sort((a,b) => b.createdAt-a.createdAt);
      $("imageCount").textContent = `${items.length} / ${MAX_IMAGES} images`;
      if (!items.length) { gallery.textContent = "No screenshots saved yet."; return; }
      for (const item of items) {
        const card = document.createElement("div"); card.className = "image-card";
        const img = document.createElement("img"); img.src = URL.createObjectURL(item.blob); img.alt = item.name;
        const meta = document.createElement("div"); meta.className = "image-meta";
        const name = document.createElement("span"); name.textContent = item.name;
        const del = document.createElement("button"); del.className = "secondary"; del.textContent = "Delete";
        del.onclick = async () => { if (confirm("Delete this screenshot?")) { await imageStore("delete", item.id); renderImages(); } };
        meta.append(name, del); card.append(img, meta); gallery.append(card);
      }
    } catch (e) { $("imageStatus").textContent = "Image storage unavailable: " + e.message; }
  }
  async function addImages(files) {
    try {
      const current = await imageStore("getAll"); let saved = 0;
      for (const file of Array.from(files || [])) {
        if (current.length + saved >= MAX_IMAGES) break;
        if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > MAX_IMAGE_BYTES) continue;
        await imageStore("put", { id: newId(), name: file.name, blob: file, createdAt: Date.now() }); saved++;
      }
      $("imageStatus").textContent = saved ? `${saved} screenshot(s) saved on this device.` : "No supported image saved. Check format, size (10 MB max) and 12-image limit.";
      await renderImages();
    } catch (e) { $("imageStatus").textContent = "Upload failed: " + e.message; }
    $("imageInput").value = "";
  }
  function downloadFile(blob, name) {
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportCsv() {
    const rows = [["date","symbol","side","entry","exit","quantity","planned_risk_inr","pnl_inr","created_at"], ...trades.map(t => [t.date,t.symbol||"",t.side||"",t.entry??"",t.exit??"",t.quantity??"",t.plannedRisk??150,t.pnl,t.createdAt])];
    const csv = rows.map(row => row.map(v => `"${String(v).replaceAll('"','""')}"`).join(",")).join("\r\n");
    downloadFile(new Blob([csv], {type:"text/csv;charset=utf-8"}), "ai-options-paper-trades-v8.csv");
  }
  function exportDailyCsv() {
    const rows = [["date","trades","wins","win_rate_pct","gross_profit_inr","gross_loss_inr","net_pnl_inr"],
      ...dailyRows().map(r => [r.date,r.count,r.wins,r.rate.toFixed(2),r.profit.toFixed(2),r.loss.toFixed(2),r.net.toFixed(2)])];
    const csv = rows.map(row => row.map(v => `"${String(v).replaceAll('"','""')}"`).join(",")).join("\r\n");
    downloadFile(new Blob([csv], {type:"text/csv;charset=utf-8"}), "ai-options-daily-reports-v8.csv");
  }

  function backupTrades() {
    downloadFile(new Blob([JSON.stringify({version:8,exportedAt:new Date().toISOString(),trades},null,2)], {type:"application/json"}), "ai-options-assistant-backup-v8.json");
  }
  async function restoreTrades(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.trades)) throw new Error("Invalid backup format");
      if (!confirm(`Replace current trade history with ${data.trades.length} entries?`)) return;
      const old = trades;
      trades = data.trades.filter(t => t && t.date && Number.isFinite(Number(t.pnl))).map(t => ({...t,id:String(t.id||newId()),date:String(t.date),pnl:Number(t.pnl),plannedRisk:Number(t.plannedRisk ?? 150),createdAt:t.createdAt||new Date().toISOString()}));
      if (!save()) trades = old;
      render();
    } catch(e) { alert("Restore failed: " + e.message); }
    $("restoreFile").value = "";
  }
  $("dailyCsvBtn")?.addEventListener("click", exportDailyCsv);
  $("imageInput")?.addEventListener("change", e => addImages(e.target.files));
  $("exportBtn")?.addEventListener("click", exportCsv);
  $("backupBtn")?.addEventListener("click", backupTrades);
  $("restoreFile")?.addEventListener("change", e => restoreTrades(e.target.files[0]));



  // V10: transparent, deterministic paper-only decision support.
  // External indicators are manually entered; the app does not claim to stream them.
  const V10_KEY = "aiOptionsAssistantV10Settings";
  const V10_DEFAULTS = { capital: 10000, riskPerTrade: 150, dailyLossLimit: 500, maxTrades: 3 };
  function v10ReadSettings() {
    try { return { ...V10_DEFAULTS, ...JSON.parse(localStorage.getItem(V10_KEY) || "{}") }; }
    catch { return { ...V10_DEFAULTS }; }
  }
  function v10SaveSettings(s) {
    localStorage.setItem(V10_KEY, JSON.stringify(s));
  }
  function v10Number(id) {
    const el = $(id); if (!el || el.value.trim() === "") return null;
    const n = Number(el.value); return Number.isFinite(n) ? n : null;
  }
  function v10Select(id, value) { const el = $(id); if (el) el.value = value; }
  function v10Panel() {
    if ($("v10Panel")) return;
    const host = $("optionChainMetrics")?.parentElement || $("optionChainStatus")?.parentElement || document.querySelector("main") || document.body;
    const panel = document.createElement("section");
    panel.id = "v10Panel";
    panel.className = "v10-panel";
    panel.innerHTML = `
      <style>
        #v10Panel{margin:18px 0;padding:18px;border:1px solid var(--border,#334155);border-radius:16px;background:var(--card,#101827);color:var(--text,#e5e7eb);font:inherit}
        #v10Panel *{box-sizing:border-box} #v10Panel h2{margin:0 0 6px;font-size:1.25rem}
        #v10Panel .v10-muted{opacity:.75;font-size:.88rem;line-height:1.45}
        #v10Panel .v10-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px;margin:12px 0}
        #v10Panel label{display:flex;flex-direction:column;gap:5px;font-size:.85rem}
        #v10Panel input,#v10Panel select{width:100%;min-height:40px;padding:8px 10px;border:1px solid #64748b;border-radius:8px;background:var(--input,#0b1220);color:inherit}
        #v10Panel button{padding:10px 14px;border:0;border-radius:9px;cursor:pointer;font-weight:650;background:#2563eb;color:white}
        #v10Panel button.secondary{background:#475569} #v10Panel .v10-card{padding:12px;border-radius:10px;background:rgba(127,127,127,.12);margin-top:10px}
        #v10Panel .v10-status{font-weight:700} #v10Panel .v10-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px}
        #v10Panel .v10-kpi{padding:10px;border-radius:9px;background:rgba(127,127,127,.10)}
        #v10Panel .v10-kpi small{display:block;opacity:.72} #v10Panel .v10-kpi strong{display:block;margin-top:4px}
      </style>
      <h2>AI Options Assistant · V10</h2>
      <div class="v10-muted">Deterministic decision support · Kite read-only · paper trading only. External indicators below are manual inputs, not live integrations.</div>
      <div class="v10-card"><div class="v10-kpis">
        <div class="v10-kpi"><small>Market data gate</small><strong id="v10DataGate">Waiting for Kite</strong></div>
        <div class="v10-kpi"><small>Exchange status</small><strong id="v10Exchange">Unknown</strong></div>
        <div class="v10-kpi"><small>Daily paper loss</small><strong id="v10DailyLoss">—</strong></div>
        <div class="v10-kpi"><small>Trades today</small><strong id="v10TradesToday">—</strong></div>
      </div></div>
      <h3>Market confirmation inputs</h3>
      <div class="v10-muted">Choose the observed direction from your external charts. Do not enter a direction unless confirmed on the source.</div>
      <div class="v10-grid">
        <label>StockMojo OI reading<select id="v10Oi"><option value="0">Neutral / unclear</option><option value="1">Bullish</option><option value="-1">Bearish</option></select></label>
        <label>TradingView EMA + VWAP<select id="v10Trend"><option value="0">Mixed / unclear</option><option value="1">Bullish</option><option value="-1">Bearish</option></select></label>
        <label>RSI 14<select id="v10Rsi"><option value="0">Neutral / unclear</option><option value="1">Bullish confirmation</option><option value="-1">Bearish confirmation</option></select></label>
        <label>GIFT NIFTY context<select id="v10Gift"><option value="0">Neutral / unavailable</option><option value="1">Positive</option><option value="-1">Negative</option></select></label>
        <label>Option-chain confirmation<select id="v10Chain"><option value="0">Unclear</option><option value="1">Bullish</option><option value="-1">Bearish</option></select></label>
      </div>
      <h3>Paper risk calculator</h3>
      <div class="v10-grid">
        <label>Option side<select id="v10Side"><option value="CE">CE</option><option value="PE">PE</option></select></label>
        <label>Option premium / entry ₹<input id="v10Entry" type="number" min="0.05" step="0.05" placeholder="Enter observed LTP"></label>
        <label>Stop distance (premium points)<input id="v10Stop" type="number" min="0.05" step="0.05" value="5"></label>
        <label>Risk per trade ₹<input id="v10Risk" type="number" min="1" step="1" value="150"></label>
        <label>Lot size / units per lot<input id="v10Lot" type="number" min="1" step="1" value="1"></label>
        <label>Capital ₹<input id="v10Capital" type="number" min="1" step="100" value="10000"></label>
      </div>
      <div class="v10-grid">
        <button id="v10Analyse">Analyse paper setup</button>
        <button id="v10Reset" class="secondary" type="button">Reset inputs</button>
      </div>
      <div class="v10-card" aria-live="polite" id="v10Result"><strong>Decision: NO TRADE</strong><br>Enter confirmed market inputs and refresh Kite quotes during NSE market hours.</div>
      <div class="v10-muted" style="margin-top:10px">Risk sizing uses premium stop distance × units. Estimated risk excludes slippage, brokerage, taxes and gaps. Quantity is rounded down to the selected lot size. No orders are sent to Zerodha.</div>`;
    host.append(panel);
    const settings = v10ReadSettings();
    $("v10Capital").value = String(settings.capital);
    $("v10Risk").value = String(settings.riskPerTrade);
    $("v10Analyse").addEventListener("click", v10Analyse);
    $("v10Reset").addEventListener("click", () => {
      ["v10Oi","v10Trend","v10Rsi","v10Gift","v10Chain"].forEach(id => v10Select(id,"0"));
      v10Select("v10Side","CE"); $("v10Entry").value=""; $("v10Stop").value="5";
      $("v10Risk").value=String(settings.riskPerTrade); $("v10Lot").value="1";
      $("v10Result").innerHTML="<strong>Decision: NO TRADE</strong><br>Inputs reset. Refresh Kite quotes and enter confirmed readings.";
    });
    ["v10Capital","v10Risk"].forEach(id => $(id).addEventListener("change", () => {
      const s = v10ReadSettings(); s.capital = Math.max(1, Number($("v10Capital").value)||V10_DEFAULTS.capital);
      s.riskPerTrade = Math.min(V10_DEFAULTS.riskPerTrade, Math.max(1, Number($("v10Risk").value)||V10_DEFAULTS.riskPerTrade));
      v10SaveSettings(s);
    }));
    v10UpdateStatus();
  }
  function v10UpdateStatus() {
    if (!$("v10Panel")) return;
    const inSession = isNseSessionWindow();
    const dataGood = latestOptionSnapshot.received && latestOptionSnapshot.sessionWindow &&
      latestOptionSnapshot.exchangeStatus === "LIVE" && latestOptionSnapshot.fresh &&
      latestOptionSnapshot.changed === true;
    const loss = totalLoss(), count = todaysTrades().length;
    $("v10DataGate").textContent = dataGood ? "Fresh · changed snapshot" : "BLOCKED / awaiting validation";
    $("v10Exchange").textContent = latestOptionSnapshot.exchangeStatus || "UNKNOWN";
    $("v10DailyLoss").textContent = money(loss) + " / " + money(DAILY_LIMIT);
    $("v10TradesToday").textContent = count + " / " + MAX_TRADES;
    if (!inSession) $("v10DataGate").textContent = "BLOCKED · market closed";
  }
  function v10Analyse() {
    const values = ["v10Oi","v10Trend","v10Rsi","v10Gift","v10Chain"].map(id => Number($(id).value||0));
    const score = values.reduce((a,b)=>a+b,0);
    const side = $("v10Side").value;
    const entry = v10Number("v10Entry"), stop = v10Number("v10Stop");
    const risk = Math.min(V10_DEFAULTS.riskPerTrade, v10Number("v10Risk") || 0);
    const capital = v10Number("v10Capital") || 0;
    const lot = Math.max(1, Math.floor(v10Number("v10Lot") || 1));
    const loss = totalLoss(), count = todaysTrades().length;
    const sessionOK = isNseSessionWindow() && latestOptionSnapshot.sessionWindow;
    const quoteOK = latestOptionSnapshot.received && latestOptionSnapshot.fresh &&
      latestOptionSnapshot.exchangeStatus === "LIVE" && latestOptionSnapshot.changed;
    const directional = side === "CE" ? score >= 3 && values[4] === 1 : score <= -3 && values[4] === -1;
    let reason = "Signals are mixed or insufficient; wait for clearer confirmation.";
    let decision = "NO TRADE";
    if (!sessionOK) reason = "NSE regular session is closed. Intraday decision is blocked.";
    else if (!quoteOK) reason = "Kite quote quality gate has not passed: require fresh API response, fresh exchange timestamps and a changed same-session snapshot.";
    else if (loss >= DAILY_LIMIT) reason = "Daily paper loss limit reached.";
    else if (count >= MAX_TRADES) reason = "Maximum three paper trades already recorded today.";
    else if (!directional) reason = "Five-source confluence does not confirm the selected option side.";
    else if (!(entry > 0) || !(stop > 0) || !(risk > 0) || !(capital > 0)) reason = "Enter valid premium, stop distance, risk and capital.";
    else {
      const unitsByRisk = Math.floor(risk / stop);
      const unitsByCapital = Math.floor(capital / entry);
      const rawUnits = Math.min(unitsByRisk, unitsByCapital);
      const units = Math.floor(rawUnits / lot) * lot;
      if (units < lot) reason = "Risk/capital budget cannot fund one selected lot at this stop distance.";
      else {
        decision = side + " PAPER SETUP";
        reason = `Confluence ${score>0?"+":""}${score}/5. Estimated quantity ${units} units; stop-risk ₹${(units*stop).toFixed(2)}. Capital used approx. ₹${(units*entry).toFixed(2)}.`;
      }
    }
    const out = $("v10Result");
    out.innerHTML = `<strong>Decision: ${decision}</strong><br>Confluence score: ${score>0?"+":""}${score} / +5 to −5<br>${escapeHtml(reason)}<br><small>Calculated ${new Date().toLocaleTimeString("en-IN")}. This is paper-only decision support, not an execution instruction. No broker order is placed.</small>`;
    v10UpdateStatus();
  }
  function initV10() {
    v10Panel();
    const oldRefresh = $("refreshOptionsBtn");
    oldRefresh?.addEventListener("click", () => setTimeout(v10UpdateStatus, 1200));
    setInterval(v10UpdateStatus, 15000);
  }


  // V10.5.1: five-point entry dashboard with breakout + EMA20 pullback setups.
  // The Worker retrieves Kite historical candles; this screen is read-only and never places orders.
  let autoRefreshBusy = false;
  let autoLastPayload = null;
  let latestNiftyUnderlyingAnalysis = null;
  let latestNiftyOtmSnapshot = null;

  // V10.6.7 live signal alerts: browser notifications + sound + visible status.
  let signalAlertBaseline = null;
  let signalAlertAudio = null;
  const SIGNAL_ALERT_PREF_KEY = "aiOptionsSignalAlertsV1";
  function signalAlertPrefs() {
    try { return JSON.parse(localStorage.getItem(SIGNAL_ALERT_PREF_KEY) || "{}") || {}; }
    catch (_) { return {}; }
  }
  function signalAlertSave(prefs) { try { localStorage.setItem(SIGNAL_ALERT_PREF_KEY, JSON.stringify(prefs)); } catch (_) {} }
  function signalAlertBeep(kind = "change") {
    const prefs = signalAlertPrefs();
    if (prefs.sound === false) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      signalAlertAudio = signalAlertAudio || new Ctx();
      if (signalAlertAudio.state === "suspended") signalAlertAudio.resume();
      const osc = signalAlertAudio.createOscillator();
      const gain = signalAlertAudio.createGain();
      osc.type = "sine";
      osc.frequency.value = kind === "confirmed" ? 880 : kind === "stale" ? 330 : 660;
      gain.gain.setValueAtTime(0.0001, signalAlertAudio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, signalAlertAudio.currentTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, signalAlertAudio.currentTime + 0.32);
      osc.connect(gain); gain.connect(signalAlertAudio.destination);
      osc.start(); osc.stop(signalAlertAudio.currentTime + 0.34);
    } catch (error) { console.warn("Signal alert sound unavailable", error); }
  }
  function signalAlertNotify(title, body, kind = "change") {
    const prefs = signalAlertPrefs();
    if (prefs.sound !== false) signalAlertBeep(kind);
    if (prefs.notifications && "Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body, tag: "ai-options-live-signal", renotify: true }); }
      catch (error) { console.warn("Browser notification unavailable", error); }
    }
  }
  function signalAlertRender(status, detail, kind = "neutral") {
    const box = $("signalAlertStatus");
    if (!box) return;
    box.className = "signal-alert-status " + kind;
    box.innerHTML = `<strong>${escapeHtml(status)}</strong><span>${escapeHtml(detail)}</span><small>Updates with the automatic NIFTY analysis polling. No orders are placed.</small>`;
  }
  function signalAlertObserve(analysis, market) {
    const decision = analysis.decision;
    const valid = !!analysis.valid;
    const key = valid ? decision : "DATA BLOCKED";
    const detail = valid ? analysis.reason : "Market data or timestamp validation failed. Do not use the previous signal.";
    const kind = decision === "CE BIAS" || decision.startsWith("CE SETUP") ? "bull" : decision === "PE BIAS" || decision.startsWith("PE SETUP") ? "bear" : "neutral";
    signalAlertRender(valid ? decision : "NO TRADE — DATA CHECK", detail, kind);
    if (signalAlertBaseline === null) { signalAlertBaseline = key; return; }
    if (key === signalAlertBaseline) return;
    const previous = signalAlertBaseline;
    signalAlertBaseline = key;
    let title = "AI Options Assistant — Signal changed";
    let body = `NIFTY status changed to ${valid ? decision : "NO TRADE — DATA CHECK"}. ${detail}`;
    let alertKind = "change";
    if (!valid) { title = "AI Options Assistant — Data warning"; alertKind = "stale"; }
    else if (decision === "CE BIAS" || decision === "PE BIAS") { title = "AI Options Assistant — Entry checks confirmed"; alertKind = "confirmed"; }
    else if (decision.startsWith("CE SETUP") || decision.startsWith("PE SETUP")) { title = "AI Options Assistant — Setup detected"; }
    signalAlertNotify(title, body, alertKind);
  }
  function initSignalAlerts() {
    const prefs = signalAlertPrefs();
    if (prefs.sound === undefined) prefs.sound = true;
    const notifyBtn = $("signalNotifyToggle");
    const soundBtn = $("signalSoundToggle");
    const refreshControls = () => {
      if (notifyBtn) notifyBtn.textContent = prefs.notifications ? "Browser alerts: ON" : "Enable browser alerts";
      if (soundBtn) soundBtn.textContent = prefs.sound === false ? "Sound: OFF" : "Sound: ON";
      const note = $("signalAlertPermission");
      if (note) note.textContent = !("Notification" in window) ? "Browser notifications are not supported here." : (Notification.permission === "denied" ? "Notifications blocked by browser. Allow them in site settings." : prefs.notifications ? "Browser alerts enabled when permission is granted." : "Enable browser alerts to receive alerts in another tab.");
    };
    notifyBtn?.addEventListener("click", async () => {
      if (!("Notification" in window)) { refreshControls(); return; }
      let permission = Notification.permission;
      if (permission === "default") permission = await Notification.requestPermission();
      prefs.notifications = permission === "granted";
      signalAlertSave(prefs); refreshControls();
      if (prefs.notifications) new Notification("AI Options Assistant", { body: "Browser signal alerts are enabled. Orders remain manual." });
    });
    soundBtn?.addEventListener("click", () => {
      prefs.sound = prefs.sound === false;
      signalAlertSave(prefs); refreshControls();
      if (prefs.sound) signalAlertBeep("change");
    });
    refreshControls();
    signalAlertRender("WAITING FOR LIVE ANALYSIS", "Connect Zerodha read-only to receive NIFTY signal updates.");
  }

  function autoPanel() {
    if ($("v104Panel")) return;
    const host = $("zerodhaPanel") || $("v10Panel")?.parentElement || document.querySelector("main") || document.body;
    const panel = document.createElement("section");
    panel.id = "v104Panel";
    panel.className = "panel";
    panel.innerHTML = `
      <style>
        #v104Panel{margin:18px 0;padding:18px;border:1px solid var(--border,#334155);border-radius:16px;background:var(--card,#101827);color:var(--text,#e5e7eb)}
        #v104Panel .a104-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:12px 0}
        #v104Panel .a104-card{padding:14px;border:1px solid var(--border,#334155);border-radius:12px;background:rgba(127,127,127,.08)}
        #v104Panel .a104-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px}
        #v104Panel .a104-kpi{padding:8px;border-radius:8px;background:rgba(127,127,127,.1);min-width:0}
        #v104Panel small{opacity:.72} #v104Panel strong{overflow-wrap:anywhere}
        #v104Panel .a104-status{font-weight:700;margin:8px 0} #v104Panel button{padding:10px 14px;border:0;border-radius:9px;background:#2563eb;color:white;font-weight:650;cursor:pointer}
      </style>
      <h2>AI Options Assistant · Automatic Market Analysis</h2>
      <p class="muted">Five checks before entry: PRICE · EMA 20 · RSI 14 · completed 5-minute CANDLE · ATM OPTION PREMIUM. Breakout and EMA20 pullback-reversal setups are checked for NIFTY only.</p>
      <div class="button-row"><button id="a104Refresh">Refresh NIFTY analysis</button><span id="a104Updated" class="muted">Waiting for Kite session…</span></div>
      <div id="a104Status" class="a104-status" aria-live="polite">Connect Zerodha read-only to begin automatic analysis.</div>
      <section class="signal-alert-panel" aria-live="polite"><div class="signal-alert-head"><h3>Live signal alerts</h3><div><button id="signalNotifyToggle" type="button">Enable browser alerts</button> <button id="signalSoundToggle" type="button">Sound: ON</button></div></div><div id="signalAlertStatus" class="signal-alert-status neutral"><strong>WAITING FOR LIVE ANALYSIS</strong><span>Connect Zerodha read-only to receive NIFTY signal updates.</span></div><small id="signalAlertPermission">Browser alerts require permission. Sound starts after you interact with the sound control.</small></section>
      <div id="a104Markets" class="a104-grid"><div class="a104-card">NIFTY: waiting for market data.</div></div>
      <p class="muted">Transparent rule-based screening, not predictive AI. Two setups are checked: a 5-candle breakout or an EMA20 pullback-and-reversal. ATM premium confirmation compares the same strike and expiry across refreshes. Missing, stale or conflicting inputs produce NO TRADE. VWAP is supplementary when valid volume exists. No orders are placed.</p>
      <section class="a104-card" id="niftyOtmConfirmation" style="margin-top:14px"><h3> NIFTY · OI + Price Action Confirmation</h3><p id="niftyOtmDecision">Waiting for fresh underlying and Top 5 OTM snapshots. This layer is supplementary and cannot override a failed data gate.</p><div class="a104-kpis" id="niftyOtmBreadth"><div class="a104-kpi">CE premium breadth: —</div><div class="a104-kpi">PE premium breadth: —</div><div class="a104-kpi">CE OI context: —</div><div class="a104-kpi">PE OI context: —</div></div><small id="niftyOtmExplain">First successful refresh establishes same-contract baselines. Refresh again during the live NSE session to compare.</small></section>`;
    host.parentElement.insertBefore(panel, host);
    $("a104Refresh").addEventListener("click", refreshAutomaticMarkets);
    initSignalAlerts();
  }

  function a104Format(value, digits = 2) {
    if (value == null || value === "" || !Number.isFinite(Number(value))) return "Unavailable";
    return Number(value).toLocaleString("en-IN", {minimumFractionDigits:digits,maximumFractionDigits:digits});
  }
  function a104ParseTimestamp(timestamp) {
    if (timestamp == null || timestamp === "") return NaN;
    if (typeof timestamp === "number" || /^\d+(\.\d+)?$/.test(String(timestamp).trim())) {
      const raw = Number(timestamp);
      if (!Number.isFinite(raw) || raw <= 0) return NaN;
      const ms = raw < 1e12 ? raw * 1000 : raw;
      return ms >= Date.UTC(2000, 0, 1) ? ms : NaN;
    }
    const raw = String(timestamp).trim();
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    const t = Date.parse(hasTimezone ? raw : raw.replace(" ", "T") + "+05:30");
    return Number.isFinite(t) && t >= Date.UTC(2000, 0, 1) ? t : NaN;
  }
  function a104Age(timestamp) {
    const t = a104ParseTimestamp(timestamp);
    return Number.isFinite(t) ? Math.floor((Date.now()-t)/1000) : Infinity;
  }
  function a104SessionDate(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {timeZone:TIMEZONE,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
    const p = Object.fromEntries(parts.map(x=>[x.type,x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  }
  function a104FindAtmPremium(market, type) {
    const strike = Number(market.atmStrike);
    const item = (Array.isArray(market.chain) ? market.chain : []).find(x => x.type === type && Number(x.strike) === strike);
    return item && Number.isFinite(Number(item.ltp)) && Number(item.ltp) > 0 ? Number(item.ltp) : null;
  }
  function a104PremiumChange(market, previousMarket, type) {
    const currentStrike = Number(market.atmStrike);
    const current = a104FindAtmPremium(market, type);
    // Compare the same strike across snapshots even if ATM moved between refreshes.
    const previousItem = previousMarket && Array.isArray(previousMarket.chain)
      ? previousMarket.chain.find(x => x.type === type && Number(x.strike) === currentStrike)
      : null;
    const previous = previousItem && Number.isFinite(Number(previousItem.ltp)) && Number(previousItem.ltp) > 0
      ? Number(previousItem.ltp) : null;
    if (!(current > 0) || !(previous > 0)) return { current, previous, pct: null, confirmed: false, strike: currentStrike };
    const pct = (current - previous) / previous * 100;
    return { current, previous, pct, confirmed: pct >= 0.3, strike: currentStrike };
  }
  function a104CandleSignal(market, ema) {
    const rows = Array.isArray(market.indicators?.recentCandles) ? market.indicators.recentCandles : [];
    if (rows.length < 6 || !Number.isFinite(Number(ema))) return { side: "NONE", setup: "NONE", text: "Need at least 6 completed candles" };
    const last = rows[rows.length - 1];
    const priorFive = rows.slice(-6, -1);
    const highs = priorFive.map(x => Number(x.high)).filter(Number.isFinite);
    const lows = priorFive.map(x => Number(x.low)).filter(Number.isFinite);
    if (highs.length !== 5 || lows.length !== 5) return { side: "NONE", setup: "NONE", text: "Recent candle OHLC data is incomplete" };
    const priorHigh = Math.max(...highs), priorLow = Math.min(...lows);
    const close = Number(last.close), open = Number(last.open), high = Number(last.high), low = Number(last.low);
    if (![close, open, high, low].every(Number.isFinite)) return { side: "NONE", setup: "NONE", text: "Last completed candle OHLC is invalid" };
    if (close > priorHigh) return { side: "BULL", setup: "BREAKOUT", text: "5m close broke above prior 5-candle high" };
    if (close < priorLow) return { side: "BEAR", setup: "BREAKOUT", text: "5m close broke below prior 5-candle low" };

    // Pullback: one of the preceding three completed candles tests EMA20,
    // then the latest completed candle reverses through the immediately prior candle.
    const emaValue = Number(ema), tolerance = emaValue * 0.0015;
    const setupCandles = rows.slice(-4, -1);
    const bullishTouch = setupCandles.some(c => Number(c.low) <= emaValue + tolerance && Number(c.close) >= emaValue - tolerance);
    const bearishTouch = setupCandles.some(c => Number(c.high) >= emaValue - tolerance && Number(c.close) <= emaValue + tolerance);
    const previous = rows[rows.length - 2];
    const previousHigh = Number(previous.high), previousLow = Number(previous.low);
    if (bullishTouch && close > open && close > previousHigh && close > emaValue) {
      return { side: "BULL", setup: "PULLBACK", text: "EMA20 pullback held; bullish 5m reversal closed above prior candle high" };
    }
    if (bearishTouch && close < open && close < previousLow && close < emaValue) {
      return { side: "BEAR", setup: "PULLBACK", text: "EMA20 pullback rejected; bearish 5m reversal closed below prior candle low" };
    }
    if (close > Number(previous.close)) return { side: "UP", setup: "NONE", text: "Last candle closed higher; no breakout or confirmed pullback" };
    if (close < Number(previous.close)) return { side: "DOWN", setup: "NONE", text: "Last candle closed lower; no breakdown or confirmed pullback" };
    return { side: "FLAT", setup: "NONE", text: "No confirmed breakout or EMA20 pullback reversal" };
  }
  function a104AnalyseMarket(market, previousMarket) {
    const chain = Array.isArray(market.chain) ? market.chain : [];
    // Premium confirmation is valid only between two fresh snapshots from the same NSE session.
    const currentSessionDate = a104SessionDate();
    const currentFetchAge = a104Age(market.fetchedAt);
    const previousFetchAge = previousMarket ? a104Age(previousMarket.fetchedAt) : Infinity;
    const sameSessionBaseline = isNseSessionWindow() && previousMarket &&
      market.sessionDate === currentSessionDate && previousMarket.sessionDate === currentSessionDate &&
      currentFetchAge >= 0 && currentFetchAge <= 180 && previousFetchAge >= 0 && previousFetchAge <= 180;
    if (!sameSessionBaseline) previousMarket = null;
    const ceOi = chain.filter(x=>x.type==="CE").reduce((s,x)=>s+(Number(x.oi)||0),0);
    const peOi = chain.filter(x=>x.type==="PE").reduce((s,x)=>s+(Number(x.oi)||0),0);
    const pcr = ceOi > 0 ? peOi/ceOi : null;
    const quoteTimes = chain.map(x=>a104ParseTimestamp(x.exchangeTimestamp)).filter(Number.isFinite);
    const quoteAges = quoteTimes.map(t => Math.floor((Date.now()-t)/1000));
    const spotTimestampMs = a104ParseTimestamp(market.spotTimestamp);
    const spotAge = Number.isFinite(spotTimestampMs) ? Math.floor((Date.now()-spotTimestampMs)/1000) : Infinity;
    const workerAge = a104Age(market.fetchedAt);
    const coverage = chain.length ? quoteTimes.length/chain.length : 0;
    const stale = quoteAges.filter(x=>x<0 || x>180).length;
    // Conservative market quote age uses the oldest valid timestamp across spot and returned option contracts.
    const marketQuoteAge = Math.max(spotAge, ...(quoteAges.length ? quoteAges : [Infinity]));
    const quoteTimestampSpread = quoteTimes.length > 1 ? (Math.max(...quoteTimes)-Math.min(...quoteTimes))/1000 : 0;
    const ind = market.indicators || {};
    const candleTimestampMs = a104ParseTimestamp(ind.lastCandleCompletedAt);
    const candleAge = Number.isFinite(candleTimestampMs) ? Math.floor((Date.now()-candleTimestampMs)/1000) : Infinity;
    const candleSpotGap = Number.isFinite(candleTimestampMs) && Number.isFinite(spotTimestampMs)
      ? Math.floor((spotTimestampMs-candleTimestampMs)/1000) : Infinity;
    const candleTimestampValid = Number.isFinite(candleTimestampMs) && candleAge >= 0 && candleSpotGap >= -60;
    const session = isNseSessionWindow();
    const spot = Number(market.spot), ema = Number(ind.ema20), previousEma = Number(ind.previousEma20), rsi = Number(ind.rsi14);
    const candle = a104CandleSignal(market, ema);
    const cePremium = a104PremiumChange(market, previousMarket, "CE");
    const pePremium = a104PremiumChange(market, previousMarket, "PE");
    const baseValid = session && workerAge >= 0 && workerAge <= 180 && spotAge >= 0 && spotAge <= 180 &&
      coverage >= .8 && stale === 0 && marketQuoteAge >= 0 && marketQuoteAge <= 180 &&
      quoteTimestampSpread <= 180 && candleTimestampValid && candleAge <= 600 && candleSpotGap <= 900 &&
      ind.valid === true &&
      Number.isFinite(ema) && Number.isFinite(previousEma) && Number.isFinite(rsi) &&
      Number.isFinite(spot) && pcr != null && candle.side !== "NONE";
    const emaRising = ema > previousEma;
    const emaFalling = ema < previousEma;
    const priceBull = spot > ema && emaRising;
    const priceBear = spot < ema && emaFalling;
    const rsiBull = rsi > 55;
    const rsiBear = rsi < 45;
    // Surface a directional setup when the four underlying checks align,
    // while keeping premium confirmation as a separate mandatory entry gate.
    // Setup states are WAIT states, never BUY instructions.
    const ceSetup = baseValid && priceBull && rsiBull && candle.side === "BULL";
    const peSetup = baseValid && priceBear && rsiBear && candle.side === "BEAR";
    const ceConfirmed = ceSetup && cePremium.confirmed;
    const peConfirmed = peSetup && pePremium.confirmed;
    let decision = "NO TRADE", reason = "Wait for all five checks to align on a completed 5-minute candle.";
    if (!session) reason = "NSE regular session is closed.";
    else if (workerAge < 0 || workerAge > 180 || !Number.isFinite(workerAge)) reason = "Backend response timestamp is invalid or stale; backend refresh time is not exchange quote time.";
    else if (spotAge < 0 || spotAge > 180 || !Number.isFinite(spotAge)) reason = "Underlying exchange quote timestamp is invalid, missing or stale.";
    else if (coverage < .8 || stale > 0 || marketQuoteAge > 180 || quoteTimestampSpread > 180) reason = "Market quote timestamps are incomplete, inconsistent or stale; quote age uses the oldest spot/option timestamp in this market snapshot.";
    else if (ind.error) reason = "Historical candle request failed: " + String(ind.error).slice(0, 180);
    else if (!candleTimestampValid || candleAge > 600 || candleSpotGap > 900) reason = "Completed 5-minute candle timestamp is missing, stale or inconsistent with the underlying quote.";
    else if (!ind.valid) reason = "Indicator history is insufficient.";
    else if (ceConfirmed) { decision = "CE BIAS"; reason = `${candle.setup === "PULLBACK" ? "EMA20 pullback reversal" : "5-candle breakout"} confirmed with price above rising EMA20, RSI bullish and same-strike ATM CE premium rising at least 0.3%.`; }
    else if (peConfirmed) { decision = "PE BIAS"; reason = `${candle.setup === "PULLBACK" ? "EMA20 pullback rejection" : "5-candle breakdown"} confirmed with price below falling EMA20, RSI bearish and same-strike ATM PE premium rising at least 0.3%.`; }
    else if (ceSetup) { decision = "CE SETUP — WAIT FOR PREMIUM"; reason = `${candle.setup === "PULLBACK" ? "EMA20 pullback reversal" : "5-candle breakout"} and four underlying bullish checks are aligned. Wait for same-strike ATM CE premium to rise at least 0.3% across two fresh in-session snapshots. Entry is not confirmed.`; }
    else if (peSetup) { decision = "PE SETUP — WAIT FOR PREMIUM"; reason = `${candle.setup === "PULLBACK" ? "EMA20 pullback rejection" : "5-candle breakdown"} and four underlying bearish checks are aligned. Wait for same-strike ATM PE premium to rise at least 0.3% across two fresh in-session snapshots. Entry is not confirmed.`; }
    else if (!cePremium.confirmed && !pePremium.confirmed) reason = "Option-premium confirmation is not available yet, and the four underlying checks are not fully aligned. First refresh establishes the baseline.";
    else if (candle.side !== "BULL" && candle.side !== "BEAR") reason = "Neither a 5-candle breakout/breakdown nor a confirmed EMA20 pullback reversal has occurred.";
    else if ((priceBull && !rsiBull) || (priceBear && !rsiBear)) reason = "RSI momentum does not confirm the price trend.";
    else reason = "Price and EMA direction, RSI, candle structure and option premium are not aligned.";
    const vwap = Number(ind.vwap);
    const vwapAvailable = ind.vwap != null && Number.isFinite(vwap) && vwap > 0;
    const vwapState = !vwapAvailable ? "Unavailable — valid volume not supplied" : spot > vwap ? "Spot above VWAP" : spot < vwap ? "Spot below VWAP" : "Spot at VWAP";
    return {decision,reason,pcr,coverage,stale,spotAge,marketQuoteAge,quoteTimestampSpread,workerAge,candleAge,candleSpotGap,candleTimestampValid,valid:baseValid,ind,candle,cePremium,pePremium,vwapState,
      checks:{priceBull,priceBear,emaRising,emaFalling,rsiBull,rsiBear,ceSetup,peSetup,ceConfirmed,peConfirmed}};
  }
  function renderAutomaticMarkets(payload, previousPayload) {
    const markets = (Array.isArray(payload.markets) ? payload.markets : []).filter(m => m.symbol === "NIFTY");
    const sessionDate = a104SessionDate();
    const responseAge = a104Age(payload.fetchedAt);
    const previousAge = previousPayload ? a104Age(previousPayload.fetchedAt) : Infinity;
    const baselineAllowed = isNseSessionWindow() && responseAge >= 0 && responseAge <= 180 &&
      previousPayload && previousPayload.sessionDate === sessionDate && previousAge >= 0 && previousAge <= 180;
    markets.forEach(m => { m.sessionDate = sessionDate; if (!m.fetchedAt) m.fetchedAt = payload.fetchedAt || null; });
    const previousMarkets = baselineAllowed && Array.isArray(previousPayload?.markets) ? previousPayload.markets : [];
    const cards = markets.map(m => {
      const prior = previousMarkets.find(x => x.symbol === m.symbol) || null;
      const a = a104AnalyseMarket(m, prior), i = a.ind;
      if (m.symbol === "NIFTY") latestNiftyUnderlyingAnalysis = a;
      const title = "NIFTY";
      signalAlertObserve(a, m);
      const premium = a.decision === "PE BIAS" ? a.pePremium : a.cePremium;
      const premiumLabel = `ATM CE ₹${a104Format(a.cePremium.current)} · PE ₹${a104Format(a.pePremium.current)}`;
      const priceState = a.checks.priceBull ? "Above rising EMA" : a.checks.priceBear ? "Below falling EMA" : "Trend not aligned";
      const emaState = a.checks.emaRising ? "Rising" : a.checks.emaFalling ? "Falling" : "Flat / unavailable";
      const rsiState = a.checks.rsiBull ? "Bullish momentum" : a.checks.rsiBear ? "Bearish momentum" : "Neutral / extreme";
      const candleState = a.candle.text;
      const premiumState = a.cePremium.confirmed ? `Same-strike CE +${a.cePremium.pct.toFixed(2)}%` : a.pePremium.confirmed ? `Same-strike PE +${a.pePremium.pct.toFixed(2)}%` : a.checks.ceSetup ? "CE setup ready — waiting for premium" : a.checks.peSetup ? "PE setup ready — waiting for premium" : (a.cePremium.pct == null && a.pePremium.pct == null) ? "Waiting for second snapshot / same-strike baseline" : "No premium confirmation";
      const stateClass = (a.decision === "CE BIAS" || a.decision.startsWith("CE SETUP")) ? "bull" : (a.decision === "PE BIAS" || a.decision.startsWith("PE SETUP")) ? "bear" : "neutral";
      const tile = (name, value, hint, status) => `<div class="entry-tile"><span>${name}</span><strong>${value}</strong><small>${escapeHtml(hint)}</small><em class="${a.valid ? status : "wait"}">${!a.valid ? "HISTORICAL ONLY" : status === "good" ? "CONFIRMED" : status === "bad" ? "NOT CONFIRMED" : "WAITING"}</em></div>`;
      return `<article class="a104-card entry-card"><div class="entry-card-head"><div><h3>${title}</h3><small>Spot ₹${a104Format(m.spot)} · ATM ${escapeHtml(String(m.atmStrike??"—"))} · ${escapeHtml(m.expiry||"—")}</small></div><span class="decision-pill ${stateClass}">${a.decision}</span></div>
        <div class="entry-tiles">
          ${tile("PRICE", `₹${a104Format(m.spot)}`, priceState, a.checks.priceBull || a.checks.priceBear ? "good" : "wait")}
          ${tile("EMA 20", a104Format(i.ema20), `Slope: ${emaState}`, a.checks.emaRising || a.checks.emaFalling ? "good" : "wait")}
          ${tile("RSI 14", a104Format(i.rsi14), rsiState, a.checks.rsiBull || a.checks.rsiBear ? "good" : "wait")}
          ${tile("CANDLE · 5M", i.candleCount ? `${Number(i.candleCount)} bars` : "Unavailable", candleState, a.candle.side === "BULL" || a.candle.side === "BEAR" ? "good" : "wait")}
          ${tile("OPTION PREMIUM", premiumLabel, premiumState, a.cePremium.confirmed || a.pePremium.confirmed ? "good" : "wait")}
        </div>
        <div class="entry-decision"><div><small>FINAL DECISION</small><strong class="${stateClass}">${a.decision}</strong></div><p>${escapeHtml(a.reason)}</p></div>
        ${(() => {
          const side = a.decision.startsWith("CE ") ? "CE" : a.decision.startsWith("PE ") ? "PE" : null;
          const strike = Number(m.atmStrike);
          const contract = side && Array.isArray(m.chain)
            ? m.chain.find(x => x.type === side && Number(x.strike) === strike)
            : null;
          const contractLtp = contract && Number.isFinite(Number(contract.ltp)) && Number(contract.ltp) > 0
            ? `₹${a104Format(contract.ltp)}` : "Unavailable";
          const contractSymbol = contract?.symbol || (side && Number.isFinite(strike) ? `NIFTY${String(m.expiry||"").replaceAll("-","").slice(2)}${strike}${side}` : "—");
          return `<section class="recommended-contract" aria-live="polite"><div><small>RECOMMENDED CONTRACT TO MONITOR</small><strong>${side ? `NIFTY ${strike} ${side}` : "No contract selected"}</strong><span>${side ? escapeHtml(contractSymbol) : "Wait for a valid directional setup"}</span></div><div class="recommended-contract-meta"><span><small>EXPIRY</small><b>${side ? escapeHtml(m.expiry||"—") : "—"}</b></span><span><small>LIVE LTP</small><b>${side ? contractLtp : "—"}</b></span><span><small>STATUS</small><b>${side ? (a.decision.endsWith("WAIT FOR PREMIUM") ? "Monitor only" : "Confirmation passed") : "NO TRADE"}</b></span></div><p>${side ? "This is the ATM contract used by the signal engine. It is a contract to monitor, not an instruction to buy. Verify the live quote and liquidity in Kite." : "No recommended strike until a valid CE or PE setup is detected."}</p></section>`;
        })()}
        <div class="entry-meta"><span>Market quote age (oldest spot/option timestamp): ${Number.isFinite(a.marketQuoteAge)?a.marketQuoteAge+"s":"timestamp unavailable"}</span><span>Backend response age: ${Number.isFinite(a.workerAge)?a.workerAge+"s":"timestamp unavailable"}</span><span>Last completed candle age (from completed-bar timestamp): ${Number.isFinite(a.candleAge)?a.candleAge+"s":"timestamp unavailable"}</span><span>Candle-to-spot timestamp gap: ${Number.isFinite(a.candleSpotGap)?a.candleSpotGap+"s":"unavailable"}</span><span>VWAP: ${i.vwap==null?"Unavailable":"₹"+a104Format(i.vwap)} · ${escapeHtml(a.vwapState)}</span><span>${title} automatic snapshot PCR (ATM ±₹500 strike scope): ${a.pcr==null?"—":a.pcr.toFixed(2)}</span><span>Spot timestamp source: ${escapeHtml(m.spotTimestampSource||"Kite timestamp / last-trade fallback")}</span><span>Automatic snapshot received: ${escapeHtml(m.fetchedAt||payload.fetchedAt||"unavailable")}</span><span>Oldest exchange timestamp in this market snapshot (ATM ±₹500 scope): ${escapeHtml(m.exchangeDataTimestamp||"unavailable")}</span><span>Timestamp scope: ${escapeHtml(m.exchangeDataTimestampSource||"market-specific ATM ±₹500 chain and spot")}</span></div>
        <details class="a104-diagnostics"><summary>Signal validation & data diagnostics</summary><small>
          PRICE: ${!a.valid?"HISTORICAL ONLY — ":""}${a.checks.priceBull?"PASS — above EMA20 with rising EMA":a.checks.priceBear?"PASS — below EMA20 with falling EMA":"WAIT — price/EMA direction not aligned"}<br>
          EMA20: ${!a.valid?"HISTORICAL ONLY — ":""}${a.checks.emaRising?"PASS — rising":a.checks.emaFalling?"PASS — falling":"WAIT — flat or unavailable"}<br>
          RSI14: ${!a.valid?"HISTORICAL ONLY — ":""}${a.checks.rsiBull?"PASS — bullish (>55)":a.checks.rsiBear?"PASS — bearish (<45)":"WAIT — neutral (45–55)"}<br>
          CANDLE: ${!a.valid?"HISTORICAL ONLY — ":""}${escapeHtml(a.candle.text)}<br>
          OPTION PREMIUM: ${!a.valid?"LIVE CONFIRMATION BLOCKED — ":""}CE ${a.cePremium.pct==null?"baseline needed":(a.cePremium.pct>=0.3?"PASS":"WAIT")+" ("+a.cePremium.pct.toFixed(2)+"%)"}; PE ${a.pePremium.pct==null?"baseline needed":(a.pePremium.pct>=0.3?"PASS":"WAIT")+" ("+a.pePremium.pct.toFixed(2)+"%)"}<br>
          UNDERLYING SETUP: ${a.checks.ceSetup?"CE SETUP — four underlying checks aligned; premium confirmation pending":a.checks.peSetup?"PE SETUP — four underlying checks aligned; premium confirmation pending":"No complete four-check directional setup"}<br>
          DATA GATE: ${a.valid?"PASS":"BLOCKED — one or more required data-quality checks failed"}<br>
          TIMESTAMP CHECK: automatic-market backend response ${Number.isFinite(a.workerAge)?a.workerAge+" seconds old":"unavailable"}; oldest spot/option quote in this ${title} automatic snapshot ${Number.isFinite(a.marketQuoteAge)?a.marketQuoteAge+" seconds old":"unavailable"}; option timestamp spread ${Number.isFinite(a.quoteTimestampSpread)?a.quoteTimestampSpread+" seconds":"unavailable"}; this is a separate API snapshot from the option-chain panel; its PCR and oldest timestamp use this market's ATM ±₹500 strike set, while the displayed-chain panel uses ±₹250. These aggregates are not expected to match. Candle timestamp ${escapeHtml(i.lastCandleCompletedAt||"missing")} (${Number.isFinite(a.candleAge)?a.candleAge+" seconds old":"age unavailable"}); candle/spot gap ${Number.isFinite(a.candleSpotGap)?a.candleSpotGap+" seconds":"unavailable"}. Backend fetch time is never substituted for exchange time.<br>
          Instrument: ${escapeHtml(i.diagnostic?.instrumentSymbol||"unresolved")} · Token: ${escapeHtml(String(i.diagnostic?.instrumentToken??"—"))}<br>Raw: ${Number(i.diagnostic?.rawCandleCount)||0} · Valid: ${Number(i.diagnostic?.validCandleCount)||0} · Completed: ${Number(i.diagnostic?.completedCandleCount??i.candleCount)||0} · Rejected: ${Number(i.diagnostic?.rejectedCandleCount)||0}<br>Retrieval: ${escapeHtml(i.diagnostic?.retrievalStatus||"not reported")} · Last completed: ${escapeHtml(i.diagnostic?.lastCompletedTimestamp||"—")}<br>Rejections — timestamp: ${Number(i.diagnostic?.rejectionReasons?.timestamp)||0}, OHLCV: ${Number(i.diagnostic?.rejectionReasons?.ohlcv)||0}, shape: ${Number(i.diagnostic?.rejectionReasons?.shape)||0}
        </small></details></article>`;
    }).join("");
    $("a104Markets").innerHTML = cards || "No market snapshots returned.";
    const safe = markets.length === 1 && markets.every((m) => a104AnalyseMarket(m, previousMarkets.find(x=>x.symbol===m.symbol)||null).valid);
    $("a104Status").textContent = safe ? "Live NIFTY data checks passed. Five-point entry decision is available." : "DATA GATE: refresh and check each market's five entry indicators. Missing or stale data means NO TRADE.";
    $("a104Updated").textContent = "Backend response: " + (Number.isFinite(responseAge) ? `${Math.max(0,responseAge)} sec old` : "timestamp unavailable") +
      " · Session: " + (isNseSessionWindow() ? "NSE regular window" : "CLOSED / reference data only") +
      " · Premium baseline: " + (baselineAllowed ? "same-session consecutive snapshot" : "reset / waiting for first valid in-session snapshot");
  }
  async function refreshAutomaticMarkets() {
    if (autoRefreshBusy) return;
    const settings = readKiteSettings();
    const sessionId = sessionStorage.getItem("aiOptionsKiteSessionV8") || "";
    if (!sessionId) { $("a104Status").textContent = "Connect Zerodha read-only first. No API secret or access token is needed in the browser."; return; }
    autoRefreshBusy = true; $("a104Status").textContent = "Fetching NIFTY spot, option quotes and completed 5-minute candles…";
    try {
      const response = await fetch(settings.backend + "/api/zerodha/auto-market", {method:"GET",credentials:"omit",cache:"no-store",headers:{Accept:"application/json",Authorization:"Bearer "+sessionId}});
      const data = await readBackendJson(response,"/api/zerodha/auto-market");
      const previous = autoLastPayload; renderAutomaticMarkets(data, previous);
      if (latestNiftyOtmSnapshot) renderNiftyOtmConfirmation(latestNiftyOtmSnapshot);
      // Never carry an overnight, stale or out-of-session premium baseline into a new session.
      autoLastPayload = isNseSessionWindow() && a104Age(data.fetchedAt) >= 0 && a104Age(data.fetchedAt) <= 180
        ? {...data, sessionDate:a104SessionDate()} : null;
    } catch (error) {
      $("a104Status").textContent = "Automatic analysis unavailable: " + error.message + ". Decision remains NO TRADE.";
      signalAlertRender("NO TRADE — DATA CHECK", "Automatic market analysis failed: " + error.message + ". Wait for a successful fresh snapshot.", "neutral");
      if (signalAlertBaseline !== "DATA BLOCKED") {
        signalAlertBaseline = "DATA BLOCKED";
        signalAlertNotify("AI Options Assistant — Data warning", "Automatic NIFTY analysis failed. Treat the signal as NO TRADE until fresh data returns.", "stale");
      }
    } finally { autoRefreshBusy = false; }
  }
  function renderNiftyOtmConfirmation(data) {
    const out = $("niftyOtmDecision"), grid = $("niftyOtmBreadth"), note = $("niftyOtmExplain");
    if (!out || !grid || !note) return;
    const a = latestNiftyUnderlyingAnalysis;
    const nowAge = data?.oldestExchangeTimestamp ? Math.floor((Date.now()-a104ParseTimestamp(data.oldestExchangeTimestamp))/1000) : Infinity;
    const contractAges = [...(data?.ce || []), ...(data?.pe || [])].map(x => a104Age(x.exchangeTimestamp));
    const contractCoverageGood = contractAges.length === 10 && contractAges.every(age => Number.isFinite(age) && age >= 0 && age <= 180);
    const fresh = Number.isFinite(nowAge) && nowAge >= 0 && nowAge <= 180 && contractCoverageGood && a104Age(data?.fetchedAt) >= 0 && a104Age(data?.fetchedAt) <= 180 && isNseSessionWindow();
    const count = list => list.filter(x => fresh && Number.isFinite(Number(x.premiumChangePct)) && Number(x.premiumChangePct) >= 0.3).length;
    const ce = Array.isArray(data?.ce) ? data.ce : [], pe = Array.isArray(data?.pe) ? data.pe : [];
    const ceRise = count(ce), peRise = count(pe);
    const oiContext = list => {
      const ready = list.filter(x => x.deltaOi != null && x.premiumChangePct != null && Number.isFinite(Number(x.deltaOi)) && Number.isFinite(Number(x.premiumChangePct)));
      const buildup = ready.filter(x => Number(x.deltaOi)>0 && Number(x.premiumChangePct)>=0.3).length;
      const covering = ready.filter(x => Number(x.deltaOi)<0 && Number(x.premiumChangePct)>=0.3).length;
      const unwinding = ready.filter(x => Number(x.deltaOi)<0 && Number(x.premiumChangePct)<-0.3).length;
      return {ready:ready.length,buildup,covering,unwinding};
    };
    const ceOi = oiContext(ce), peOi = oiContext(pe);
    const base = a && a.valid;
    let decision = "NO TRADE — WAIT FOR VALID DATA";
    let reason = "Underlying five-check data gate has not passed.";
    if (!fresh) reason = "Top 5 OTM quotes are stale, outside the NSE session, or missing timestamps. Do not use this snapshot as confirmation.";
    else if (!base) reason = "NIFTY underlying data gate is not valid. OTM activity cannot create a trade signal by itself.";
    else if (a.checks.ceSetup && ceRise >= 3 && peRise < 3) { decision = "CE SIDE SUPPORTED — CONFIRMATION ONLY"; reason = "Bullish underlying setup is aligned with rising premiums in at least 3 of 5 OTM CE contracts. Check the existing ATM premium gate; this is not an order instruction."; }
    else if (a.checks.peSetup && peRise >= 3 && ceRise < 3) { decision = "PE SIDE SUPPORTED — CONFIRMATION ONLY"; reason = "Bearish underlying setup is aligned with rising premiums in at least 3 of 5 OTM PE contracts. Check the existing ATM premium gate; this is not an order instruction."; }
    else if (ceRise >= 3 && peRise >= 3) reason = "Both CE and PE premiums are rising broadly; possible volatility expansion or mixed positioning. No directional confirmation.";
    else if (a.checks.ceSetup || a.checks.peSetup) reason = "Underlying directional setup exists, but OTM premium breadth has not confirmed it. Wait for at least 3 of 5 same-side premiums to rise by 0.3% or more.";
    else reason = "No complete NIFTY breakout/pullback setup. OTM option activity is informational only.";
    const box = (label, value) => `<div class="a104-kpi"><small>${label}</small><strong>${value}</strong></div>`;
    grid.innerHTML = box("CE premium breadth", `${ceRise}/5 rising ≥0.30%`) + box("PE premium breadth", `${peRise}/5 rising ≥0.30%`) + box("CE OI context", `${ceOi.buildup} buildup · ${ceOi.covering} covering`) + box("PE OI context", `${peOi.buildup} buildup · ${peOi.covering} covering`);
    out.innerHTML = `<strong>${decision}</strong><br>${escapeHtml(reason)}`;
    note.textContent = `Quote age: ${nowAge}s · Snapshot comparison: ${fresh && ce.concat(pe).some(x=>x.premiumChangePct!=null) ? "same-session fresh baseline available" : "baseline unavailable / comparison blocked"} · Underlying setup: ${a ? (a.checks.ceSetup?"CE":a.checks.peSetup?"PE":"NONE") : "unavailable"}. OI context counts are descriptive only: rising OI with rising premium is a conventional buildup pattern; falling OI with rising premium is a conventional short-covering pattern. OI alone cannot identify whether buyers or writers initiated positions. First snapshot / missing baselines are excluded.`;
  }

  let niftyOtmBusy = false;
  async function refreshNiftyOtm() {
    if (niftyOtmBusy) return;
    const status = $("niftyOtmStatus");
    const body = $("niftyOtmBody");
    const metrics = $("niftyOtmMetrics");
    const sessionId = sessionStorage.getItem("aiOptionsKiteSessionV8") || "";
    if (!sessionId) { if(status) status.textContent = "Connect Zerodha read-only first. No OTM data requested."; return; }
    const settings = readKiteSettings();
    niftyOtmBusy = true;
    if(status) status.textContent = "Fetching NIFTY spot and ten nearest OTM contracts from Kite…";
    try {
      const response = await fetch(settings.backend + "/api/zerodha/nifty-otm", {method:"GET",credentials:"omit",cache:"no-store",headers:{Accept:"application/json",Authorization:"Bearer "+sessionId}});
      const data = await readBackendJson(response,"/api/zerodha/nifty-otm");
      latestNiftyOtmSnapshot = data;
      const fmt = value => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toLocaleString("en-IN",{maximumFractionDigits:2});
      const delta = value => value == null ? "—" : (Number(value)>0?"+":"")+Number(value).toLocaleString("en-IN");
      const ce = Array.isArray(data.ce)?data.ce:[], pe=Array.isArray(data.pe)?data.pe:[];
      const rows = Array.from({length:5},(_,i)=>{
        const c=ce[i]||{}, q=pe[i]||{};
        return `<tr><td>${escapeHtml(c.symbol||"—")}</td><td>${fmt(c.strike)}</td><td>${fmt(c.ltp)}</td><td>${fmt(c.oi)}</td><td>${delta(c.deltaOi)}</td><td>${escapeHtml(q.symbol||"—")}</td><td>${fmt(q.strike)}</td><td>${fmt(q.ltp)}</td><td>${fmt(q.oi)}</td><td>${delta(q.deltaOi)}</td></tr>`;
      }).join("");
      if(body) body.innerHTML=rows;
      if($("niftyOtmExpiry")) $("niftyOtmExpiry").textContent=`Expiry ${data.expiry||"—"} · Spot ₹${fmt(data.spot)} · ATM ${fmt(data.atmStrike)}`;
      const age = data.oldestExchangeTimestamp ? Math.round((Date.now()-new Date(data.oldestExchangeTimestamp).getTime())/1000) : null;
      if(metrics) metrics.innerHTML=`<strong>Top 5 OTM PCR: ${data.pcr==null?"—":Number(data.pcr).toFixed(2)}</strong><br>CE OI total: ${fmt(data.totalCeOi)} · PE OI total: ${fmt(data.totalPeOi)}<br>Oldest exchange timestamp: ${escapeHtml(data.oldestExchangeTimestamp||"Unavailable")} · Age: ${Number.isFinite(age)?age+" sec":"Unavailable"}<br>OI / premium comparison: ${data.baselineUsable?"Fresh same-session comparison":"SUPPRESSED — " + (data.sessionWindow?"waiting for two fresh snapshots":"outside NSE session") }<br>Scope: ${escapeHtml(data.oiScope||"Top 5 OTM contracts")}`;
      if(status) status.textContent=`Kite snapshot received ${new Date(data.fetchedAt).toLocaleTimeString("en-IN")} · ${ce.length} CE + ${pe.length} PE contracts · ${age!=null&&age>=0&&age<=180?"timestamp recent":"timestamp stale or unavailable — do not use as live confirmation"}.`;
      renderNiftyOtmConfirmation(data);
    } catch(error) {
      if(status) status.textContent="OTM data unavailable: "+error.message+". No inference is made; retry after checking the Kite connection.";
    } finally { niftyOtmBusy=false; }
  }

  function initV104() {
    autoPanel();
    $("refreshNiftyOtmBtn")?.addEventListener("click", refreshNiftyOtm);
    if (sessionStorage.getItem("aiOptionsKiteSessionV8")) { refreshAutomaticMarkets(); refreshNiftyOtm(); }
    // Polling is deliberately staggered: NIFTY/ATM analysis, full displayed
    // option chain and Top 5 OTM basket each refresh every 15s on separate
    // 5-second offsets. This avoids simultaneous bursts. Signal logic is
    // recalculated after each fresh response; this is not a 5s market feed.
    if (!window.__v1064PollingStarted) {
      window.__v1064PollingStarted = true;
      setInterval(() => { if (sessionStorage.getItem("aiOptionsKiteSessionV8") && isNseSessionWindow()) refreshAutomaticMarkets(); }, 15000);
      setTimeout(() => setInterval(() => { if (sessionStorage.getItem("aiOptionsKiteSessionV8") && isNseSessionWindow()) refreshOptionQuotes(); }, 15000), 5000);
      setTimeout(() => setInterval(() => { if (sessionStorage.getItem("aiOptionsKiteSessionV8") && isNseSessionWindow()) refreshNiftyOtm(); }, 15000), 10000);
    }
  }

  // V9: transparent, deterministic confluence scoring. External-source readings are user-entered.
  function analyseV9() {
    const ids = ["v9Oi", "v9Trend", "v9Rsi", "v9Gift", "v9Chain"];
    const vals = ids.map(id => Number($(id)?.value || 0));
    const score = vals.reduce((a,b)=>a+b,0);
    const premium = Number($("v9Premium")?.value || 0);
    const stop = Number($("v9Stop")?.value || 0);
    const risk = Math.min(150, Math.max(0, Number($("v9Risk")?.value || 0)));
    let decision = "NO TRADE", reason = "Signals are mixed or insufficient; wait for clearer confirmation.";
    if (score >= 3 && vals[4] === 1) { decision = "CE BIAS"; reason = "Bullish confluence with directional option-chain confirmation."; }
    else if (score <= -3 && vals[4] === -1) { decision = "PE BIAS"; reason = "Bearish confluence with directional option-chain confirmation."; }
    if (!latestOptionSnapshot.received || !latestOptionSnapshot.sessionWindow || latestOptionSnapshot.exchangeStatus !== "LIVE" || !latestOptionSnapshot.fresh || !latestOptionSnapshot.changed) {
      decision = "NO TRADE";
      reason = !latestOptionSnapshot.received ? "Refresh the Kite option chain first. No quote snapshot is available." :
        (!latestOptionSnapshot.sessionWindow ? "NSE regular-session window is closed. Intraday signals are disabled." :
        (latestOptionSnapshot.exchangeStatus !== "LIVE" ? `Kite exchange quote timestamp is ${latestOptionSnapshot.exchangeStatus.toLowerCase()} or unavailable.` :
        (!latestOptionSnapshot.fresh ? "Worker API response timestamp is stale or invalid." :
        "Kite option-chain fields have not changed since the previous snapshot; wait for a new market update.")));
    }
    if (!(premium > 0) || !(stop > 0) || !(risk > 0)) { decision = "NO TRADE"; reason = "Enter a valid option premium, stop distance and risk limit to calculate paper quantity."; }
    const qty = decision === "NO TRADE" ? 0 : Math.floor(risk / stop);
    if (qty < 1 && decision !== "NO TRADE") { decision = "NO TRADE"; reason = "Stop distance exceeds the risk budget; quantity would be zero."; }
    const out = $("v9DecisionResult");
    if (out) out.innerHTML = `<strong>Decision: ${decision}</strong><br>Confluence score: ${score > 0 ? "+" : ""}${score} / +5 to −5<br>${reason}<br>${decision === "NO TRADE" ? "Paper quantity: 0" : `Paper quantity: ${qty} units (risk estimate ₹${(qty*stop).toFixed(2)})`}<br><small>Five inputs: StockMojo OI, TradingView EMA/VWAP, RSI 14, GIFT NIFTY and Kite confirmation. Calculated locally at ${new Date().toLocaleTimeString("en-IN")}. Not an execution instruction.</small>`;
  }
  function initV9() {
    $("v9AnalyzeBtn")?.addEventListener("click", analyseV9);
    $("v9ResetBtn")?.addEventListener("click", () => {
      ["v9Oi","v9Trend","v9Rsi","v9Gift","v9Chain"].forEach(id => { if ($(id)) $(id).value = "0"; });
      if ($("v9Premium")) $("v9Premium").value = "";
      if ($("v9Stop")) $("v9Stop").value = "5";
      if ($("v9Risk")) $("v9Risk").value = "150";
      if ($("v9DecisionResult")) $("v9DecisionResult").innerHTML = "<strong>Decision: NO TRADE</strong><br>Enter and validate all four market inputs before considering a paper setup.";
    });
  }

  render();
  // V10.6.6: legacy V9/V10 paper panels are intentionally not initialized.
  // The live NIFTY analysis panel is the single source of signal display.
  initV104();
  updateMarket();
  renderImages();
  initKite();
  loadHistoricalReplayDefaults();

  setInterval(() => {
    render();
    updateMarket();
  }, 30000);

  if ("serviceWorker" in navigator &&
      location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js")
      .catch(console.warn);
  }
})();
