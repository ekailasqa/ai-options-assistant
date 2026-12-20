
(() => {
  "use strict";

  const DAILY_LIMIT = 500;
  const MAX_TRADES = 3;
  const STORAGE_KEY = "paperTradeHistoryV6";
  const IMAGE_DB = "aiOptionsAssistantV6";
  const MAX_IMAGES = 12;
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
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

      // Migrate the original V3 history key without deleting the old copy.
      for (const oldKey of ["paperTradeHistoryV5", "paperTradeHistoryV4", "paperTradeHistoryV3"]) {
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


  // V6 screenshot journal: IndexedDB keeps image blobs out of localStorage.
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
    const rows = [["date","pnl_inr","created_at"], ...trades.map(t => [t.date,t.pnl,t.createdAt])];
    const csv = rows.map(row => row.map(v => `"${String(v).replaceAll('"','""')}"`).join(",")).join("\\r\\n");
    downloadFile(new Blob([csv], {type:"text/csv;charset=utf-8"}), "ai-options-paper-trades-v6.csv");
  }
  function backupTrades() {
    downloadFile(new Blob([JSON.stringify({version:6,exportedAt:new Date().toISOString(),trades},null,2)], {type:"application/json"}), "ai-options-assistant-backup-v6.json");
  }
  async function restoreTrades(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.trades)) throw new Error("Invalid backup format");
      if (!confirm(`Replace current trade history with ${data.trades.length} entries?`)) return;
      const old = trades;
      trades = data.trades.filter(t => t && t.date && Number.isFinite(Number(t.pnl))).map(t => ({id:String(t.id||newId()),date:String(t.date),pnl:Number(t.pnl),createdAt:t.createdAt||new Date().toISOString()}));
      if (!save()) trades = old;
      render();
    } catch(e) { alert("Restore failed: " + e.message); }
    $("restoreFile").value = "";
  }
  $("imageInput")?.addEventListener("change", e => addImages(e.target.files));
  $("exportBtn")?.addEventListener("click", exportCsv);
  $("backupBtn")?.addEventListener("click", backupTrades);
  $("restoreFile")?.addEventListener("change", e => restoreTrades(e.target.files[0]));

  render();
  updateMarket();
  renderImages();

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
