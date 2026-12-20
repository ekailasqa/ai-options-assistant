
const DAILY_LIMIT = 500;
const INDIA_TIMEZONE = "Asia/Kolkata";

let todayKey = getIndiaDateKey();
let realised = loadToday();
let recordBusy = false;

const fmt = n =>
  "₹" + Math.abs(n).toLocaleString("en-IN");

function getIndiaDateKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type => parts.find(p => p.type === type).value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function storageKey() {
  return "paperRealised:" + todayKey;
}

function loadToday() {
  try {
    const saved = localStorage.getItem(storageKey());
    const value = saved === null ? 0 : Number(saved);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function saveToday() {
  try {
    localStorage.setItem(storageKey(), String(realised));
  } catch {
    console.warn("Could not save paper-trading data.");
  }
}

function checkNewDay() {
  const currentDate = getIndiaDateKey();

  if (currentDate !== todayKey) {
    todayKey = currentDate;
    realised = loadToday();
  }
}

function updateRisk() {
  checkNewDay();
  saveToday();

  const lossValue = document.getElementById("lossValue");
  const lossMeter = document.getElementById("lossMeter");
  const lossRemaining = document.getElementById("lossRemaining");
  const recordBtn = document.getElementById("recordBtn");

  const loss = Math.max(0, -realised);
  const remaining = Math.max(0, DAILY_LIMIT - loss);
  const locked = loss >= DAILY_LIMIT;

  lossValue.textContent =
    (realised < 0 ? "−" : "") + fmt(realised);

  lossMeter.style.width =
    Math.min(100, loss / DAILY_LIMIT * 100) + "%";

  lossRemaining.textContent = locked
    ? "Daily paper loss limit reached. Stop paper trading for today."
    : fmt(remaining) + " daily loss capacity remaining";

  recordBtn.disabled = locked || recordBusy;
  recordBtn.textContent = locked ? "Daily limit reached" : "Record";
}

const recordBtn = document.getElementById("recordBtn");

recordBtn.addEventListener("click", () => {
  checkNewDay();
  updateRisk();

  if (recordBusy || -realised >= DAILY_LIMIT) {
    return;
  }

  const field = document.getElementById("paperLoss");
  const value = Number(field.value);

  if (field.value.trim() === "" || !Number.isFinite(value)) {
    alert("Enter a valid paper-trade P&L.");
    return;
  }

  recordBusy = true;

  realised += value;
  field.value = "";

  updateRisk();

  // Prevent accidental duplicate clicks.
  setTimeout(() => {
    recordBusy = false;
    updateRisk();
  }, 800);
});

document.getElementById("resetBtn").addEventListener("click", () => {
  if (confirm("Reset today's local paper-trading tracker?")) {
    realised = 0;
    saveToday();
    updateRisk();
  }
});

function updateMarketStatus() {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: INDIA_TIMEZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);

  const get = type => parts.find(p => p.type === type)?.value;

  const day = get("weekday");
  const mins = Number(get("hour")) * 60 + Number(get("minute"));

  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(day);
  const open = weekday && mins >= 555 && mins < 930;

  document.getElementById("marketStatus").textContent =
    open ? "Market session window" : "Outside market session";
}

// Initial dashboard update
updateMarketStatus();
updateRisk();

// Browser notifications
document.getElementById("notifyBtn").addEventListener("click", async () => {
  const out = document.getElementById("notifyStatus");

  if (!("Notification" in window)) {
    out.textContent = "This browser does not support notifications.";
    return;
  }

  const permission = await Notification.requestPermission();

  out.textContent =
    permission === "granted"
      ? "Permission granted. Backend push alerts are still required for reliable screen-off delivery."
      : "Notification permission: " + permission;

  if (permission === "granted") {
    new Notification("AI Trading Assistant", {
      body: "Demo notifications enabled. Live market alerts are not connected."
    });
  }
});

// Service worker
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(error => {
    console.warn("Service worker registration failed:", error);
  });
}
