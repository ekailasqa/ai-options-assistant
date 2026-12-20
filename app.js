
/* ==========================================
   AI OPTIONS TRADING ASSISTANT
   PAPER TRADING - INDIA
   ========================================== */

// CONFIGURATION
const DAILY_LIMIT = 500;
const INDIA_TIMEZONE = "Asia/Kolkata";
const STORAGE_PREFIX = "paperRealised:";

let todayKey = getIndiaDateKey();
let realised = loadToday();
let recordBusy = false;


// ==========================================
// DATE MANAGEMENT
// ==========================================

function getIndiaDateKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type =>
    parts.find(p => p.type === type).value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function storageKey() {
  return STORAGE_PREFIX + todayKey;
}

function loadToday() {
  try {
    const saved = localStorage.getItem(storageKey());

    if (saved === null) return 0;

    const value = Number(saved);

    return Number.isFinite(value) ? value : 0;

  } catch (error) {
    console.error("Storage read error:", error);
    return 0;
  }
}

function saveToday() {
  try {
    localStorage.setItem(
      storageKey(),
      String(realised)
    );

  } catch (error) {
    console.error("Storage save error:", error);
    alert("Unable to save data in browser storage.");
  }
}

function checkNewDay() {
  const currentDate = getIndiaDateKey();

  if (currentDate !== todayKey) {
    todayKey = currentDate;
    realised = loadToday();
  }
}


// ==========================================
// FORMATTING
// ==========================================

function fmt(number) {
  return "₹" +
    Math.abs(number).toLocaleString("en-IN");
}


// ==========================================
// DAILY RISK MANAGEMENT
// ==========================================

function updateRisk() {

  checkNewDay();

  saveToday();

  const lossValue =
    document.getElementById("lossValue");

  const lossMeter =
    document.getElementById("lossMeter");

  const lossRemaining =
    document.getElementById("lossRemaining");

  const recordBtn =
    document.getElementById("recordBtn");

  const loss = Math.max(0, -realised);

  const remaining = Math.max(
    0,
    DAILY_LIMIT - loss
  );

  const locked = loss >= DAILY_LIMIT;

  // Display realised P&L
  lossValue.textContent =
    (realised < 0 ? "−" : "") +
    fmt(realised);

  // Update progress meter
  lossMeter.style.width =
    Math.min(
      100,
      (loss / DAILY_LIMIT) * 100
    ) + "%";

  // Remaining daily capacity
  lossRemaining.textContent = locked
    ? "Daily paper loss limit reached. Stop paper trading for today."
    : fmt(remaining) +
      " daily loss capacity remaining";

  // Disable recording at the loss limit
  recordBtn.disabled =
    locked || recordBusy;

  recordBtn.textContent = locked
    ? "Daily limit reached"
    : "Record";
}


// ==========================================
// RECORD PAPER TRADE
// ==========================================

const recordBtn =
  document.getElementById("recordBtn");

recordBtn.addEventListener("click", () => {

  checkNewDay();
  updateRisk();

  // Block additional entries after daily limit
  if (
    recordBusy ||
    -realised >= DAILY_LIMIT
  ) {
    return;
  }

  const field =
    document.getElementById("paperLoss");

  const value = Number(field.value);

  // Validate input
  if (
    field.value.trim() === "" ||
    !Number.isFinite(value)
  ) {
    alert("Enter a valid paper-trade P&L.");
    return;
  }

  // Calculate proposed cumulative P&L
  const proposed = realised + value;

  const proposedLoss = Math.max(
    0,
    -proposed
  );

  // HARD DAILY LOSS PROTECTION
  if (proposedLoss > DAILY_LIMIT) {

    alert(
      "Trade rejected!\n\n" +
      "Daily loss limit: ₹500\n" +
      "Remaining capacity: " +
      fmt(Math.max(0, DAILY_LIMIT + realised)) +
      "\n\nThis entry exceeds your daily loss limit."
    );

    field.value = "";
    return;
  }

  // Prevent accidental double click
  recordBusy = true;

  // Save new cumulative P&L
  realised = proposed;

  field.value = "";

  updateRisk();

  // Re-enable button after processing
  setTimeout(() => {
    recordBusy = false;
    updateRisk();
  }, 800);

});


// ==========================================
// RESET DAILY TRACKER
// ==========================================

document
  .getElementById("resetBtn")
  .addEventListener("click", () => {

    if (
      confirm(
        "Reset today's local paper-trading tracker?"
      )
    ) {

      checkNewDay();

      realised = 0;

      saveToday();

      updateRisk();

      alert("Today's paper tracker has been reset.");
    }

  });


// ==========================================
// INDIAN MARKET SESSION MONITOR
// ==========================================

function updateMarketStatus() {

  const now = new Date();

  const parts =
    new Intl.DateTimeFormat("en-GB", {
      timeZone: INDIA_TIMEZONE,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(now);

  const get = type =>
    parts.find(p => p.type === type)?.value;

  const day = get("weekday");

  const hour = Number(get("hour"));
  const minute = Number(get("minute"));

  const totalMinutes =
    hour * 60 + minute;

  const weekday = [
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri"
  ].includes(day);

  // NSE regular market session
  const marketOpen =
    weekday &&
    totalMinutes >= 555 &&
    totalMinutes < 930;

  const marketStatus =
    document.getElementById("marketStatus");

  marketStatus.textContent =
    marketOpen
      ? "Market session window"
      : "Outside market session";
}


// ==========================================
// BROWSER NOTIFICATIONS
// ==========================================

document
  .getElementById("notifyBtn")
  .addEventListener("click", async () => {

    const output =
      document.getElementById("notifyStatus");

    if (!("Notification" in window)) {

      output.textContent =
        "This browser does not support notifications.";

      return;
    }

    try {

      const permission =
        await Notification.requestPermission();

      if (permission === "granted") {

        output.textContent =
          "Browser notifications enabled. Live market alerts are not connected.";

        new Notification(
          "AI Trading Assistant",
          {
            body:
              "Demo notifications enabled. No live market feed is connected."
          }
        );

      } else {

        output.textContent =
          "Notification permission: " + permission;

      }

    } catch (error) {

      output.textContent =
        "Unable to enable notifications.";

      console.error(error);

    }

  });


// ==========================================
// SERVICE WORKER REGISTRATION
// ==========================================

if (
  "serviceWorker" in navigator &&
  location.protocol.startsWith("http")
) {

  window.addEventListener("load", () => {

    navigator.serviceWorker
      .register("./sw.js")
      .catch(error => {

        console.error(
          "Service worker registration failed:",
          error
        );

      });

  });

}


// ==========================================
// INITIAL DASHBOARD LOAD
// ==========================================

updateMarketStatus();

updateRisk();

