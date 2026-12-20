
(() => {
  "use strict";

  const DAILY_LIMIT = 500;
  const MAX_TRADES = 3;
  const STORAGE_KEY = "paperTradeHistoryV3";
  const OLD_KEY = "paperRealised";
  const TIMEZONE = "Asia/Kolkata";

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
      info.textContent =
        trade.date + " · " +
        new Date(trade.createdAt).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: TIMEZONE
        });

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

    trades.push({
      id: newId(),
      date: today(),
      pnl: Math.round(value * 100) / 100,
      createdAt: new Date().toISOString()
    });

    if (!save()) {
      trades.pop();
      return;
    }

    field.value = "";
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

  $("recordBtn").addEventListener("click", recordTrade);

  $("paperLoss").addEventListener("keydown", e => {
    if (e.key === "Enter") recordTrade();
  });

  $("resetBtn").addEventListener("click", () => {
    if (!confirm("Delete all today's entries?")) return;

    const old = trades;
    trades = trades.filter(t => t.date !== today());

    if (!save()) trades = old;

    render();
  });

  $("notifyBtn").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      $("notifyStatus").textContent =
        "Notifications not supported.";
      return;
    }

    const permission = await Notification.requestPermission();

    $("notifyStatus").textContent =
      permission === "granted"
        ? "Permission granted. Live push alerts are not connected."
        : "Permission: " + permission;

    if (permission === "granted") {
      new Notification("AI Trading Assistant", {
        body: "Demo notifications enabled."
      });
    }
  });

  function updateMarket() {
    const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri"]
      .includes(new Intl.DateTimeFormat("en-US", {
        timeZone: TIMEZONE,
        weekday: "short"
      }).format(new Date()));

    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(new Date()).split(":").map(Number);

    const minutes = parts[0] * 60 + parts[1];

    $("marketStatus").textContent =
      weekday && minutes >= 555 && minutes < 930
        ? "Market session window"
        : "Outside market session";
  }

  render();
  updateMarket();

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
