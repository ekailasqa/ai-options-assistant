(() => {
"use strict";
const BACKEND = "https://ai-trading-backend.ekailaskeshavpatil.workers.dev";
const SESSION_KEY = "aiOptionsKiteSessionV8";
const $ = id => document.getElementById(id);
const fmt = n => Number.isFinite(Number(n)) ? Number(n).toLocaleString("en-IN",{maximumFractionDigits:2}) : "—";
function panel() {
 if ($("autoMarketPanel")) return;
 const host = document.querySelector("main") || document.body;
 const el=document.createElement("section"); el.id="autoMarketPanel"; el.className="panel";
 el.innerHTML=`<style>
 #autoMarketPanel{margin:18px 0;padding:18px;border:1px solid #334155;border-radius:16px;background:var(--card,#101827);color:var(--text,#e5e7eb)}
 #autoMarketPanel .auto-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
 #autoMarketPanel .auto-card{padding:14px;border-radius:12px;background:rgba(127,127,127,.12)}
 #autoMarketPanel .auto-card h3{margin:0 0 8px} #autoMarketPanel .auto-big{font-size:1.5rem;font-weight:750}
 #autoMarketPanel .auto-muted{opacity:.72;font-size:.86rem;line-height:1.45}
 #autoMarketPanel .auto-status{font-weight:700}
 </style><h2>V10.3 Automatic Market Intelligence</h2>
 <p class="auto-muted">NIFTY + BANK NIFTY · Kite read-only snapshots · rule-based analysis · paper only. Auto-refresh every 60 seconds while this page is open.</p>
 <div id="autoStatus" class="auto-status">Waiting for Zerodha read-only session…</div>
 <div class="auto-grid">
  <article class="auto-card"><h3>NIFTY</h3><div id="autoNiftySpot" class="auto-big">—</div><div id="autoNiftyStats" class="auto-muted">Awaiting data</div><p id="autoNiftyDecision">NO TRADE</p></article>
  <article class="auto-card"><h3>BANK NIFTY</h3><div id="autoBankSpot" class="auto-big">—</div><div id="autoBankStats" class="auto-muted">Awaiting data</div><p id="autoBankDecision">NO TRADE</p></article>
 </div>
 <p class="auto-muted">Technical EMA/VWAP/RSI are not inferred from option quotes. This release uses spot LTP and option-chain OI only; it will show NO TRADE when those inputs do not provide sufficient confirmation. VWAP is not available for index spot without valid volume. No broker order routes exist.</p>`;
 host.insertBefore(el,host.children[1]||null);
}
function analyse(m) {
 const chain=m.chain||[], ce=chain.filter(x=>x.type==="CE"&&Number.isFinite(Number(x.oi))), pe=chain.filter(x=>x.type==="PE"&&Number.isFinite(Number(x.oi)));
 const ceOi=ce.reduce((s,x)=>s+Number(x.oi),0), peOi=pe.reduce((s,x)=>s+Number(x.oi),0);
 const pcr=ceOi?peOi/ceOi:null;
 const topCe=ce.reduce((a,b)=>!a||b.oi>a.oi?b:a,null), topPe=pe.reduce((a,b)=>!a||b.oi>a.oi?b:a,null);
 const fresh=m.spotTimestamp && Date.now()-Date.parse(m.spotTimestamp)<180000 && Date.now()-Date.parse(m.spotTimestamp)>=-60000;
 let decision="NO TRADE", reason="Spot trend confirmation and consecutive OI snapshots are required.";
 if(!fresh) reason="Exchange spot timestamp is missing or stale.";
 else if(pcr!==null && pcr<0.8) reason="PCR is low, but price trend confirmation is missing.";
 else if(pcr!==null && pcr>1.2) reason="PCR is elevated, but price trend confirmation is missing.";
 return {pcr,ceOi,peOi,topCe,topPe,decision,reason,fresh};
}
async function refresh() {
 const sid=sessionStorage.getItem(SESSION_KEY);
 if(!sid){$("autoStatus").textContent="Connect Zerodha read-only in the existing connection panel first.";return;}
 $("autoStatus").textContent="Fetching NIFTY and BANK NIFTY snapshots…";
 try{
  const res=await fetch(BACKEND+"/api/zerodha/auto-market",{headers:{Accept:"application/json",Authorization:"Bearer "+sid},cache:"no-store"});
  const data=await res.json(); if(!res.ok) throw new Error(data.error||"Worker request failed");
  for(const m of data.markets||[]){
   const a=analyse(m), p=m.symbol==="NIFTY"?"Nifty":"Bank";
   $("auto"+p+"Spot").textContent=fmt(m.spot);
   $("auto"+p+"Stats").textContent=`Expiry ${m.expiry} · ATM ${m.atmStrike} · PCR ${a.pcr===null?"—":a.pcr.toFixed(2)} · CE OI ${fmt(a.ceOi)} · PE OI ${fmt(a.peOi)} · ${a.fresh?"spot timestamp fresh":"spot timestamp stale"}`;
   $("auto"+p+"Decision").textContent=a.decision+" — "+a.reason;
  }
  $("autoStatus").textContent="Last automatic refresh: "+new Date(data.fetchedAt).toLocaleTimeString("en-IN")+" · both instruments fetched from Kite.";
 }catch(e){$("autoStatus").textContent="Automatic analysis unavailable: "+e.message;}
}
panel(); refresh(); setInterval(refresh,60000);
})();
