const DAILY_LIMIT = 500;
let realised = 0;
const fmt = n => "₹" + Math.abs(n).toLocaleString("en-IN");
function updateRisk(){
  document.getElementById("lossValue").textContent = (realised < 0 ? "−" : "") + fmt(realised);
  const loss = Math.max(0, -realised);
  document.getElementById("lossMeter").style.width = Math.min(100, loss / DAILY_LIMIT * 100) + "%";
  const remaining = Math.max(0, DAILY_LIMIT - loss);
  document.getElementById("lossRemaining").textContent = fmt(remaining) + " daily loss capacity remaining";
  if(loss >= DAILY_LIMIT) document.getElementById("lossRemaining").textContent = "Daily paper loss limit reached. Stop paper trading for today.";
}
document.getElementById("recordBtn").addEventListener("click",()=>{
  const field=document.getElementById("paperLoss");
  const value=Number(field.value);
  if(!field.value || !Number.isFinite(value)){alert("Enter a valid paper-trade P&L.");return;}
  realised += value; field.value=""; updateRisk();
});
document.getElementById("resetBtn").addEventListener("click",()=>{
  if(confirm("Reset the local paper-trading tracker?")){realised=0;updateRisk();}
});
function updateMarketStatus(){
  const now=new Date();
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const get=t=>parts.find(p=>p.type===t)?.value;
  const day=get("weekday"), mins=Number(get("hour"))*60+Number(get("minute"));
  const weekday=["Mon","Tue","Wed","Thu","Fri"].includes(day);
  const open=weekday && mins>=555 && mins<930;
  document.getElementById("marketStatus").textContent=open?"Market session window":"Outside market session";
}
updateMarketStatus(); updateRisk();
document.getElementById("notifyBtn").addEventListener("click",async()=>{
  const out=document.getElementById("notifyStatus");
  if(!("Notification" in window)){out.textContent="This browser does not support notifications.";return;}
  const permission=await Notification.requestPermission();
  out.textContent=permission==="granted"?"Permission granted. Backend push alerts are still required for reliable screen-off delivery.":"Notification permission: "+permission;
  if(permission==="granted") new Notification("AI Trading Assistant",{body:"Demo notifications enabled. Live market alerts are not connected."});
});
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").catch(()=>{});
