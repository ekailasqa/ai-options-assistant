/**
 * AI Options Assistant V10.6.8 — Cloudflare Worker
 * Zerodha Kite Connect: READ-ONLY endpoints only.
 *
 * Required Worker settings:
 *   Secrets: KITE_API_KEY, KITE_API_SECRET
 *   Variable: FRONTEND_ORIGIN = https://ekailasqa.github.io
 *   KV binding: KITE_SESSIONS
 *
 * Register this exact redirect URL in Zerodha Kite Connect:
 *   https://ai-trading-backend.ekailaskeshavpatil.workers.dev/auth/zerodha/callback
 *
 * This Worker never exposes the API secret or access token to the browser.
 * It does not implement any order placement/modification/cancellation route.
 */

const APP_CONFIG = Object.freeze({
  application: "AI Options Assistant",
  version: "10.6.8",
  broker: "Zerodha",
  markets: ["NIFTY 50"],
  liveMarketData: "quote_snapshots",
  paperTrading: false,
  realOrdersEnabled: false,
  capital: 10000,
  dailyLossLimit: 500,
  riskPerTrade: 150,
  maxTradesPerDay: 3
});

const KITE_API = "https://api.kite.trade";
const KITE_LOGIN = "https://kite.zerodha.com/connect/login?v=3";
const STATE_COOKIE = "kite_oauth_state";
const SESSION_TTL = 60 * 60 * 24;



async function getHistoricalReplayDefaults(env, accessToken) {
  const today = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const index = await getIndexInstrumentToken(env, accessToken, "NIFTY 50");
  const end = `${today} 23:59:59`;
  const fromDate = new Date(Date.now() - 21 * 86400000);
  const from = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(fromDate) + " 00:00:00";
  const q = new URLSearchParams({from,to:end});
  const daily = await kiteGet(`/instruments/historical/${index.token}/day?${q.toString()}`,env,accessToken);
  const candles = daily.data?.candles;
  const sessions = Array.isArray(candles) ? candles.map(c => normalizeKiteTimestamp(c[0]).slice(0,10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today).sort() : [];
  if (!sessions.length) throw new Error("Kite did not return a completed NIFTY daily candle in the recent date range.");
  const marketDate = sessions[sessions.length - 1];

  const cacheKey = "instrument-master:NFO:all:v3";
  let rows;
  const cached = await env.KITE_SESSIONS.get(cacheKey);
  if (cached) { try { rows = JSON.parse(cached); } catch { rows = null; } }
  if (!Array.isArray(rows) || !rows.length) {
    const response = await fetch(`${KITE_API}/instruments/NFO`, {headers:{"X-Kite-Version":"3","Authorization":`token ${env.KITE_API_KEY}:${accessToken}`}});
    if (!response.ok) throw new Error(`NFO instrument master failed (HTTP ${response.status}).`);
    rows = parseKiteCsv(await response.text()).filter(r=>r.segment==="NFO-OPT" && r.exchange==="NFO" && (r.instrument_type==="CE"||r.instrument_type==="PE"));
    await env.KITE_SESSIONS.put(cacheKey,JSON.stringify(rows),{expirationTtl:86400});
  }
  const expiries = [...new Set(rows.filter(r=>String(r.tradingsymbol||"").startsWith("NIFTY") && /^\d{4}-\d{2}-\d{2}$/.test(String(r.expiry||"")) && r.expiry >= marketDate).map(r=>r.expiry))].sort();
  const expiry = expiries.find(d => {
    const contracts = rows.filter(r=>String(r.tradingsymbol||"").startsWith("NIFTY") && r.expiry===d);
    return contracts.some(r=>r.instrument_type==="CE") && contracts.some(r=>r.instrument_type==="PE");
  });
  if (!expiry) throw new Error(`No currently listed NIFTY expiry on or after historical session ${marketDate}. Select an expiry manually.`);
  return {marketDate,expiry,source:"Kite latest completed NIFTY daily candle + currently listed NIFTY contracts",todayIST:today};
}

async function getNiftyHistoricalReplay(env, accessToken, date, expiry) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Date must use YYYY-MM-DD.");
  if (date >= new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())) {
    throw new Error("Choose a completed historical trading date.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || expiry < date) throw new Error("Expiry must be on or after the selected historical date.");

  const cacheKey = "instrument-master:NFO:all:v3";
  let rows;
  const cached = await env.KITE_SESSIONS.get(cacheKey);
  if (cached) { try { rows = JSON.parse(cached); } catch { rows = null; } }
  if (!Array.isArray(rows) || !rows.length) {
    const response = await fetch(`${KITE_API}/instruments/NFO`, {headers:{"X-Kite-Version":"3","Authorization":`token ${env.KITE_API_KEY}:${accessToken}`}});
    if (!response.ok) throw new Error(`NFO instrument master failed (HTTP ${response.status}).`);
    rows = parseKiteCsv(await response.text()).filter(r=>r.segment==="NFO-OPT" && r.exchange==="NFO" && (r.instrument_type==="CE"||r.instrument_type==="PE"));
    await env.KITE_SESSIONS.put(cacheKey,JSON.stringify(rows),{expirationTtl:86400});
  }
  const contracts = rows.filter(r=>String(r.tradingsymbol||"").startsWith("NIFTY") && r.expiry===expiry);
  if (!contracts.length) throw new Error(`No NIFTY option contracts for expiry ${expiry} in Kite instrument master. Historical replay cannot proceed with guessed tokens.`);

  const index = await getIndexInstrumentToken(env, accessToken, "NIFTY 50");
  const stamp = `${date} 09:15:00`, end = `${date} 15:30:00`;
  const q = new URLSearchParams({from:stamp,to:end,oi:"1"});
  const indexResult = await kiteGet(`/instruments/historical/${index.token}/5minute?${q.toString()}`,env,accessToken);
  const indexRows = indexResult.data?.candles;
  if (!Array.isArray(indexRows) || indexRows.length < 20) throw new Error(`Insufficient NIFTY 5-minute candles for ${date}. Kite returned ${indexRows?.length||0}.`);

  const underlying = indexRows.map(r=>({timestamp:normalizeKiteTimestamp(r[0]),open:Number(r[1]),high:Number(r[2]),low:Number(r[3]),close:Number(r[4]),volume:Number(r[5]||0)}))
    .filter(c=>c.timestamp && [c.open,c.high,c.low,c.close].every(Number.isFinite)).sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp));
  const firstSpot = underlying[0]?.close;
  const strikes = [...new Set(contracts.map(r=>Number(r.strike)).filter(Number.isFinite))].sort((a,b)=>a-b);
  const atm = strikes.reduce((best,v)=>Math.abs(v-firstSpot)<Math.abs(best-firstSpot)?v:best,strikes[0]);
  const ce = contracts.filter(r=>r.instrument_type==="CE" && Number(r.strike)>atm).sort((a,b)=>Number(a.strike)-Number(b.strike)).slice(0,5);
  const pe = contracts.filter(r=>r.instrument_type==="PE" && Number(r.strike)<atm).sort((a,b)=>Number(b.strike)-Number(a.strike)).slice(0,5);
  if (ce.length!==5 || pe.length!==5) throw new Error(`Historical expiry ${expiry} does not contain five OTM contracts per side around first-candle ATM ${atm}.`);

  const fetchContract = async instrument => {
    const params = new URLSearchParams({from:stamp,to:end,oi:"1"});
    const result = await kiteGet(`/instruments/historical/${instrument.instrument_token}/5minute?${params.toString()}`,env,accessToken);
    const candles = result.data?.candles;
    if (!Array.isArray(candles)) throw new Error(`No historical candles returned for ${instrument.tradingsymbol}.`);
    return {symbol:instrument.tradingsymbol,strike:Number(instrument.strike),type:instrument.instrument_type,candles:candles.map(r=>({
      timestamp:normalizeKiteTimestamp(r[0]),open:Number(r[1]),high:Number(r[2]),low:Number(r[3]),close:Number(r[4]),volume:Number(r[5]||0),oi:r[6]==null?null:Number(r[6])
    })).filter(c=>c.timestamp && Number.isFinite(c.close))};
  };
  const selected=[...ce,...pe];
  const contractResults=[];
  for(let i=0;i<selected.length;i+=3) contractResults.push(...await Promise.all(selected.slice(i,i+3).map(fetchContract)));
  const bySymbol=new Map(contractResults.map(c=>[c.symbol,c]));
  const aligned=(type)=>selected.filter(x=>x.instrument_type===type).map(x=>bySymbol.get(x.tradingsymbol));
  const ceData=aligned("CE"), peData=aligned("PE");
  const mapByTime=arr=>new Map(arr.map(c=>[c.timestamp,c]));
  const ceMaps=ceData.map(c=>mapByTime(c.candles)), peMaps=peData.map(c=>mapByTime(c.candles));
  const rowsOut=underlying.map((bar,i)=>{
    const getValues=maps=>maps.map(m=>m.get(bar.timestamp)).filter(Boolean);
    const cc=getValues(ceMaps), pp=getValues(peMaps);
    const prev= i>0 ? underlying[i-1] : null;
    const cePairs=ceMaps.map(m=>({current:m.get(bar.timestamp),previous:prev?m.get(prev.timestamp):null}));
    const pePairs=peMaps.map(m=>({current:m.get(bar.timestamp),previous:prev?m.get(prev.timestamp):null}));
    const ceRise=cePairs.filter(x=>x.current&&x.previous&&x.current.close>x.previous.close).length;
    const peRise=pePairs.filter(x=>x.current&&x.previous&&x.current.close>x.previous.close).length;
    const sumOi=a=>a.length===5&&a.every(x=>x&&Number.isFinite(x.oi))?a.reduce((s,x)=>s+x.oi,0):null;
    const ceOi=sumOi(cePairs.map(x=>x.current)),peOi=sumOi(pePairs.map(x=>x.current));
    const prevCeOi=sumOi(cePairs.map(x=>x.previous)),prevPeOi=sumOi(pePairs.map(x=>x.previous));
    const prior=underlying.slice(Math.max(0,i-5),i);
    const priorHigh=prior.length===5?Math.max(...prior.map(x=>x.high)):null;
    const priorLow=prior.length===5?Math.min(...prior.map(x=>x.low)):null;
    const closes=underlying.slice(0,i+1).map(x=>x.close);
    const ema20=calcEma(closes,20),prevEma20=calcEma(closes.slice(0,-1),20),rsi14=calcRsi(closes,14);
    const breakoutUp=priorHigh!=null && bar.close>priorHigh;
    const breakoutDown=priorLow!=null && bar.close<priorLow;
    const emaRising=ema20!=null&&prevEma20!=null&&ema20>prevEma20;
    const emaFalling=ema20!=null&&prevEma20!=null&&ema20<prevEma20;
    const priceBull=ema20!=null&&bar.close>ema20&&emaRising;
    const priceBear=ema20!=null&&bar.close<ema20&&emaFalling;
    const rsiBull=rsi14!=null&&rsi14>55, rsiBear=rsi14!=null&&rsi14<45;
    const previous=underlying[i-1];
    const touchBars=underlying.slice(Math.max(0,i-3),i);
    const tolerance=ema20==null?0:ema20*0.0015;
    const bullishTouch=ema20!=null&&touchBars.some(c=>c.low<=ema20+tolerance&&c.close>=ema20-tolerance);
    const bearishTouch=ema20!=null&&touchBars.some(c=>c.high>=ema20-tolerance&&c.close<=ema20+tolerance);
    const bullPullback=!!previous&&bullishTouch&&bar.close>bar.open&&bar.close>previous.high&&priceBull;
    const bearPullback=!!previous&&bearishTouch&&bar.close<bar.open&&bar.close<previous.low&&priceBear;
    const ceSetup=(breakoutUp&&priceBull&&rsiBull)||bullPullback;
    const peSetup=(breakoutDown&&priceBear&&rsiBear)||bearPullback;
    const ceSetupType=breakoutUp&&priceBull&&rsiBull?"BREAKOUT":bullPullback?"PULLBACK":"NONE";
    const peSetupType=breakoutDown&&priceBear&&rsiBear?"BREAKOUT":bearPullback?"PULLBACK":"NONE";
    const ceQualified=ceSetup&&ceRise>=3, peQualified=peSetup&&peRise>=3;
    const avgClose=arr=>arr.length===5?arr.reduce((sum,x)=>sum+x.close,0)/5:null;
    const ceAvgPremium=avgClose(cc),peAvgPremium=avgClose(pp);
    const futureAt=(bars)=>underlying[i+bars]||null;
    const outcome=(side,bars,basePremium,contracts,baseOi)=>{
      const future=futureAt(bars);
      const futureContracts=contracts.map((m)=>m.get(future?.timestamp)).filter(Boolean);
      const futurePremium=avgClose(futureContracts);
      return future?{spotPoints:Number((future.close-bar.close).toFixed(2)),directionalPoints:Number(((side==="CE"?1:-1)*(future.close-bar.close)).toFixed(2)),premiumPct:basePremium!=null&&futurePremium!=null&&basePremium>0?Number(((futurePremium-basePremium)/basePremium*100).toFixed(2)):null,completeContracts:futureContracts.length}:null;
    };
    const outcomes={};
    for(const horizon of [3,6,12]){
      outcomes[horizon]={ce:outcome("CE",horizon,ceAvgPremium,ceMaps,ceOi),pe:outcome("PE",horizon,peAvgPremium,peMaps,peOi)};
    }
    return {timestamp:bar.timestamp,spot:bar.close,ema20,rsi14,breakoutUp,breakoutDown,
      cePriceSetup:ceSetup,pePriceSetup:peSetup,ceSetupType,peSetupType,
      cePremiumRising:ceRise,pePremiumRising:peRise,ceContracts:cc.length,peContracts:pp.length,
      ceQualified,peQualified,ceAvgPremium,peAvgPremium,
      ceOiDelta:ceOi!=null&&prevCeOi!=null?ceOi-prevCeOi:null,peOiDelta:peOi!=null&&prevPeOi!=null?peOi-prevPeOi:null,
      outcomes};
  });
  return {date,expiry,atmReference:atm,atmMethod:"Nearest strike to first NIFTY 5-minute candle close; fixed five OTM contracts per side for this replay",
    contractCount:contractResults.length,underlyingCount:underlying.length,ce:ceData.map(c=>({symbol:c.symbol,strike:c.strike,candleCount:c.candles.length})),
    pe:peData.map(c=>({symbol:c.symbol,strike:c.strike,candleCount:c.candles.length})),
    rows:rowsOut,limitations:["Fixed contract set selected from first-candle ATM; it does not roll strikes intraday.","Premium breadth counts contracts whose premium rose versus the immediately previous 5-minute candle; validation requires at least 3 of 5 on the signal side.","Both five-candle breakout and EMA20 pullback/reversal setups are checked; OI is descriptive context and is not a standalone trigger.","3/6/12-candle outcomes use subsequent NIFTY close and the average close of the fixed five-contract basket; they are not executable fills and exclude bid/ask, slippage, brokerage and taxes.","Signals near the end of the session may not have a complete forward outcome window."] ,fetchedAt:new Date().toISOString()};
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.FRONTEND_ORIGIN || "https://ekailasqa.github.io";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, allowedOrigin) });
    }

    try {
      if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
        return json({
          status: "online",
          application: APP_CONFIG.application,
          version: APP_CONFIG.version,
          broker: APP_CONFIG.broker,
          paperTrading: false,
          realOrdersEnabled: APP_CONFIG.realOrdersEnabled,
          zerodhaRoutes: [
            "/auth/zerodha/login",
            "/auth/zerodha/callback",
            "/api/zerodha/summary",
            "/api/zerodha/market",
            "/api/zerodha/auto-market",
            "/api/zerodha/nifty-otm",
            "/api/zerodha/historical-replay",
            "/api/zerodha/historical-replay/defaults",
            "/api/zerodha/session"
          ]
        }, 200, origin, allowedOrigin);
      }

      if (url.pathname.startsWith("/api/") && !isAllowedOrigin(origin, allowedOrigin)) {
        return json({ error: "Origin not allowed" }, 403, origin, allowedOrigin);
      }

      if (request.method === "GET" && url.pathname === "/auth/zerodha/login") {
        return startLogin(env);
      }

      if (request.method === "GET" && url.pathname === "/auth/zerodha/callback") {
        return finishLogin(request, env);
      }

      if (request.method === "GET" && url.pathname === "/api/zerodha/status") {
        const session = await getSession(request, env);
        return json({
          connected: Boolean(session),
          broker: "Zerodha",
          mode: "read_only"
        }, 200, origin, allowedOrigin);
      }

      if (request.method === "GET" && url.pathname === "/api/zerodha/summary") {
        const session = await getSession(request, env);
        if (!session) {
          return json({ connected: false, error: "Zerodha session not found. Please connect again." },
            401, origin, allowedOrigin);
        }

        const [profile, margins, holdings, positions] = await Promise.all([
          kiteGet("/user/profile", env, session.accessToken),
          kiteGet("/user/margins", env, session.accessToken),
          kiteGet("/portfolio/holdings", env, session.accessToken),
          kiteGet("/portfolio/positions", env, session.accessToken)
        ]);

        return json({
          connected: true,
          mode: "read_only",
          profile: profile.data || {},
          margins: margins.data || {},
          holdings: holdings.data || [],
          positions: positions.data || { net: [], day: [] },
          riskSettings: {
            capital: APP_CONFIG.capital,
            dailyLossLimit: APP_CONFIG.dailyLossLimit,
            riskPerTrade: APP_CONFIG.riskPerTrade,
            maxTradesPerDay: APP_CONFIG.maxTradesPerDay
          },
          paperTrading: false,
          realOrdersEnabled: false
        }, 200, origin, allowedOrigin);
      }

      if (request.method === "GET" && url.pathname === "/api/zerodha/market") {
        const session = await getSession(request, env);
        if (!session) return json({ connected: false, error: "Please connect Zerodha again." }, 401, origin, allowedOrigin);
        const market = await getNiftyOptionSnapshot(env, session.accessToken);
        return json({ connected: true, mode: "read_only_quote_snapshot", ...market }, 200, origin, allowedOrigin);
      }
      
      if (request.method === "GET" && url.pathname === "/api/zerodha/auto-market") {
        const session = await getSession(request, env);
        if (!session) return json({ connected: false, error: "Please connect Zerodha again." }, 401, origin, allowedOrigin);
        const markets = await getAutomaticMarketSnapshots(env, session.accessToken);
        return json({ connected: true, mode: "read_only_automatic_analysis_inputs", fetchedAt: new Date().toISOString(), markets }, 200, origin, allowedOrigin);
      }

      if (request.method === "GET" && url.pathname === "/api/zerodha/nifty-otm") {
        const session = await getSession(request, env);
        if (!session) return json({ connected: false, error: "Please connect Zerodha again." }, 401, origin, allowedOrigin);
        const result = await getNiftyTopFiveOtm(env, session.accessToken);
        return json({ connected: true, mode: "read_only_nifty_top5_otm", ...result }, 200, origin, allowedOrigin);
      }

      if (request.method === "GET" && url.pathname === "/api/zerodha/historical-replay/defaults") {
        const session = await getSession(request, env);
        if (!session) return json({connected:false,error:"Please connect Zerodha again."},401,origin,allowedOrigin);
        const defaults = await getHistoricalReplayDefaults(env,session.accessToken);
        return json({connected:true,mode:"read_only_historical_replay_defaults",...defaults},200,origin,allowedOrigin);
      }

      if (request.method === "GET" && url.pathname === "/api/zerodha/historical-replay") {
        const session = await getSession(request, env);
        if (!session) return json({connected:false,error:"Please connect Zerodha again."},401,origin,allowedOrigin);
        const date = url.searchParams.get("date") || "";
        const expiry = url.searchParams.get("expiry") || "";
        const result = await getNiftyHistoricalReplay(env,session.accessToken,date,expiry);
        return json({connected:true,mode:"read_only_historical_replay",...result},200,origin,allowedOrigin);
      }

      if (request.method === "DELETE" && url.pathname === "/api/zerodha/session") {
        const session = await getSession(request, env);
        if (session) {
          // Best-effort invalidation at Zerodha; always clear our local session.
          await fetch(`${KITE_API}/session/token`, {
            method: "DELETE",
            headers: {
              "X-Kite-Version": "3",
              "Authorization": `token ${env.KITE_API_KEY}:${session.accessToken}`
            }
          }).catch(() => {});
          await env.KITE_SESSIONS.delete(`session:${session.id}`);
        }
        return new Response(JSON.stringify({ connected: false, message: "Disconnected" }), {
          status: 200,
          headers: {
            ...corsHeaders(origin, allowedOrigin),
            "Content-Type": "application/json"
          }
        });
      }

      // Explicitly refuse trading endpoints. This backend is read-only.
      if (/\/(orders?|trades?|gtt|mf\/orders?)(\/|$)/i.test(url.pathname)) {
        return json({ error: "Trading actions are disabled. This integration is read-only." },
          403, origin, allowedOrigin);
      }

      return json({ error: "Endpoint not found" }, 404, origin, allowedOrigin);
    } catch (error) {
      return json({ error: safeError(error) }, 500, origin, allowedOrigin);
    }
  }
};

async function startLogin(env) {
  requireConfig(env);
  const state = randomToken();
  const loginUrl = new URL(KITE_LOGIN);
  loginUrl.searchParams.set("api_key", env.KITE_API_KEY);
  // Zerodha returns redirect_params to the registered redirect URL.
  loginUrl.searchParams.set("redirect_params", new URLSearchParams({ state }).toString());

  return new Response(null, {
    status: 302,
    headers: {
      "Location": loginUrl.toString(),
      "Set-Cookie": `${STATE_COOKIE}=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`,
      "Cache-Control": "no-store"
    }
  });
}

async function finishLogin(request, env) {
  requireConfig(env);
  const url = new URL(request.url);
  const requestToken = url.searchParams.get("request_token");
  const status = url.searchParams.get("status");
  const returnedState = url.searchParams.get("state");
  const cookieState = getCookie(request, STATE_COOKIE);

  if (status !== "success" || !requestToken) {
    return callbackPage("Zerodha login was not completed. Please return to the app and try again.", false);
  }
  if (!cookieState || !returnedState || cookieState !== returnedState) {
    return callbackPage("Login security check failed. Please start the connection again.", false);
  }

  const checksum = await sha256(`${env.KITE_API_KEY}${requestToken}${env.KITE_API_SECRET}`);
  const body = new URLSearchParams({
    api_key: env.KITE_API_KEY,
    request_token: requestToken,
    checksum
  });

  const response = await fetch(`${KITE_API}/session/token`, {
    method: "POST",
    headers: { "X-Kite-Version": "3", "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const result = await response.json();

  if (!response.ok || result.status !== "success" || !result.data?.access_token) {
    return callbackPage("Zerodha token exchange failed. Check your Kite API settings and redirect URL.", false);
  }

  const id = randomToken();
  await env.KITE_SESSIONS.put(
    `session:${id}`,
    JSON.stringify({
      accessToken: result.data.access_token,
      userId: result.data.user_id || "",
      userName: result.data.user_name || "",
      createdAt: new Date().toISOString()
    }),
    { expirationTtl: SESSION_TTL }
  );

  const frontend = env.FRONTEND_URL || "https://ekailasqa.github.io/ai-options-assistant/";
  // The opaque, short-lived session ID is delivered in the URL fragment.
  // Fragments are not sent to web servers or referrers. The frontend should
  // move it to sessionStorage and send it as Authorization: Bearer <id>.
  const redirect = `${frontend.replace(/#.*$/, "")}#kite_session=${encodeURIComponent(id)}`;
  return new Response(successHtml(redirect), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Set-Cookie": clearCookie(STATE_COOKIE)
    }
  });
}

async function getSession(request, env) {
  if (!env.KITE_SESSIONS) throw new Error("Cloudflare KV binding KITE_SESSIONS is missing.");
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer ([a-f0-9]{64})$/i);
  const id = match ? match[1] : "";
  if (!id) return null;
  const raw = await env.KITE_SESSIONS.get(`session:${id}`);
  if (!raw) return null;
  return { id, ...JSON.parse(raw) };
}

async function kiteGet(path, env, accessToken) {
  const response = await fetch(`${KITE_API}${path}`, {
    headers: {
      "X-Kite-Version": "3",
      "Authorization": `token ${env.KITE_API_KEY}:${accessToken}`
    }
  });
  const result = await response.json();
  if (!response.ok || result.status !== "success") {
    const message = result.message || "Kite API request failed";
    throw new Error(message);
  }
  return result;
}


function normalizeKiteTimestamp(value) {
  if (value == null || value === "") return null;
  let date;
  if (typeof value === "number" || (typeof value === "string" && /^\d+(\.\d+)?$/.test(value.trim()))) {
    const raw = Number(value);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    date = new Date(raw < 1e12 ? raw * 1000 : raw);
  } else {
    const text = String(value).trim();
    const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);
    // Kite timezone-less quote timestamps are India Standard Time.
    date = new Date(hasTimezone ? text : text.replace(" ", "T") + "+05:30");
  }
  // Reject epoch/default placeholders and impossible historical market timestamps.
  return Number.isFinite(date.getTime()) && date.getTime() >= Date.UTC(2000, 0, 1)
    ? date.toISOString() : null;
}

function firstValidKiteTimestamp(...values) {
  for (const value of values) {
    const normalized = normalizeKiteTimestamp(value);
    if (normalized) return normalized;
  }
  return null;
}


function todayIstDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
}

// Daily instrument-master cache: expiry selection must follow Kite's current
// contract list, not a stale list retained across a trading-date rollover.
async function getNfoOptionRows(env, accessToken) {
  const todayIST = todayIstDate();
  const cacheKey = `instrument-master:NFO:options:v4:${todayIST}`;
  let rows;
  const cached = await env.KITE_SESSIONS.get(cacheKey);
  if (cached) {
    try { rows = JSON.parse(cached); } catch { rows = null; }
  }
  if (!Array.isArray(rows) || !rows.length) {
    const response = await fetch(`${KITE_API}/instruments/NFO`, {
      headers: { "X-Kite-Version": "3", "Authorization": `token ${env.KITE_API_KEY}:${accessToken}` }
    });
    if (!response.ok) throw new Error(`NFO instrument master failed (HTTP ${response.status}).`);
    rows = parseKiteCsv(await response.text()).filter(r =>
      r.segment === "NFO-OPT" && r.exchange === "NFO" &&
      (r.instrument_type === "CE" || r.instrument_type === "PE") &&
      /^\d{4}-\d{2}-\d{2}$/.test(String(r.expiry || "")) &&
      Number.isFinite(Number(r.strike)) && String(r.tradingsymbol || "")
    );
    if (!rows.length) throw new Error("Kite NFO instrument master contains no valid NIFTY option records.");
    await env.KITE_SESSIONS.put(cacheKey, JSON.stringify(rows), { expirationTtl: 60 * 60 * 12 });
  }
  return { rows, todayIST, cacheKey };
}

function selectNearestNiftyExpiry(rows, todayIST) {
  const niftyRows = rows.filter(r =>
    String(r.tradingsymbol || "").startsWith("NIFTY") && r.expiry >= todayIST
  );
  const expiries = [...new Set(niftyRows.map(r => r.expiry))].sort();
  for (const expiry of expiries) {
    const contracts = niftyRows.filter(r => r.expiry === expiry);
    const hasCe = contracts.some(r => r.instrument_type === "CE");
    const hasPe = contracts.some(r => r.instrument_type === "PE");
    if (hasCe && hasPe) return { expiry, contracts };
  }
  throw new Error("No valid unexpired NIFTY expiry with both CE and PE contracts was found in Kite instrument master.");
}

async function getNiftyOptionSnapshot(env, accessToken) {
  const master = await getNfoOptionRows(env, accessToken);
  const selected = selectNearestNiftyExpiry(master.rows, master.todayIST);
  const rows = selected.contracts;
  const expiry = selected.expiry;
  const spotResult = await kiteGet("/quote?i=NSE%3ANIFTY%2050", env, accessToken);
  const spotQuote = spotResult.data?.["NSE:NIFTY 50"] || {};
  const spot = spotQuote.last_price;
  if (!Number.isFinite(spot)) throw new Error("NIFTY spot quote is not available from Kite.");
  const strikeValues = [...new Set(rows.filter(r => r.expiry === expiry).map(r => Number(r.strike)).filter(Number.isFinite))].sort((a,b)=>a-b);
  const atm = strikeValues.reduce((best, value) => Math.abs(value-spot) < Math.abs(best-spot) ? value : best, strikeValues[0]);
  const nearby = strikeValues.filter(v => Math.abs(v-atm) <= 250);
  const chosen = rows.filter(r => r.expiry === expiry && nearby.includes(Number(r.strike)));
  const symbols = chosen.map(r => `NFO:${r.tradingsymbol}`);
  const params = new URLSearchParams(); symbols.forEach(x => params.append("i", x));
  const quoteResult = await kiteGet(`/quote?${params.toString()}`, env, accessToken);
  const chain = chosen.map(r => {
    const q = quoteResult.data?.[`NFO:${r.tradingsymbol}`] || {};
    return { strike: Number(r.strike), type: r.instrument_type, symbol: r.tradingsymbol,
      ltp: q.last_price ?? null, change: q.net_change ?? null, volume: q.volume ?? null,
      oi: q.oi ?? q.open_interest ?? null, oiDayHigh: q.oi_day_high ?? null, oiDayLow: q.oi_day_low ?? null,
      exchangeTimestamp: firstValidKiteTimestamp(q.timestamp, q.last_trade_time),
      exchangeTimestampSource: normalizeKiteTimestamp(q.timestamp) ? "timestamp" : (normalizeKiteTimestamp(q.last_trade_time) ? "last_trade_time_reference" : "unavailable"),
      lastTradeTimestamp: normalizeKiteTimestamp(q.last_trade_time) };
  }).sort((a,b)=>a.strike-b.strike || a.type.localeCompare(b.type));
  const spotExchangeTimestamp = firstValidKiteTimestamp(spotQuote.timestamp, spotQuote.last_trade_time);
  const spotExchangeTimestampSource = normalizeKiteTimestamp(spotQuote.timestamp) ? "timestamp" : (normalizeKiteTimestamp(spotQuote.last_trade_time) ? "last_trade_time_reference" : "unavailable");
  const exchangeTimes = [spotExchangeTimestamp, ...chain.map(q => q.exchangeTimestamp)]
    .map(value => value ? new Date(value).getTime() : NaN)
    .filter(value => Number.isFinite(value));
  // Use the oldest available timestamp so one fresh contract cannot mask stale chain quotes.
  const exchangeDataTimestamp = exchangeTimes.length
    ? new Date(Math.min(...exchangeTimes)).toISOString()
    : null;
  return { underlying: "NIFTY 50", spot, expiry, expirySelection: "nearest_unexpired_from_current_kite_instrument_master",
    atmStrike: atm, fetchedAt: new Date().toISOString(), exchangeDataTimestamp, exchangeDataTimestampSource: "oldest available timestamp across displayed NIFTY ±250-point option chain and spot; may fall back to last_trade_time outside session", spotExchangeTimestamp, spotExchangeTimestampSource, chain };
}


function isNseRegularSessionNow(now = new Date()) {
  const weekday = new Intl.DateTimeFormat("en-US", {timeZone:"Asia/Kolkata",weekday:"short"}).format(now);
  const parts = new Intl.DateTimeFormat("en-GB", {timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now).split(":").map(Number);
  const minutes = parts[0] * 60 + parts[1];
  return ["Mon","Tue","Wed","Thu","Fri"].includes(weekday) && minutes >= 555 && minutes < 930;
}
function spotTimestampForBaseline(quote) {
  return firstValidKiteTimestamp(quote?.timestamp, quote?.last_trade_time);
}

async function getNiftyTopFiveOtm(env, accessToken) {
  const master = await getNfoOptionRows(env, accessToken);
  const selected = selectNearestNiftyExpiry(master.rows, master.todayIST);
  const expiry = selected.expiry;
  const contracts = selected.contracts;
  const spotKey = "NSE:NIFTY 50";
  const spotResult = await kiteGet(`/quote?i=${encodeURIComponent(spotKey)}`, env, accessToken);
  const spotQuote = spotResult.data?.[spotKey] || {};
  const spot = Number(spotQuote.last_price);
  if (!Number.isFinite(spot) || spot <= 0) throw new Error("NIFTY spot quote is unavailable.");
  const strikes = [...new Set(contracts.map(r => Number(r.strike)).filter(Number.isFinite))].sort((a,b)=>a-b);
  if (!strikes.length) throw new Error("No valid NIFTY strikes found for the nearest expiry.");
  const atmStrike = strikes.reduce((best, value) => Math.abs(value-spot) < Math.abs(best-spot) ? value : best, strikes[0]);
  const ce = contracts.filter(r => r.instrument_type === "CE" && Number(r.strike) > atmStrike).sort((a,b)=>Number(a.strike)-Number(b.strike)).slice(0,5);
  const pe = contracts.filter(r => r.instrument_type === "PE" && Number(r.strike) < atmStrike).sort((a,b)=>Number(b.strike)-Number(a.strike)).slice(0,5);
  const chosen = [...ce, ...pe];
  if (ce.length !== 5 || pe.length !== 5) throw new Error(`Nearest expiry does not contain five OTM contracts on each side (CE ${ce.length}/5, PE ${pe.length}/5).`);
  const params = new URLSearchParams(); chosen.forEach(r => params.append("i", `NFO:${r.tradingsymbol}`));
  const quoteResult = await kiteGet(`/quote?${params.toString()}`, env, accessToken);
  const contractsOut = chosen.map(r => {
    const q = quoteResult.data?.[`NFO:${r.tradingsymbol}`] || {};
    return { symbol:r.tradingsymbol, strike:Number(r.strike), type:r.instrument_type, ltp:q.last_price ?? null,
      oi:q.oi ?? q.open_interest ?? null, volume:q.volume ?? null,
      exchangeTimestamp:firstValidKiteTimestamp(q.timestamp,q.last_trade_time),
      timestampSource:normalizeKiteTimestamp(q.timestamp)?"timestamp":(normalizeKiteTimestamp(q.last_trade_time)?"last_trade_time_reference":"unavailable") };
  });
  const byType = type => contractsOut.filter(x=>x.type===type).sort((a,b)=>type==="CE"?a.strike-b.strike:b.strike-a.strike);
  const calls = byType("CE"), puts = byType("PE");
  const totalCeOi = calls.reduce((n,x)=>n+(Number(x.oi)||0),0);
  const totalPeOi = puts.reduce((n,x)=>n+(Number(x.oi)||0),0);
  const pcr = totalCeOi > 0 ? totalPeOi/totalCeOi : null;
  const snapshotAt = new Date().toISOString();
  const sessionDate = master.todayIST;
  const baselineKey = `nifty-otm-oi:${sessionDate}:${expiry}`;
  let previous = null;
  const old = await env.KITE_SESSIONS.get(baselineKey);
  if (old) { try { previous = JSON.parse(old); } catch { previous = null; } }
  const priorMap = previous?.oiBySymbol || {};
  const priorLtpMap = previous?.ltpBySymbol || {};
  const sessionWindow = isNseRegularSessionNow();
  const spotBaselineTimestamp = spotTimestampForBaseline(spotQuote);
  const quoteTimes = [spotBaselineTimestamp, ...contractsOut.map(x => x.exchangeTimestamp)].filter(Boolean).map(x => Date.parse(x)).filter(Number.isFinite);
  const quoteFresh = quoteTimes.length === 11 && quoteTimes.every(t => {
    const age = (Date.now() - t) / 1000;
    return age >= 0 && age <= 180;
  });
  const priorAt = previous?.capturedAt ? Date.parse(previous.capturedAt) : NaN;
  const previousFreshSameSession = previous?.sessionDate === sessionDate && Number.isFinite(priorAt) &&
    (Date.now() - priorAt) >= 0 && (Date.now() - priorAt) <= 180000;
  const baselineUsable = sessionWindow && quoteFresh && previousFreshSameSession;
  const withDelta = contractsOut.map(x => {
    const priorOi = Number(priorMap[x.symbol]);
    const priorLtp = Number(priorLtpMap[x.symbol]);
    const oiValid = baselineUsable && x.oi != null && Number.isFinite(Number(x.oi)) && Number.isFinite(priorOi);
    const ltpValid = baselineUsable && x.ltp != null && Number.isFinite(Number(x.ltp)) && Number(x.ltp) > 0 && Number.isFinite(priorLtp) && priorLtp > 0;
    const deltaLtp = ltpValid ? Number(x.ltp)-priorLtp : null;
    return {...x,
      deltaOi: oiValid ? Number(x.oi)-priorOi : null,
      deltaOiBasis: oiValid ? "same_session_consecutive_refresh" : (sessionWindow ? "baseline_pending_or_quote_stale" : "outside_session_suppressed"),
      deltaLtp: ltpValid ? deltaLtp : null,
      premiumChangePct: ltpValid ? (deltaLtp/priorLtp)*100 : null,
      premiumChangeBasis: ltpValid ? "same_session_consecutive_refresh_same_contract" : (sessionWindow ? "baseline_pending_or_quote_stale" : "outside_session_suppressed")};
  });
  const oiBySymbol = Object.fromEntries(contractsOut.filter(x=>x.oi != null && Number.isFinite(Number(x.oi))).map(x=>[x.symbol,Number(x.oi)]));
  const ltpBySymbol = Object.fromEntries(contractsOut.filter(x=>x.ltp != null && Number.isFinite(Number(x.ltp)) && Number(x.ltp)>0).map(x=>[x.symbol,Number(x.ltp)]));
  // Never overwrite the session baseline with closed-market or stale exchange quotes.
  if (sessionWindow && quoteFresh) {
    await env.KITE_SESSIONS.put(baselineKey, JSON.stringify({capturedAt:snapshotAt,sessionDate,oiBySymbol,ltpBySymbol}), {expirationTtl:60*60*36});
  }
  const spotTimestamp = firstValidKiteTimestamp(spotQuote.timestamp,spotQuote.last_trade_time);
  const allTimes = [spotTimestamp,...contractsOut.map(x=>x.exchangeTimestamp)].filter(Boolean).map(x=>new Date(x).getTime()).filter(Number.isFinite);
  return {underlying:"NIFTY 50",spot,atmStrike,expiry,expirySelection:"nearest_unexpired_from_current_kite_instrument_master",sessionDate,fetchedAt:snapshotAt,spotTimestamp,
    oldestExchangeTimestamp:allTimes.length?new Date(Math.min(...allTimes)).toISOString():null,
    pcr,oiScope:"five nearest OTM CE + five nearest OTM PE; excludes ATM and all other strikes",
    totalCeOi,totalPeOi,ce:withDelta.filter(x=>x.type==="CE").sort((a,b)=>a.strike-b.strike),
    pe:withDelta.filter(x=>x.type==="PE").sort((a,b)=>b.strike-a.strike),
    sessionWindow,baselineUsable,quoteFresh,deltaOiNote:"ΔOI and premium changes are calculated only between fresh exchange snapshots in the same NSE session. Closed-session and stale comparisons are suppressed; this is not exchange-reported daily ΔOI."};
}

async function getAutomaticMarketSnapshots(env, accessToken) {
  let nifty;
  try {
    nifty = await getUnderlyingSnapshot(env, accessToken, "NIFTY", "NSE:NIFTY 50");
  } catch (error) {
    nifty = {symbol:"NIFTY",indicators:{interval:"5minute",candleCount:0,ema20:null,rsi14:null,vwap:null,vwapStatus:"UNAVAILABLE",valid:false,error:String(error?.message||error).slice(0,240),diagnostic:{retrievalStatus:"REQUEST_FAILED"}}};
  }
  const indicators = await getIndexIndicators(env, accessToken, "NIFTY 50").catch(error => ({indicators:{interval:"5minute",candleCount:0,ema20:null,rsi14:null,vwap:null,vwapStatus:"UNAVAILABLE",valid:false,error:String(error?.message||error).slice(0,240),diagnostic:{retrievalStatus:"REQUEST_FAILED"}}}));
  nifty.symbol = "NIFTY";
  nifty.indicators = indicators.indicators || indicators;
  return [nifty];
}

// Resolve the NSE index instrument token from Kite's instrument master; never guess tokens.
async function getIndexInstrumentToken(env, accessToken, symbol) {
  const key = "instrument-master:NSE:indices:v2";
  let rows;
  const cached = await env.KITE_SESSIONS.get(key);
  if (cached) { try { rows = JSON.parse(cached); } catch { rows = null; } }
  let cacheSource = "KV";
  if (!Array.isArray(rows) || !rows.length) {
    cacheSource = "Kite instrument master";
    const response = await fetch(`${KITE_API}/instruments/NSE`, {
      headers: { "X-Kite-Version": "3", "Authorization": `token ${env.KITE_API_KEY}:${accessToken}` }
    });
    if (!response.ok) throw new Error(`NSE instrument master request failed (HTTP ${response.status}).`);
    const csv = await response.text();
    rows = parseKiteCsv(csv).filter(r => String(r.segment || "").toUpperCase() === "INDICES");
    if (!rows.length) throw new Error("NSE instrument master returned no INDICES rows; check Kite instrument-master response.");
    await env.KITE_SESSIONS.put(key, JSON.stringify(rows), { expirationTtl: 86400 });
  }
  const wanted = String(symbol).trim().toUpperCase();
  const found = rows.find(r => String(r.tradingsymbol || "").trim().toUpperCase() === wanted) ||
    rows.find(r => String(r.name || "").trim().toUpperCase() === wanted);
  const token = Number(found?.instrument_token);
  if (!Number.isSafeInteger(token) || token <= 0) {
    const available = rows.filter(r => /NIFTY/.test(`${r.tradingsymbol || ""} ${r.name || ""}`.toUpperCase()))
      .map(r => `${r.tradingsymbol || "?"}/${r.name || "?"}`).slice(0, 12).join(", ");
    throw new Error(`Kite index token not found for ${symbol}. Matching index symbols: ${available || "none"}.`);
  }
  return { token, tradingsymbol: found.tradingsymbol || symbol, name: found.name || symbol, cacheSource };
}

// Kite CSV fields can contain quoted commas; use a small RFC-4180-compatible row parser.
function parseKiteCsv(csv) {
  const lines = String(csv || "").trim().split(/\r?\n/);
  if (!lines.length || !lines[0]) return [];
  const parseRow = line => {
    const out = []; let value = "", quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') { value += '"'; i++; }
        else quoted = !quoted;
      } else if (ch === "," && !quoted) { out.push(value); value = ""; }
      else value += ch;
    }
    out.push(value); return out;
  };
  const headers = parseRow(lines.shift());
  return lines.filter(Boolean).map(line => {
    const cols = parseRow(line), row = {};
    headers.forEach((h, i) => row[h] = cols[i] ?? "");
    return row;
  });
}

function calcEma(values, period) {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (const value of values.slice(period)) ema = value * k + ema * (1 - k);
  return ema;
}

function calcRsi(values, period = 14) {
  if (values.length <= period) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change; else losses -= change;
  }
  let avgGain = gains / period, avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(change, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-change, 0)) / period;
  }
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

function calculateIndicators(candles) {
  const closes = candles.map(c => Number(c.close));
  const ema20 = calcEma(closes, 20);
  const rsi14 = calcRsi(closes, 14);
  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const intraday = candles.filter(c => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(c.timestamp)) === todayIst);
  const volumeValid = intraday.length > 0 && intraday.every(c => Number.isFinite(Number(c.volume)) && Number(c.volume) >= 0);
  const volumeTotal = volumeValid ? intraday.reduce((sum, c) => sum + Number(c.volume), 0) : 0;
  const vwap = volumeValid && volumeTotal > 0
    ? intraday.reduce((sum, c) => sum + ((Number(c.high) + Number(c.low) + Number(c.close)) / 3) * Number(c.volume), 0) / volumeTotal
    : null;
  const last = candles[candles.length - 1];
  const lastTime = last ? new Date(last.timestamp).getTime() + 5 * 60 * 1000 : NaN;
  const rawAgeSeconds = Number.isFinite(lastTime) ? Math.floor((Date.now() - lastTime) / 1000) : null;
  const ageSeconds = rawAgeSeconds != null && rawAgeSeconds >= -60 ? Math.max(0, rawAgeSeconds) : null;
  const previousEma20 = closes.length > 20 ? calcEma(closes.slice(0, -1), 20) : null;
  const recentCandles = candles.slice(-12).map(c => ({ timestamp: c.timestamp, open: c.open, high: c.high, low: c.low, close: c.close }));
  return { interval: "5minute", candleCount: candles.length, lastCandleAt: last?.timestamp || null,
    lastCandleCompletedAt: Number.isFinite(lastTime) ? new Date(lastTime).toISOString() : null,
    candleTimestampSource: "Kite historical 5minute candle timestamp + 5 minutes (completed bar)",
    candleAgeSeconds: ageSeconds, ema20, previousEma20, rsi14, vwap, vwapStatus: vwap == null ? "UNAVAILABLE_VALID_VOLUME_REQUIRED" : "AVAILABLE",
    close: last?.close ?? null, recentCandles,
    valid: candles.length >= 30 && Number.isFinite(ema20) && Number.isFinite(rsi14) && ageSeconds != null && ageSeconds <= 900 };
}

async function getIndexIndicators(env, accessToken, symbol) {
  const resolved = await getIndexInstrumentToken(env, accessToken, symbol);
  const now = new Date();
  const from = new Date(now.getTime() - 7 * 86400000);
  const stamp = d => {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d);
    const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
  };
  const fromText = stamp(from), toText = stamp(now);
  const query = new URLSearchParams({ from: fromText, to: toText, oi: "0" });
  const endpoint = `/instruments/historical/${resolved.token}/5minute?${query.toString()}`;
  const result = await kiteGet(endpoint, env, accessToken);
  const raw = result.data?.candles;
  if (!Array.isArray(raw)) throw new Error(`Kite historical response for ${symbol} did not contain data.candles (instrument ${resolved.token}).`);
  const candleMap = new Map();
  let rejected = 0;
  const rejectionReasons = { timestamp: 0, ohlcv: 0, shape: 0 };
  let firstRawRow = null;
  for (const row of raw) {
    if (firstRawRow === null) firstRawRow = row;
    // Kite historical candles are normally arrays: [timestamp, open, high, low, close, volume, oi].
    // Accept object-shaped rows as a defensive compatibility path as well.
    const isArray = Array.isArray(row);
    const timestampRaw = isArray ? row?.[0] : (row?.date ?? row?.timestamp);
    const candle = {
      timestamp: normalizeKiteTimestamp(timestampRaw),
      open: Number(isArray ? row?.[1] : row?.open),
      high: Number(isArray ? row?.[2] : row?.high),
      low: Number(isArray ? row?.[3] : row?.low),
      close: Number(isArray ? row?.[4] : row?.close),
      volume: Number(isArray ? row?.[5] : row?.volume)
    };
    if (!isArray && (!row || typeof row !== "object")) { rejected++; rejectionReasons.shape++; continue; }
    if (!candle.timestamp) { rejected++; rejectionReasons.timestamp++; continue; }
    const validOhlcv = [candle.open,candle.high,candle.low,candle.close,candle.volume].every(Number.isFinite) &&
      candle.open > 0 && candle.high > 0 && candle.low > 0 && candle.close > 0 && candle.high >= candle.low &&
      candle.high >= Math.max(candle.open,candle.close) && candle.low <= Math.min(candle.open,candle.close) && candle.volume >= 0;
    if (!validOhlcv) { rejected++; rejectionReasons.ohlcv++; continue; }
    candleMap.set(candle.timestamp, candle);
  }
  const nowMs = Date.now();
  const allValid = [...candleMap.values()].sort((a,b)=>new Date(a.timestamp)-new Date(b.timestamp));
  // Ignore the currently forming five-minute bar; indicators use completed bars only.
  const candles = allValid.filter(c => new Date(c.timestamp).getTime() + 5 * 60 * 1000 <= nowMs);
  const indicators = calculateIndicators(candles);
  return { ...indicators, diagnostic: {
    symbol, instrumentToken: resolved.token, instrumentSymbol: resolved.tradingsymbol,
    instrumentName: resolved.name, instrumentMasterSource: resolved.cacheSource,
    endpointInterval: "5minute", requestedFromIST: fromText, requestedToIST: toText,
    rawCandleCount: raw.length, validCandleCount: allValid.length,
    completedCandleCount: candles.length, rejectedCandleCount: rejected,
    lastRawTimestamp: raw.length ? String(Array.isArray(raw[raw.length - 1]) ? raw[raw.length - 1]?.[0] ?? "" : raw[raw.length - 1]?.date ?? raw[raw.length - 1]?.timestamp ?? "") : null,
    firstRawRowSample: firstRawRow,
    rejectionReasons,
    lastCompletedTimestamp: candles.length ? candles[candles.length - 1].timestamp : null,
    retrievalStatus: raw.length ? (candles.length ? "CANDLES_RECEIVED" : "NO_VALID_COMPLETED_CANDLES") : "EMPTY_CANDLE_ARRAY"
  }};
}

async function getUnderlyingSnapshot(env, accessToken, prefix, quoteSymbol) {
  if (prefix !== "NIFTY") throw new Error(`Unsupported underlying ${prefix}; this app is NIFTY-only.`);
  const master = await getNfoOptionRows(env, accessToken);
  const selected = selectNearestNiftyExpiry(master.rows, master.todayIST);
  const relevant = selected.contracts;
  const expiry = selected.expiry;
  const spotResult = await kiteGet(`/quote?i=${encodeURIComponent(quoteSymbol)}`, env, accessToken);
  const spotQuote = spotResult.data?.[quoteSymbol] || {};
  const spot = Number(spotQuote.last_price);
  if (!Number.isFinite(spot)) throw new Error(`${quoteSymbol} spot quote unavailable.`);
  const strikeValues = [...new Set(relevant.filter(r=>r.expiry===expiry).map(r=>Number(r.strike)).filter(Number.isFinite))].sort((a,b)=>a-b);
  const atm = strikeValues.reduce((best,v)=>Math.abs(v-spot)<Math.abs(best-spot)?v:best,strikeValues[0]);
  const chosen = relevant.filter(r=>r.expiry===expiry && Math.abs(Number(r.strike)-atm)<=500);
  const params = new URLSearchParams(); chosen.forEach(r=>params.append("i",`NFO:${r.tradingsymbol}`));
  const quoteResult = await kiteGet(`/quote?${params.toString()}`, env, accessToken);
  const chain = chosen.map(r=>{
    const q=quoteResult.data?.[`NFO:${r.tradingsymbol}`]||{};
    return {strike:Number(r.strike),type:r.instrument_type,ltp:q.last_price??null,oi:q.oi??q.open_interest??null,
      exchangeTimestamp:firstValidKiteTimestamp(q.timestamp,q.last_trade_time),
      exchangeTimestampSource:normalizeKiteTimestamp(q.timestamp)?"timestamp":(normalizeKiteTimestamp(q.last_trade_time)?"last_trade_time_reference":"unavailable"),
      lastTradeTimestamp:normalizeKiteTimestamp(q.last_trade_time)};
  }).sort((a,b)=>a.strike-b.strike || a.type.localeCompare(b.type));
  const stamp = firstValidKiteTimestamp(spotQuote.timestamp,spotQuote.last_trade_time);
  const spotTimestampSource = normalizeKiteTimestamp(spotQuote.timestamp)?"timestamp":(normalizeKiteTimestamp(spotQuote.last_trade_time)?"last_trade_time_reference":"unavailable");
  const exchangeTimes = [stamp, ...chain.map(q => q.exchangeTimestamp)]
    .map(value => value ? new Date(value).getTime() : NaN)
    .filter(value => Number.isFinite(value));
  // Keep the market-specific conservative timestamp explicit; do not confuse it with fetchedAt.
  const exchangeDataTimestamp = exchangeTimes.length
    ? new Date(Math.min(...exchangeTimes)).toISOString()
    : null;
  return {symbol:prefix,quoteSymbol,spot,expiry,atmStrike:atm,spotTimestamp:stamp,spotTimestampSource,exchangeDataTimestamp,exchangeDataTimestampSource:"oldest available timestamp across this market ATM ±₹500 option chain and spot; may fall back to last_trade_time outside session",chain};
}

function requireConfig(env) {
  if (!env.KITE_API_KEY || !env.KITE_API_SECRET) {
    throw new Error("Missing KITE_API_KEY or KITE_API_SECRET Worker secret.");
  }
  if (!env.KITE_SESSIONS) throw new Error("Cloudflare KV binding KITE_SESSIONS is missing.");
}

function corsHeaders(origin, allowedOrigin) {
  const permitted = isAllowedOrigin(origin, allowedOrigin);
  return {
    "Access-Control-Allow-Origin": permitted ? origin : allowedOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  };
}

function isAllowedOrigin(origin, allowedOrigin) {
  return !origin || origin === allowedOrigin;
}

function json(data, status, origin, allowedOrigin, extra = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      ...corsHeaders(origin, allowedOrigin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extra
    }
  });
}

function getCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const item = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}

function clearCookie(name) {
  return `${name}=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0`;
}

function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

function callbackPage(message, success) {
  return new Response(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Zerodha connection</title></head><body style="font-family:Arial,sans-serif;background:#101827;color:#fff;padding:32px"><h2>${success ? "Connected" : "Connection not completed"}</h2><p>${message}</p></body></html>`, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function successHtml(redirect) {
  const safeRedirect = JSON.stringify(redirect);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Zerodha connected</title></head><body style="font-family:Arial,sans-serif;background:#101827;color:#fff;padding:32px"><h2>Zerodha connected successfully</h2><p>Your read-only session is ready. Returning to the AI Trading Assistant…</p><script>setTimeout(()=>location.replace(${safeRedirect}),1200)</script><p><a style="color:#8ab4ff" href=${safeRedirect}>Return to app</a></p></body></html>`;
}

function safeError(error) {
  const message = String(error?.message || "Unexpected backend error");
  // Do not send tokens, secrets, or raw upstream response bodies to the browser.
  if (/secret|access.?token|request.?token|checksum/i.test(message)) {
    return "Zerodha connection error. Check Worker secrets and Kite settings.";
  }
  return message.slice(0, 180);
}
