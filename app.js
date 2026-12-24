"use strict";
/* Family Giving Tracker: a static page over a Google Sheet.
   Data model (tabs): Gifts, Organizations, Config. Rows are found by Gift ID, never by row number. */
const CFG = window.GT_CONFIG;
const PARAMS = new URLSearchParams(location.search);
const DEMO = PARAMS.has("demo");
// ?sheet=<id> opens someone else's tracker sheet (one made with "Start your own tracker") instead of the one in config.js
const OWN = /^[\w-]{20,}$/.test(PARAMS.get("sheet") || "") ? PARAMS.get("sheet") : "";
const SHEET_ID = OWN || CFG.spreadsheetId;
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const API = SHEETS + "/" + SHEET_ID;
const OWNER = OWN ? "the sheet's owner" : "David";
const $ = (s, el) => (el || document).querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => (n ? "$" + Math.round(n).toLocaleString("en-US") : "–");
const pct = x => (x * 100).toFixed(1) + "%";
const num = v => (typeof v === "number" ? v : parseFloat(String(v || "").replace(/[$,]/g, "")) || 0);
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const colLetter = i => String.fromCharCode(65 + i);

const S = { token: null, gifts: [], orgs: {}, orgList: [], lists: {}, targets: {}, gcol: {}, year: new Date().getFullYear(), filters: { loc: "", veh: "", who: "", q: "" }, showAll: false, canEdit: true };

/* ---------- messages ---------- */
function say(text, err) { $("#msg").innerHTML = text ? `<div class="${err ? "err" : ""}">${esc(text)}</div>` : ""; }

/* ---------- auth ----------
   Google gives a browser-only page an access token that lasts an hour. To keep that from meaning "sign in again every
   hour", the page (1) keeps the token where every tab can use it, (2) remembers which Google account was used so
   Google can skip its account chooser, and (3) asks for a fresh token by itself when one is needed: Google's window
   opens and closes without a click as long as the person is still signed in to Google and has approved the tracker. */
let tokenClient, tokWait = null;
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
function keepToken(r) {
  S.token = r.access_token; S.tokExp = Date.now() + (r.expires_in - 60) * 1000;
  store.set("gt_tok", JSON.stringify({ t: S.token, x: S.tokExp })); store.set("gt_was", "1");
  rememberAccount();
}
function restoreToken() { // a token this tab or another tab got within the last hour
  try { const o = JSON.parse(store.get("gt_tok") || "null"); if (o && o.x > Date.now()) { S.token = o.t; S.tokExp = o.x; return true; } } catch (e) {}
  S.token = null; return false;
}
const tokenFresh = margin => !!S.token && S.tokExp - (margin || 0) > Date.now();
function requestToken() { // one Google request at a time; everyone waiting gets the same answer
  if (tokWait) return tokWait.p;
  if (!window.google || !google.accounts) return Promise.reject(new Error("Google sign-in has not loaded yet. Try again in a moment."));
  const done = (err, tok) => { const w = tokWait; tokWait = null; if (w) err ? w.rej(err) : w.res(tok); };
  tokenClient = tokenClient || google.accounts.oauth2.initTokenClient({
    client_id: CFG.clientId, scope: CFG.scope,
    callback: r => { if (r.error) { store.del("gt_hint"); return done(new Error("Sign-in failed: " + r.error)); } keepToken(r); done(null, S.token); },
    error_callback: e => { const blocked = !e || e.type !== "popup_closed";
      done(Object.assign(new Error(blocked ? "The browser blocked Google's sign-in window. Click again, or allow pop-ups for this page." : "The Google sign-in window was closed before it finished."), { blocked })); }
  });
  tokWait = {}; tokWait.p = new Promise((res, rej) => { tokWait.res = res; tokWait.rej = rej; });
  const p = tokWait.p, hint = store.get("gt_hint");
  tokenClient.requestAccessToken(hint ? { prompt: "", login_hint: hint } : { prompt: "" });
  return p;
}
async function rememberAccount() { // the email lets Google skip the account chooser next time; needs the Drive API enabled, harmless if it isn't
  if (store.get("gt_hint") || +store.get("gt_hint_tried") > Date.now() - 864e5) return;
  store.set("gt_hint_tried", String(Date.now()));
  try { const r = await fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)", { headers: { Authorization: "Bearer " + S.token } });
    if (r.ok) { const e = ((await r.json()).user || {}).emailAddress; if (e) store.set("gt_hint", e); } } catch (e) {}
}
function signIn() {
  if (DEMO) return start();
  say(""); return requestToken().then(start, e => say(e.message, true));
}
/* Renew when the person does something and the token has run out or is about to. Starting from a click or key press
   means the browser allows Google's window without any pop-up setting. */
function renewSoon() { if (!DEMO && store.get("gt_was") && S.gifts.length && !tokenFresh(5 * 60000) && !restoreTokenFresh()) requestToken().catch(() => {}); }
function restoreTokenFresh() { return restoreToken() && tokenFresh(5 * 60000); }
document.addEventListener("pointerdown", renewSoon, true); document.addEventListener("keydown", renewSoon, true);
async function api(path, opts, retried) {
  if (!tokenFresh() && !restoreToken()) await requestToken();
  const r = await fetch(API + path, Object.assign({}, opts, { headers: { Authorization: "Bearer " + S.token, "Content-Type": "application/json" } }));
  if (r.status === 401) {
    S.token = null; store.del("gt_tok");
    if (retried) throw new Error("Your sign-in expired. Reload the page and sign in again.");
    await requestToken(); return api(path, opts, true);
  }
  if (r.status === 403 || r.status === 404) { const e = new Error("This Google account can't do that on the sheet. View-only access can read but not change it."); e.status = r.status; throw e; }
  if (!r.ok) throw new Error("Sheets request failed (" + r.status + "): " + (await r.text()).slice(0, 200));
  return r.json();
}

/* ---------- load ---------- */
async function fetchTables() {
  if (DEMO) return demoTables();
  const q = ["Gifts!A1:Z", "Organizations!A1:Z", "Config!A1:Z"].map(r => "ranges=" + encodeURIComponent(r)).join("&");
  const j = await api("/values:batchGet?" + q + "&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING");
  return j.valueRanges.map(v => v.values || []);
}
function ingest(tables) {
  const [g, o, c] = tables;
  const oh = o[0] || []; S.orgs = {}; S.orgList = []; S.ocol = {}; oh.forEach((h, i) => (S.ocol[h] = i));
  o.slice(1).forEach(r => {
    const x = {}; oh.forEach((h, i) => (x[h] = r[i] == null ? "" : r[i]));
    if (x["Organization"]) { S.orgs[x["Organization"]] = x; S.orgList.push(x["Organization"]); }
  });
  S.orgList.sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  const gh = g[0] || []; S.gcol = {}; gh.forEach((h, i) => (S.gcol[h] = i));
  S.gifts = [];
  g.slice(1).forEach((r, i) => {
    const v = h => (r[S.gcol[h]] == null ? "" : r[S.gcol[h]]);
    if (!v("Organization")) return;
    const org = S.orgs[v("Organization")] || {};
    S.gifts.push({ id: String(v("Gift ID")), row: i + 2, year: num(v("Year")), org: v("Organization"),
      loc: org["Location"] || v("Location") || "", cat: org["Category"] || v("Category") || "", who: org["Directed by"] || v("Directed by") || "",
      proposed: num(v("Proposed ($)")), decision: v("Decision"), amount: num(v("Amount ($)")), vehicle: v("Vehicle"),
      pay: v("Payment status"), method: v("Method"), ref: String(v("Reference")), date: String(v("Date sent")), notes: v("Notes"), pledge: String(v("Pledge")) });
  });
  S.nextRow = g.length + 1;
  for (let i = 1; i < g.length; i++) if (!(g[i][S.gcol["Organization"]])) { S.nextRow = i + 1; break; }
  const ch = c[0] || []; S.lists = {}; S.targets = {};
  const tcol = ch.findIndex(h => h === "Soft target" || h === "Vehicle budget");
  ch.forEach((h, i) => { if (h && (tcol < 0 || i < tcol)) S.lists[h] = c.slice(1).map(r => r[i]).filter(x => x !== "" && x != null); });
  // Optional Config lists: "Vehicle methods" (one line per vehicle, "Vehicle: Method, Method") and "Switchable vehicles".
  // A sheet without them falls back to the settings in config.js.
  const vm = S.lists["Vehicle methods"]; S.vmethods = vm ? {} : (CFG.methods || {});
  (vm || []).forEach(line => { const i = String(line).indexOf(":"); if (i > 0) S.vmethods[String(line).slice(0, i).trim()] = String(line).slice(i + 1).split(",").map(x => x.trim()).filter(Boolean); });
  S.switchable = S.lists["Switchable vehicles"] || (vm ? [] : CFG.switchable || []);
  // Optional "Return addresses" column on the Config tab, anywhere in row 1: one cell per location, "Location: line | line | line".
  // "Other" covers every location without its own line. Kept in the sheet, not here, so the addresses stay out of this public code.
  const ri = ch.indexOf("Return addresses"); S.retaddr = {};
  if (ri >= 0) c.slice(1).forEach(r => { const line = String(r[ri] == null ? "" : r[ri]), i = line.indexOf(":");
    if (i > 0) S.retaddr[line.slice(0, i).trim()] = line.slice(i + 1).split(/\s*\|\s*|\n/).map(x => x.trim()).filter(Boolean); });
  readTargets();
}
function readTargets() {
  const c = S.tables[2], ch = c[0] || [], ti = ch.indexOf("Soft target"); S.targets = {};
  if (ti >= 0) { const yi = ch.findIndex((h, i) => i > ti && String(h) === String(S.year)); const col = yi >= 0 ? yi : ti + 1;
    c.slice(1).forEach(r => { if (r[ti] && typeof r[col] === "number") S.targets[r[ti]] = r[col]; }); }
  // optional per-vehicle budgets for the year: a "Vehicle budget" column with a column per year beside it
  const vi = ch.indexOf("Vehicle budget"); S.vbudget = {};
  if (vi >= 0) { const yi = ch.findIndex((h, i) => i > vi && String(h) === String(S.year)); if (yi >= 0) c.slice(1).forEach(r => { if (r[vi] && typeof r[yi] === "number") S.vbudget[r[vi]] = r[yi]; }); }
}
/* With the drive.file scope the page has no access to the sheet until the user grants it once through
   Google's picker. The picker is opened already showing only the giving sheet. */
function pickSheet() {
  return new Promise((resolve, reject) => {
    if (!window.gapi) return reject(new Error("Google's file picker has not loaded yet. Try again in a moment."));
    gapi.load("picker", () => {
      const view = new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS).setFileIds(SHEET_ID).setMode(google.picker.DocsViewMode.LIST);
      new google.picker.PickerBuilder().addView(view).setOAuthToken(S.token).setDeveloperKey(CFG.apiKey).setAppId(CFG.appId)
        .setTitle("Select the giving tracker sheet to give this page access")
        .setCallback(d => {
          if (d.action === google.picker.Action.PICKED) return d.docs.some(x => x.id === SHEET_ID) ? resolve() : reject(new Error("That was a different file. Choose the giving tracker sheet."));
          if (d.action === google.picker.Action.CANCEL) reject(new Error("No sheet was selected. If the list was empty, this Google account has not been given access to the giving sheet; ask " + OWNER + " to share it with you."));
        }).build().setVisible(true);
    });
  });
}
async function load() {
  say("Loading…");
  try {
    try { S.tables = await fetchTables(); }
    catch (e) { if (DEMO || !e.status) throw e; say("Choose the giving sheet in the Google window to continue."); await pickSheet(); say("Loading…"); S.tables = await fetchTables(); }
    ingest(S.tables); say("");
  } catch (e) {
    say(e.status ? "This Google account can't open the giving sheet. Ask " + OWNER + " to share it with you." : e.message, true);
    if (!S.gifts.length) $("#main").innerHTML = `<div id="signin"><p>The giving sheet isn't open yet.</p><button id="retry" class="primary">Try again</button></div>`;
    throw e;
  }
}
async function start() {
  if ($("#signin")) $("#signin").hidden = true;
  try { await load(); } catch (e) { return; }
  const years = [...new Set(S.gifts.map(g => g.year))].sort((a, b) => b - a);
  if (!years.length) years.push(new Date().getFullYear()); // a new, empty sheet
  if (!years.includes(S.year)) S.year = years[0];
  $("#year").innerHTML = years.map(y => `<option${y === S.year ? " selected" : ""}>${y}</option>`).join("");
  $("#nav").hidden = $("#controls").hidden = false;
  $("#sheetlink").hidden = $("#reload").hidden = DEMO; demoBar();
  $("#sheetlink").href = "https://docs.google.com/spreadsheets/d/" + SHEET_ID + "/edit";
  if (!location.hash) location.hash = "#decide"; else render();
}

/* ---------- writes ---------- */
const FIELD = { proposed: "Proposed ($)", decision: "Decision", amount: "Amount ($)", vehicle: "Vehicle", pay: "Payment status", method: "Method", ref: "Reference", date: "Date sent", notes: "Notes", pledge: "Pledge" };
async function saveGifts(changes) { // [{gift, fields:{key:value}}]
  if (!changes.length) return;
  if (!DEMO) {
    const ids = (await api("/values/" + encodeURIComponent("Gifts!A1:A") + "?valueRenderOption=UNFORMATTED_VALUE")).values.map(r => String(r[0] || ""));
    const data = [];
    for (const ch of changes) {
      const idx = ids.indexOf(ch.gift.id);
      if (idx < 1) throw new Error("Gift " + ch.gift.id + " was not found in the sheet. Reload and try again.");
      ch.gift.row = idx + 1;
      for (const k in ch.fields) data.push({ range: "Gifts!" + colLetter(S.gcol[FIELD[k]]) + ch.gift.row, values: [[ch.fields[k] === null ? "" : ch.fields[k]]] });
    }
    await api("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }) });
  }
  changes.forEach(ch => Object.assign(ch.gift, Object.fromEntries(Object.entries(ch.fields).map(([k, v]) => [k, v === null ? (["proposed", "amount"].includes(k) ? 0 : "") : v]))));
}
async function saveOrgField(name, header, value) {
  if (!DEMO) {
    if (S.ocol[header] == null) throw new Error("The Organizations tab has no " + header + " column.");
    const nc = colLetter(S.ocol["Organization"]);
    const names = (await api("/values/" + encodeURIComponent("Organizations!" + nc + "1:" + nc) + "?valueRenderOption=UNFORMATTED_VALUE")).values.map(r => String(r[0] || ""));
    const idx = names.indexOf(name);
    if (idx < 1) throw new Error(name + " was not found on the Organizations tab. Reload and try again.");
    await api("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data: [{ range: "Organizations!" + colLetter(S.ocol[header]) + (idx + 1), values: [[value]] }] }) });
  }
  if (S.orgs[name]) S.orgs[name][header] = value;
}
const saveOrgNote = (name, text) => saveOrgField(name, "Notes", text);
async function addOrg(o) { // o = {Organization, Location, Category, "Directed by", Notes, Status}
  if (S.orgs[o["Organization"]]) throw new Error(o["Organization"] + " is already on the Organizations tab.");
  if (!DEMO) {
    for (const h of Object.keys(o)) if (S.ocol[h] == null) throw new Error("The Organizations tab has no " + h + " column.");
    const ic = colLetter(S.ocol["Org ID"]), nc = colLetter(S.ocol["Organization"]);
    const j = await api("/values:batchGet?ranges=" + encodeURIComponent("Organizations!" + ic + "1:" + ic) + "&ranges=" + encodeURIComponent("Organizations!" + nc + "1:" + nc) + "&valueRenderOption=UNFORMATTED_VALUE");
    const ids = (j.valueRanges[0].values || []).map(r => String(r[0] || "")), names = (j.valueRanges[1].values || []).map(r => String(r[0] || ""));
    if (names.some(n => n.toLowerCase() === o["Organization"].toLowerCase())) throw new Error(o["Organization"] + " is already on the Organizations tab. Press Reload.");
    let row = Math.max(ids.length, names.length) + 1;
    for (let i = 1; i < names.length; i++) if (!names[i]) { row = i + 1; break; }
    const next = "O" + String(ids.reduce((m, x) => Math.max(m, parseInt(x.replace(/\D/g, ""), 10) || 0), 0) + 1).padStart(3, "0");
    const data = [["Org ID", next]].concat(Object.entries(o)).filter(([, v]) => v !== "").map(([h, v]) => ({ range: "Organizations!" + colLetter(S.ocol[h]) + row, values: [[v]] }));
    await api("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data }) });
  }
  S.orgs[o["Organization"]] = Object.assign({}, o); S.orgList.push(o["Organization"]); S.orgList.sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}
async function act(fn) { try { say("Saving…"); await fn(); await new Promise(r => setTimeout(r, 0)); /* let a Tab finish moving the cursor first */ say(""); render(); } catch (e) { say(e.message, true); } }
async function addGift(org, amount, vehicle, paid, extra) { // extra = {year, pledge, notes}
  const year = (extra && extra.year) || S.year, pledge = (extra && extra.pledge) || "", note = (extra && extra.notes) || ""; // paid = {method, ref, date} records a payment already made
  const maxId = S.gifts.reduce((m, g) => Math.max(m, parseInt(g.id.replace(/\D/g, ""), 10) || 0), 0);
  const id = "G" + String(maxId + 1).padStart(4, "0");
  const g = { id, year, org, loc: (S.orgs[org] || {})["Location"] || "", cat: (S.orgs[org] || {})["Category"] || "", who: (S.orgs[org] || {})["Directed by"] || "",
    proposed: paid ? 0 : amount, decision: paid ? "Approved" : "Proposed", amount: paid ? amount : 0, vehicle, pay: paid ? "Confirmed" : "", method: paid ? paid.method : "", ref: paid ? paid.ref : "", date: paid ? paid.date : "", notes: note, pledge };
  if (!DEMO) {
    const col = (await api("/values/" + encodeURIComponent("Gifts!C1:C") + "?valueRenderOption=UNFORMATTED_VALUE")).values || [];
    let row = col.length + 1;
    for (let i = 1; i < col.length; i++) if (!col[i][0]) { row = i + 1; break; }
    const c = h => colLetter(S.gcol[h]);
    const cells = paid ? [["Gift ID", id], ["Year", year], ["Organization", org], ["Decision", "Approved"], ["Amount ($)", amount], ["Vehicle", vehicle], ["Payment status", "Confirmed"], ["Method", paid.method], ["Reference", paid.ref], ["Date sent", paid.date]]
      : [["Gift ID", id], ["Year", year], ["Organization", org], ["Proposed ($)", amount], ["Decision", "Proposed"], ["Vehicle", vehicle]];
    if (pledge) { if (S.gcol["Pledge"] == null) throw new Error("The Gifts tab has no Pledge column."); cells.push(["Pledge", pledge]); }
    if (note) cells.push(["Notes", note]);
    const data = cells
      .map(([h, v]) => ({ range: "Gifts!" + c(h) + row, values: [[v]] }));
    await api("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }) });
    g.row = row;
  }
  S.gifts.push(g);
}

/* ---------- derived ---------- */
const yearGifts = () => S.gifts.filter(g => g.year === S.year);
const lastYearTotal = org => S.gifts.filter(g => g.org === org && g.year === S.year - 1 && g.decision === "Approved").reduce((s, g) => s + g.amount, 0);
// a deferred gift is still a proposal: it counts in the plan at its proposed amount and is only set aside on the Decide screen
const isProp = g => g.decision === "Proposed" || g.decision === "Deferred";
const pipeline = g => (g.decision === "Approved" ? g.amount : isProp(g) ? g.proposed : 0);
const isSent = g => g.pay === "Sent" || g.pay === "Confirmed";
function passes(g) { const f = S.filters; return (!f.loc || g.loc === f.loc) && (!f.veh || g.vehicle === f.veh) && (!f.who || g.who === f.who) && (!f.q || g.org.toLowerCase().includes(f.q.toLowerCase())); }
function filterBar(extra) {
  const f = S.filters, sel = (k, label, opts) => `<select data-f="${k}"><option value="">${label}: all</option>${opts.map(o => `<option${f[k] === o ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  return `<div class="bar">${sel("loc", "Location", S.lists["Location"] || [])}${sel("veh", "Vehicle", S.lists["Vehicle"] || [])}${sel("who", "Directed by", S.lists["Directed by"] || [])}
    <input data-f="q" placeholder="Search organization" value="${esc(f.q)}"><span class="sp"></span>${extra || ""}</div>`;
}
const veh0 = () => (S.lists["Vehicle"] || [])[0] || ""; // the main vehicle, listed first on the Config tab
const vehOpts = cur => (S.lists["Vehicle"] || []).map(v => `<option${v === cur ? " selected" : ""}>${esc(v)}</option>`).join("");
// payment methods allowed for a vehicle (config.js); one choice means it is pre-selected
const methodsFor = (v, payment) => (S.vmethods[v] || S.lists["Method"] || []).concat(payment ? ((CFG.paymentExtras || {})[v] || []) : []);
const methodOpts = (v, cur, payment) => { const ms = methodsFor(v, payment); return (ms.length > 1 ? `<option value="">${payment ? "Method" : ""}</option>` : "") + ms.map(m => `<option${m === cur || ms.length === 1 ? " selected" : ""}>${esc(m)}</option>`).join(""); };
const pledgeTag = g => (g.pledge ? ` <span class="tag pledge" title="${esc("Pledge: " + g.pledge)}">Pledged</span>` : "");
const openPledges = () => S.gifts.filter(g => g.pledge && (isProp(g) || g.decision === "Approved") && !isSent(g));
const shownYears = ys => ys.filter(y => y <= Math.max(new Date().getFullYear(), S.year)); // future years appear only once selected
const optList = (name, cur) => (S.lists[name] || []).map(v => `<option${v === cur ? " selected" : ""}>${esc(v)}</option>`).join("");
// the most recent gift already sent to the same organization, preferring one from the same vehicle: how it was paid last time
const lastPaid = g => { const c = S.gifts.filter(x => x.org === g.org && x.id !== g.id && x.decision === "Approved" && isSent(x)).sort((a, b) => b.year - a.year || String(b.date).localeCompare(String(a.date)));
  return c.find(x => x.vehicle === g.vehicle && x.method) || c.find(x => x.vehicle === g.vehicle) || c[0] || null; };
const orgLink = n => `<a class="orglink" data-org="${esc(n)}">${esc(n)}</a>`;
const orgNote = n => ((S.orgs[n] || {})["Notes"] ? `<div class="onote" title="Note about the organization; edit it on the organization's page">${esc(S.orgs[n]["Notes"])}</div>` : "");

// Status of a vehicle's yearly budget (set on the Config tab), counting all of that vehicle's gifts for the year whatever other filters are on
function budgetCallout(k) {
  const b = (S.vbudget || {})[k]; if (b == null) return "";
  const rows = yearGifts().filter(g => g.vehicle === k && g.loc !== "Overhead");
  const appr = rows.filter(g => g.decision === "Approved").reduce((s, g) => s + g.amount, 0), prop = rows.filter(g => isProp(g)).reduce((s, g) => s + g.proposed, 0), left = b - appr - prop;
  return `<div class="callout ${left < -0.5 ? "bad" : left > 0.5 ? "warn" : "good"}"><b>${esc(k)}:</b> ${money(b)} available for ${S.year}. ${appr ? money(appr) : "$0"} approved and ${prop ? money(prop) : "$0"} still proposed, ${appr + prop ? money(appr + prop) : "$0"} in all. ` +
    (left < -0.5 ? `<b>${money(-left)} over the budget.</b>` : left > 0.5 ? `<b>${money(left)} is not yet allocated.</b>` : `Fully allocated.`) + `</div>`;
}
/* ---------- views ---------- */
function viewDecide() {
  const all = yearGifts().filter(passes).filter(g => g.loc !== "Overhead");
  const rows = all.filter(g => g.decision === "Proposed" || (S.showAll && g.decision !== "Deferred")).sort((a, b) => a.loc.localeCompare(b.loc) || b.proposed - a.proposed || a.org.localeCompare(b.org));
  const open = all.filter(g => g.decision === "Proposed");
  const sum = a => a.reduce((s, g) => s + pipeline(g), 0);
  let h = filterBar(`<label><input type="checkbox" id="showall"${S.showAll ? " checked" : ""}> Show decided too</label>
    <button id="approveall" class="ok"${open.length ? "" : " disabled"}>Approve all ${open.length} shown at proposed amount</button>`);
  if (S.filters.veh) h += budgetCallout(S.filters.veh);
  h += `<div class="card"><h2>Decisions to make <small>${open.length} undecided, ${money(sum(open))}${all.some(g => g.decision === "Deferred") ? ` · ${all.filter(g => g.decision === "Deferred").length} deferred, ${money(sum(all.filter(g => g.decision === "Deferred")))}` : ""} · approved so far ${money(sum(all.filter(g => g.decision === "Approved")))}</small></h2>`;
  if (!rows.length) h += `<div class="empty">Nothing to decide with these filters.</div>`;
  else {
    h += `<table><tr><th>Organization</th><th>Location</th><th>Directed by</th><th class="n">${S.year - 1} total</th><th class="n">Proposed</th><th>Vehicle</th><th>Decision</th><th></th><th>Note on this gift</th></tr>`;
    rows.forEach(g => {
      const done = g.decision !== "Proposed";
      h += `<tr data-id="${esc(g.id)}"><td class="org">${orgLink(g.org)}${pledgeTag(g)}${orgNote(g.org)}</td><td>${esc(g.loc)}</td><td>${esc(g.who)}</td><td class="n">${money(lastYearTotal(g.org))}</td>
        <td class="n">${done ? money(g.decision === "Approved" ? g.amount : g.proposed) : `<input class="amt" data-a="proposed" value="${g.proposed || ""}" inputmode="decimal">`}</td>
        <td>${done ? esc(g.vehicle) : `<select data-a="vehicle">${vehOpts(g.vehicle)}</select>`}</td>
        <td><span class="tag ${esc(g.decision)}">${esc(g.decision)}</span></td>
        <td>${done ? `<button data-a="reopen">Reopen</button>` : `<button data-a="approve" class="ok">Approve</button> <button data-a="defer">Defer</button> <button data-a="decline" class="bad">Decline</button>`}</td>
        <td><input class="note" data-a="notes" value="${esc(g.notes)}" placeholder="Add a note"></td></tr>`;
    });
    h += `</table>`;
  }
  h += `</div><div class="card"><h2>Add a gift for ${S.year}</h2><div class="bar" style="padding:12px;margin:0">
    <input id="neworg" list="orglist" placeholder="Organization" size="36"><datalist id="orglist">${S.orgList.map(o => `<option value="${esc(o)}">`).join("")}</datalist>
    <input id="newamt" class="amt" placeholder="Amount" inputmode="decimal"><select id="newveh">${vehOpts("")}</select><button id="addgift" class="primary">Add as proposed</button>
    <small style="color:var(--mute)">New organizations are added on the Organizations tab of the sheet first.</small></div></div>`;
  // deferred gifts get their own list so they are not lost; they do not count toward the plan until reopened
  const defd = all.filter(g => g.decision === "Deferred").sort((a, b) => a.loc.localeCompare(b.loc) || a.org.localeCompare(b.org));
  h += `<div class="card"><h2>Deferred for ${S.year} <small>${defd.length} set aside to decide later${defd.length ? ", " + money(defd.reduce((t, g) => t + g.proposed, 0)) : ""}; still counted in the plan as proposed</small></h2>`;
  if (defd.length) {
    h += `<table><tr><th>Organization</th><th>Location</th><th>Directed by</th><th class="n">${S.year - 1} total</th><th class="n">Proposed</th><th>Vehicle</th><th></th><th>Note on this gift</th></tr>` +
      defd.map(g => `<tr data-id="${esc(g.id)}"><td class="org">${orgLink(g.org)}${pledgeTag(g)}${orgNote(g.org)}</td><td>${esc(g.loc)}</td><td>${esc(g.who)}</td><td class="n">${money(lastYearTotal(g.org))}</td><td class="n">${money(g.proposed)}</td><td>${esc(g.vehicle)}</td>
        <td><button data-a="reopen">Reopen</button> <button data-a="decline" class="bad">Decline</button></td><td><input class="note" data-a="notes" value="${esc(g.notes)}" placeholder="Add a note"></td></tr>`).join("") + `</table>`;
  } else h += `<div class="empty">Nothing is deferred${S.filters.loc || S.filters.veh || S.filters.who || S.filters.q ? " with these filters" : ""}.</div>`;
  h += `</div>`;
  // organizations being considered: not tied to a year, not counted anywhere until a gift is proposed
  const f = S.filters, cons = S.orgList.filter(n => S.orgs[n]["Status"] === "Considering" && (!f.loc || S.orgs[n]["Location"] === f.loc) && (!f.who || S.orgs[n]["Directed by"] === f.who) && (!f.q || n.toLowerCase().includes(f.q.toLowerCase())));
  h += `<div class="card"><h2>Organizations to evaluate <small>${cons.length} being considered; they stay here until you propose a gift or remove them</small></h2>`;
  if (cons.length) {
    h += `<table><tr><th>Organization</th><th>Location</th><th>Category</th><th>Directed by</th><th class="n">Amount</th><th>Vehicle</th><th></th></tr>`;
    cons.forEach(n => { const o = S.orgs[n];
      h += `<tr data-cons="${esc(n)}"><td class="org">${orgLink(n)}${orgNote(n)}</td><td>${esc(o["Location"])}</td><td>${esc(o["Category"])}</td><td>${esc(o["Directed by"])}</td>
        <td class="n"><input class="amt" data-c="amt" placeholder="Amount" inputmode="decimal"></td><td><select data-c="veh">${vehOpts("")}</select></td>
        <td><button data-o="propose" class="ok">Propose for ${S.year}</button> <button data-o="drop" class="bad">Remove from consideration</button></td></tr>`; });
    h += `</table>`;
  } else h += `<div class="empty">No organizations are being considered${f.loc || f.who || f.q ? " with these filters" : ""}.</div>`;
  h += `<div class="bar" style="padding:12px;margin:0;border-top:1px solid var(--line)"><input id="consname" placeholder="Organization to consider" size="30">
    <select id="consloc"><option value="">Location</option>${optList("Location")}</select><select id="conscat"><option value="">Category</option>${optList("Category")}</select>
    <select id="conswho"><option value="">Directed by</option>${optList("Directed by")}</select><input id="consnote" class="note" placeholder="Why it is of interest"><button id="addcons" class="primary">Add to the list</button></div></div>`;
  // organizations given to in earlier years with no gift approved or proposed this year (including ones declined this year):
  // a prompt to reconsider, not a commitment
  const here = new Set(S.gifts.filter(g => g.year === S.year && (g.decision === "Approved" || isProp(g))).map(g => g.org)), past = {}, declined = {};
  S.gifts.forEach(g => { if (g.year === S.year && g.decision === "Declined") declined[g.org] = g.notes || ""; });
  S.gifts.forEach(g => { if (g.year >= S.year || g.decision !== "Approved" || !(g.amount > 0) || g.loc === "Overhead" || here.has(g.org)) return;
    const p = (past[g.org] = past[g.org] || { years: {}, veh: {} }); p.years[g.year] = (p.years[g.year] || 0) + g.amount; if (!p.veh[g.year] || g.amount > p.veh[g.year].a) p.veh[g.year] = { a: g.amount, v: g.vehicle }; });
  const allLapsed = Object.keys(past).filter(n => S.orgs[n] && !/^(Considering|Not pursuing)$/.test(S.orgs[n]["Status"] || "") && (!f.loc || S.orgs[n]["Location"] === f.loc) && (!f.who || S.orgs[n]["Directed by"] === f.who) && (!f.q || n.toLowerCase().includes(f.q.toLowerCase())))
    .map(n => { const ys = Object.keys(past[n].years).map(Number), last = Math.max(...ys); return { n, last, amt: past[n].years[last], veh: past[n].veh[last].v, count: ys.length }; });
  const recent = allLapsed.filter(x => x.last >= S.year - 2), lapsed = (S.lapsedAll ? allLapsed : recent).sort((x, y) => y.last - x.last || y.amt - x.amt);
  h += `<div class="card"><h2>Gave before, not in ${S.year} <small>${recent.length} given to in ${S.year - 2} or ${S.year - 1} with no ${S.year} gift approved or proposed${allLapsed.length > recent.length ? `; ${allLapsed.length - recent.length} more from earlier years` : ""}</small>
    ${allLapsed.length > recent.length ? `<label class="h2opt"><input type="checkbox" id="lapsedall"${S.lapsedAll ? " checked" : ""}> Show earlier years too</label>` : ""}</h2>`;
  if (lapsed.length) {
    h += `<table><tr><th>Organization</th><th>Location</th><th>Directed by</th><th class="n">Last gave</th><th class="n">Amount then</th><th class="n">Years given</th><th>${S.year}</th><th class="n">Amount</th><th>Vehicle</th><th></th></tr>` +
      lapsed.map(x => `<tr data-cons="${esc(x.n)}"><td class="org">${orgLink(x.n)}${orgNote(x.n)}</td><td>${esc(S.orgs[x.n]["Location"])}</td><td>${esc(S.orgs[x.n]["Directed by"])}</td><td class="n">${x.last}</td><td class="n">${money(x.amt)}</td><td class="n">${x.count}</td><td>${x.n in declined ? `Declined${declined[x.n] ? `<div class="small">${esc(declined[x.n])}</div>` : ""}` : `<span class="small">nothing entered</span>`}</td>
        <td class="n"><input class="amt" data-c="amt" value="${x.amt}" inputmode="decimal"></td><td><select data-c="veh">${vehOpts(x.veh)}</select></td><td><button data-o="propose" class="ok">Propose for ${S.year}</button></td></tr>`).join("") + `</table>`;
  } else h += `<div class="empty">Every organization given to in ${S.year - 2} or ${S.year - 1} has a ${S.year} gift approved or proposed${f.loc || f.who || f.q ? ", with these filters" : ""}.</div>`;
  h += `</div>`;
  return h;
}
/* ---------- envelopes for mailing checks: 6.5" x 4", printed from the Execute screen ---------- */
const takesCheck = v => methodsFor(v).includes("Check");
function mailTo(org) {
  const o = S.orgs[org] || {}, f = k => String(o[k] == null ? "" : o[k]).trim();
  let zip = f("ZIP"); if (/^\d{1,4}$/.test(zip)) zip = zip.padStart(5, "0"); // the sheet can drop a ZIP's leading zero
  const city = [f("City"), [f("State"), zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  if (!f("Address line 1") || !city) return null;
  return [org, f("Address line 1"), f("Address line 2"), city, /^(us|usa|united states)?$/i.test(f("Country")) ? "" : f("Country")].filter(Boolean);
}
const returnFor = loc => S.retaddr[loc] || S.retaddr["Other"] || null;
function printEnvelopes(gifts) {
  const noAddr = gifts.filter(g => !mailTo(g.org)), noRet = gifts.filter(g => !returnFor(g.loc));
  if (noAddr.length) return say("No mailing address for " + noAddr.map(g => g.org).join(", ") + ". Add it on the organization's page (click its name), then print again.", true);
  if (noRet.length) return say("No return address for " + [...new Set(noRet.map(g => g.loc || "(no location)"))].join(", ") + ". Add a \"Return addresses\" column to the Config tab of the sheet with lines like \"Other: Name | Street | City ST ZIP\", then press Reload.", true);
  const lines = a => a.map(esc).join("<br>");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Envelopes</title><style>
    @page{size:6.5in 4in;margin:0}html,body{margin:0;padding:0}
    body{font:10pt/1.3 Helvetica,Arial,sans-serif;color:#000}
    .env{position:relative;width:6.5in;height:4in;overflow:hidden;page-break-after:always;break-after:page}.env:last-child{page-break-after:auto;break-after:auto}
    .ret{position:absolute;left:.55in;top:.35in}
    .to{position:absolute;left:2.6in;top:1.7in;font-size:12pt;line-height:1.35}
    @media screen{body{background:#ccc}.env{background:#fff;margin:12px auto;box-shadow:0 1px 4px rgba(0,0,0,.3)}}
    </style></head><body>${gifts.map(g => `<div class="env"><div class="ret">${lines(returnFor(g.loc))}</div><div class="to">${lines(mailTo(g.org))}</div></div>`).join("")}</body></html>`;
  const fr = document.createElement("iframe");
  fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(fr);
  const d = fr.contentDocument; d.open(); d.write(html); d.close();
  setTimeout(() => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); }, 100);
  say(gifts.length === 1 ? "Envelope for " + gifts[0].org + " sent to the print dialog." : gifts.length + " envelopes sent to the print dialog.");
}
function viewExecute() {
  const all = yearGifts().filter(passes);
  const todo = all.filter(g => g.decision === "Approved" && !isSent(g)), sent = all.filter(g => g.decision === "Approved" && g.pay === "Sent");
  let h = filterBar();
  if (!todo.length) h += `<div class="card"><div class="empty">No approved gifts are waiting to be sent.</div></div>`;
  (S.lists["Vehicle"] || []).concat([""]).forEach(v => {
    const rows = todo.filter(g => g.vehicle === v).sort((a, b) => a.org.localeCompare(b.org));
    if (!rows.length) return;
    const one = methodsFor(v).length === 1; // a vehicle with a single way of paying needs no Method column
    const sw = S.switchable.includes(v); // these vehicles can hand a gift to one another at payment time
    h += `<div class="card"><h2>${esc(v || "No vehicle set")} <small>${rows.length} to send, ${money(rows.reduce((s, g) => s + g.amount, 0))}${one ? ", paid by " + esc(methodsFor(v)[0].toLowerCase()) : ""}</small>${takesCheck(v) ? `<span class="sp"></span><button data-envveh="${esc(v)}" title="Print an envelope for every gift below whose method is Check">Print check envelopes</button>` : ""}</h2>
      <table><tr><th>Organization</th><th class="n">Amount</th><th>Last time</th>${sw ? "<th>Pay from</th>" : ""}${one ? "" : "<th>Method</th>"}<th>Reference</th><th>Date sent</th><th></th><th></th></tr>`;
    rows.forEach(g => {
      const lp = lastPaid(g);
      h += `<tr data-id="${esc(g.id)}"><td class="org">${orgLink(g.org)}${pledgeTag(g)}${g.notes ? `<div class="onote">${esc(g.notes)}</div>` : ""}</td><td class="n">${money(g.amount)}</td><td class="addr"${lp ? ` data-tip="${esc(money(lp.amount) + " from " + lp.vehicle + (lp.date ? ", sent " + lp.date : " in " + lp.year))}"` : ""}>${lp ? (!one && lp.method ? `<span class="lastm">${esc(lp.method)}</span>${lp.ref ? " " + esc(lp.ref) : ""} · ` : "") + lp.year + (lp.vehicle !== g.vehicle ? " · " + esc(lp.vehicle) : "") : "first gift"}</td>
        ${sw ? `<td><select data-a="payfrom" title="Move this gift to another vehicle">${S.switchable.map(x => `<option${x === g.vehicle ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></td>` : ""}
        ${one ? "" : `<td><select data-x="method">${methodOpts(g.vehicle, g.method)}</select></td>`}
        <td><input class="ref" data-x="ref" value="${esc(g.ref)}" placeholder="${methodsFor(g.vehicle).includes("Check") ? "check no." : "confirmation"}"></td><td><input type="date" data-x="date" value="${esc(g.date || today())}"></td>
        <td><button data-a="sent" class="ok">Mark sent</button>${takesCheck(g.vehicle) ? ` <button data-a="envelope" title="Print an envelope to mail the check">Envelope</button>` : ""}</td><td style="text-align:right"><button data-a="undecide" class="danger" title="Send this gift back to Decide as a proposal">Reopen</button></td></tr>`;
    });
    h += `</table></div>`;
  });
  h += `<div class="card"><h2>Record a payment already made <small>for ${S.year}; overhead or any gift paid outside the decide-then-send flow</small></h2><div class="bar" style="padding:12px;margin:0">
    <input id="payorg" list="payorglist" placeholder="Payee" size="30"><datalist id="payorglist">${S.orgList.map(o => `<option value="${esc(o)}">`).join("")}</datalist>
    <input id="payamt" class="amt" placeholder="Amount" inputmode="decimal"><select id="payveh">${vehOpts(veh0())}</select>
    <select id="paymeth">${methodOpts(veh0(), "", true)}</select>
    <input id="payref" class="ref" placeholder="Reference"><input id="paydate" type="date" value="${today()}"><button id="addpay" class="primary">Record payment</button></div></div>`;
  if (sent.length) {
    h += `<div class="card"><h2>Sent, not yet confirmed <small>${sent.length} gifts, ${money(sent.reduce((s, g) => s + g.amount, 0))}</small></h2><table><tr><th>Organization</th><th class="n">Amount</th><th>Vehicle</th><th>Method</th><th>Reference</th><th>Date sent</th><th></th></tr>`;
    sent.sort((a, b) => a.date.localeCompare(b.date)).forEach(g => (h += `<tr data-id="${esc(g.id)}"><td class="org">${orgLink(g.org)}</td><td class="n">${money(g.amount)}</td><td>${esc(g.vehicle)}</td><td>${esc(g.method)}</td><td>${esc(g.ref)}</td><td>${esc(g.date)}</td>
      <td><button data-a="confirm" class="ok">Confirm</button> <button data-a="unsend">Undo</button>${g.method === "Check" ? ` <button data-a="envelope" title="Print an envelope to mail the check">Envelope</button>` : ""}</td></tr>`));
    h += `</table></div>`;
  }
  return h;
}
function viewBudget() {
  const gs = yearGifts(), giving = gs.filter(g => g.loc !== "Overhead");
  const agg = (rows) => ({ prop: rows.filter(g => isProp(g)).reduce((s, g) => s + g.proposed, 0), appr: rows.filter(g => g.decision === "Approved").reduce((s, g) => s + g.amount, 0),
    sent: rows.filter(g => g.decision === "Approved" && isSent(g)).reduce((s, g) => s + g.amount, 0), n: rows.filter(g => g.decision === "Approved" || isProp(g)).length });
  const T = agg(giving), total = T.prop + T.appr, t = S.targets;
  const tTotal = t["Total giving, excluding overhead ($)"], rule = (k, r) => t[k + ", " + r];
  const smallLoc = (S.lists["Location"] || []).find(l => rule(l, "maximum gifts of $2,500 or less") != null), tSmall = smallLoc && rule(smallLoc, "maximum gifts of $2,500 or less");
  const table = (title, keys, field, withTargets, bud) => {
    const hb = bud && Object.keys(bud).length;
    let h = `<div class="card"><h2>${title}</h2><table><tr><th></th><th class="n">Still proposed</th><th class="n">Approved</th><th class="n">Sent</th><th class="n">Approved + proposed</th><th class="n">Gifts</th><th class="n">Share</th>${hb ? `<th class="n">Available</th><th class="n">Left to allocate</th>` : ""}${withTargets ? "<th>Soft target</th>" : ""}</tr>`;
    keys.forEach(k => {
      const a = agg(giving.filter(g => g[field] === k)), tot = a.prop + a.appr, share = total ? tot / total : 0; if (!tot && !a.n) return;
      let tg = "";
      if (withTargets) { const mx = rule(k, "maximum share of total"), mn = rule(k, "minimum share of total"), mxN = rule(k, "maximum number of gifts");
        tg = [mx != null ? `<span class="${share > mx ? "over" : "fine"}">at most ${pct(mx)}</span>` : "", mn != null ? `<span class="${share < mn ? "under" : "fine"}">at least ${pct(mn)}</span>` : "",
          mxN != null ? `<span class="${a.n > mxN ? "over" : "fine"}">at most ${mxN} gifts</span>` : ""].filter(Boolean).join(" · "); }
      h += `<tr><td>${esc(k || "(none)")}</td><td class="n">${money(a.prop)}</td><td class="n">${money(a.appr)}</td><td class="n">${money(a.sent)}</td><td class="n">${money(tot)}</td><td class="n">${a.n}</td><td class="n">${pct(share)}</td>${hb ? (bud[k] != null ? `<td class="n">${money(bud[k])}</td><td class="n ${bud[k] - tot < -0.5 ? "over" : bud[k] - tot > 0.5 ? "under" : "fine"}">${bud[k] - tot < -0.5 ? money(tot - bud[k]) + " over" : bud[k] - tot > 0.5 ? money(bud[k] - tot) + " unallocated" : "fully allocated"}</td>` : "<td></td><td></td>") : ""}${withTargets ? `<td>${tg}</td>` : ""}</tr>`;
    });
    h += `<tr class="tot"><td>Total</td><td class="n">${money(T.prop)}</td><td class="n">${money(T.appr)}</td><td class="n">${money(T.sent)}</td><td class="n">${money(total)}</td><td class="n">${T.n}</td><td></td>${hb ? "<td></td><td></td>" : ""}${withTargets ? `<td>${tTotal ? `${money(tTotal)} target, ${money(Math.abs(tTotal - total))} ${total > tTotal ? "over" : "under"}` : ""}</td>` : ""}</tr></table></div>`;
    return h;
  };
  const live = giving.filter(g => (g.decision === "Approved" || isProp(g)) && pipeline(g) > 0);
  const tierOf = a => CFG.tiers.find(x => a >= x);
  // the pyramid counts one line per organization: all of its gifts in the year added together
  const byOrg = (rows, amt) => { const m = {}; rows.forEach(g => { (m[g.org] = m[g.org] || { v: 0, loc: g.loc }).v += amt(g); }); return Object.values(m).filter(o => o.v > 0); };
  const cur = byOrg(live, pipeline), prev = byOrg(S.gifts.filter(g => g.year === S.year - 1 && g.decision === "Approved" && g.loc !== "Overhead"), g => g.amount);
  let pyr = `<div class="card"><h2>Giving pyramid <small>organizations by their total for the year (all gifts combined); approved + proposed, ${S.year} against ${S.year - 1}</small></h2><table><tr><th>Total to the organization</th><th class="n">Organizations</th><th class="n">Total</th><th></th><th class="n">${S.year - 1} organizations</th><th class="n">${S.year - 1} total</th></tr>`;
  const maxTier = Math.max(1, ...CFG.tiers.map(x => cur.filter(o => tierOf(o.v) === x).reduce((s, o) => s + o.v, 0)));
  CFG.tiers.forEach((x, i) => {
    const a = cur.filter(o => tierOf(o.v) === x), p = prev.filter(o => tierOf(o.v) === x), sum = a.reduce((s, o) => s + o.v, 0);
    const label = i === 0 ? money(x) + " and up" : x === 0 ? "Under " + money(CFG.tiers[i - 1]) : money(x) + " to " + money(CFG.tiers[i - 1] - 1);
    pyr += `<tr><td>${label}</td><td class="n">${a.length}</td><td class="n">${money(sum)}</td><td><div class="meter"><i style="width:${(100 * sum / maxTier).toFixed(0)}%"></i></div></td><td class="n">${p.length}</td><td class="n">${money(p.reduce((s, o) => s + o.v, 0))}</td></tr>`;
  });
  pyr += `<tr class="tot"><td>Total</td><td class="n">${cur.length}</td><td class="n">${money(cur.reduce((s, o) => s + o.v, 0))}</td><td></td><td class="n">${prev.length}</td><td class="n">${money(prev.reduce((s, o) => s + o.v, 0))}</td></tr></table></div>`;
  const smallSea = cur.filter(o => o.loc === smallLoc && o.v <= 2500).length;
  const oh = gs.filter(g => g.loc === "Overhead" && g.decision === "Approved").reduce((s, g) => s + g.amount, 0);
  const note = `<div class="bar">${smallLoc ? `<span>${esc(smallLoc)} organizations receiving $2,500 or less: <b class="${smallSea > tSmall ? "over" : "fine"}">${smallSea}</b> (soft cap ${tSmall})</span>` : ""}<span>Overhead paid: <b>${money(oh)}</b></span><span style="color:var(--mute)">Targets are soft and are edited on the Config tab of the sheet.</span></div>`;
  const vb = Object.keys(S.vbudget || {}).map(budgetCallout).join("");
  return note + vb + table("By location", S.lists["Location"] || [], "loc", true) + `<div class="grid2">` + table("By vehicle", S.lists["Vehicle"] || [], "vehicle", false, S.vbudget) + table("By who directs", S.lists["Directed by"] || [], "who") + `</div>` + pyr;
}
function viewPledges() {
  const op = openPledges().sort((x, y) => x.org.localeCompare(y.org) || x.year - y.year), pv = g => (g.decision === "Approved" ? g.amount : g.proposed);
  const opTot = op.reduce((t, g) => t + pv(g), 0), opFdn = op.filter(g => g.vehicle === veh0()).reduce((t, g) => t + pv(g), 0);
  let pl = `<div class="card"><h2>Pledges <small>commitments for this and future years that have not been paid yet; all years, whatever year is selected</small></h2>`;
  if (op.length) {
    pl += `<table><tr><th>Organization</th><th>Pledge</th><th class="n">Year</th><th class="n">Amount</th><th>Vehicle</th><th>Status</th><th>Note</th></tr>` +
      op.map(g => `<tr><td class="org">${orgLink(g.org)}</td><td>${esc(g.pledge)}</td><td class="n">${g.year}</td><td class="n">${money(pv(g))}</td><td>${esc(g.vehicle)}</td><td>${g.decision === "Approved" ? "Confirmed for the year, not yet sent" : "To be confirmed in " + g.year}</td><td class="addr">${esc(g.notes)}</td></tr>`).join("") +
      `<tr class="tot"><td>Outstanding</td><td></td><td></td><td class="n">${money(opTot)}</td><td colspan="3">${money(opFdn)} of this is from ${esc(veh0() === "Foundation" ? "the Foundation" : veh0())}</td></tr></table>`;
  } else pl += `<div class="empty">No pledges are outstanding.</div>`;
  pl += `<div class="bar" style="padding:12px;margin:0;border-top:1px solid var(--line)"><b>Record a pledge</b><input id="plorg" list="plorglist" placeholder="Organization" size="28"><datalist id="plorglist">${S.orgList.map(o => `<option value="${esc(o)}">`).join("")}</datalist>
    <select id="plveh">${vehOpts(veh0())}</select><label>First year <input id="plyear" class="amt" style="width:70px" value="${Math.max(S.year, new Date().getFullYear()) + 1}" inputmode="numeric"></label>
    <input id="plamts" placeholder="Amount for each year, e.g. 7500, 5000, 5000" size="34"><input id="plnote" class="note" placeholder="How and when it was agreed"><button id="addpledge" class="primary">Record pledge</button></div></div>`;
  const paid = S.gifts.filter(g => g.pledge && isSent(g)).sort((x, y) => y.year - x.year || x.org.localeCompare(y.org));
  let done = `<div class="card"><h2>Pledged gifts already paid <small>${paid.length ? paid.length + (paid.length === 1 ? " gift, " : " gifts, ") + money(paid.reduce((t, g) => t + g.amount, 0)) : "none yet"}</small></h2>`;
  done += paid.length ? `<table><tr><th>Organization</th><th>Pledge</th><th class="n">Year</th><th class="n">Amount</th><th>Vehicle</th><th>Date sent</th></tr>` +
    paid.map(g => `<tr><td class="org">${orgLink(g.org)}</td><td>${esc(g.pledge)}</td><td class="n">${g.year}</td><td class="n">${money(g.amount)}</td><td>${esc(g.vehicle)}</td><td>${esc(g.date)}</td></tr>`).join("") + `</table></div>`
    : `<div class="empty">No pledged gift has been paid yet.</div></div>`;
  return pl + done;
}
function viewHistory() {
  const years = shownYears([...new Set(S.gifts.map(g => g.year))].sort()), by = {}, inc = S.histProposed;
  // p holds the proposed part of each year's figure, so cells that include proposals can be coloured
  S.gifts.filter(g => (g.decision === "Approved" || (inc && isProp(g))) && passes(g) && years.includes(g.year)).forEach(g => {
    const v = pipeline(g); if (!v) return;
    const o = (by[g.org] = by[g.org] || { loc: g.loc, tot: 0, p: {}, ptot: 0 });
    o[g.year] = (o[g.year] || 0) + v; o.tot += v;
    if (isProp(g)) { o.p[g.year] = (o.p[g.year] || 0) + v; o.ptot += v; }
  });
  const names = Object.keys(by).sort((a, b) => by[a].loc.localeCompare(by[b].loc) || by[b].tot - by[a].tot);
  const cell = (v, p, bold) => `<td class="n${p ? " prop" : ""}"${p ? ` data-tip="${esc(p >= v ? "Proposed, not yet approved" : money(v - p) + " approved + " + money(p) + " proposed")}"` : ""}>${bold ? "<b>" : ""}${money(v)}${bold ? "</b>" : ""}</td>`;
  const sum = (y, k) => names.reduce((t, n) => t + ((k ? by[n].p[y] : by[n][y]) || 0), 0);
  let h = filterBar(`<label><input type="checkbox" id="histprop"${inc ? " checked" : ""}> Include proposed gifts</label>`) +
    `<div class="card"><h2>Gifts by organization and year <small>${names.length} organizations${inc ? ` · <span class="prop">amounts in this colour include proposals not yet approved</span>` : " · approved gifts only"}</small></h2><table><tr><th>Organization</th><th>Location</th>${years.map(y => `<th class="n">${y}</th>`).join("")}<th class="n">Total</th></tr>`;
  names.forEach(n => (h += `<tr><td class="org">${orgLink(n)}</td><td>${esc(by[n].loc)}</td>${years.map(y => cell(by[n][y], by[n].p[y])).join("")}${cell(by[n].tot, by[n].ptot, true)}</tr>`));
  h += `<tr class="tot"><td>Total</td><td></td>${years.map(y => cell(sum(y), sum(y, 1))).join("")}${cell(names.reduce((t, n) => t + by[n].tot, 0), names.reduce((t, n) => t + by[n].ptot, 0))}</tr></table></div>`;
  return h;
}
function viewCharts() {
  // the same filters as Decide and Execute apply to every chart on this screen
  const G = S.gifts.filter(passes), YG = G.filter(g => g.year === S.year), filtered = Object.values(S.filters).some(Boolean);
  const incP = S.chartProposed !== false; // proposals are drawn in a lighter shade of the same colour, or left out entirely
  const live = YG.filter(g => g.loc !== "Overhead" && (g.decision === "Approved" || (incP && isProp(g))));
  // the screen can measure dollars or the number of gifts; every chart below follows the choice
  const cnt = S.chartMeasure === "n", val = g => (cnt ? 1 : pipeline(g)), amt = g => (cnt ? 1 : g.amount), fmt = v => (cnt ? String(v) : money(v)), gifts = n => n + (n === 1 ? " gift" : " gifts");
  const stepFor = top => (cnt ? [1, 2, 5, 10, 20, 25, 50, 100, 200].find(st => top / st <= 6) || 500 : top > 400000 ? 100000 : top > 150000 ? 50000 : 25000), axis = v => (cnt ? v : v ? "$" + v / 1000 + "K" : "0");
  const tv = live.reduce((s, g) => s + val(g), 0);
  const total = live.reduce((s, g) => s + pipeline(g), 0), totalP = live.filter(g => isProp(g)).reduce((s, g) => s + pipeline(g), 0);
  const tip = t => ` data-tip="${esc(t)}"`;
  const breakdown = (title, field) => {
    const m = {}; live.forEach(g => { const k = g[field] || "(none)"; (m[k] = m[k] || { v: 0, n: 0, p: 0, d: 0, dp: 0 }); m[k].v += val(g); m[k].d += pipeline(g); m[k].n++; if (isProp(g)) { m[k].p += val(g); m[k].dp += pipeline(g); } });
    const keys = Object.keys(m).filter(k => m[k].v > 0).sort((a, b) => m[b].v - m[a].v || m[b].d - m[a].d), max = Math.max(1, ...keys.map(k => m[k].v));
    return `<div class="card"><h2>${title}</h2><div class="hb">` + keys.map(k => `<div class="hbrow"${tip(`${k}: ${money(m[k].d)} in ${gifts(m[k].n)}, ${pct(total ? m[k].d / total : 0)} of the dollars and ${pct(live.length ? m[k].n / live.length : 0)} of the gifts` + (m[k].dp ? ` (${m[k].d - m[k].dp ? money(m[k].d - m[k].dp) : "$0"} approved, ${money(m[k].dp)} proposed)` : ""))}>
      <span class="hbl">${esc(k)}</span><span class="hbt">${m[k].v - m[k].p > 0 ? `<i style="width:${(100 * (m[k].v - m[k].p) / max).toFixed(1)}%"></i>` : ""}${m[k].p > 0 ? `<i class="p" style="width:${(100 * m[k].p / max).toFixed(1)}%"></i>` : ""}</span><span class="hbv">${cnt ? gifts(m[k].n) : money(m[k].d)}</span><span class="hbp">${pct(tv ? m[k].v / tv : 0)}</span><span class="hbo">${cnt ? money(m[k].d) : gifts(m[k].n)}</span></div>`).join("") + (field === "cat" ? overheadRow(max) : "") + `</div></div>`;
  };
  // overhead is not giving, so it sits below the categories in grey, measured against giving
  const ohRows = YG.filter(g => g.loc === "Overhead" && (g.decision === "Approved" || (incP && isProp(g)))), oh = ohRows.reduce((s, g) => s + pipeline(g), 0);
  const overheadRow = max => (oh > 0 ? `<div class="hbrow oh"${tip(`Overhead: ${money(oh)} in ${ohRows.length} payments, equal to ${pct(total ? oh / total : 0)} of giving. Not counted in the giving total.`)}>
      <span class="hbl">Overhead (not giving)</span><span class="hbt"><i style="width:${Math.min(100, 100 * (cnt ? ohRows.length : oh) / max).toFixed(1)}%"></i></span><span class="hbv">${cnt ? ohRows.length + " paid" : money(oh)}</span><span class="hbp">${cnt ? "" : pct(total ? oh / total : 0)}</span><span class="hbo">${cnt ? money(oh) : ohRows.length + " paid"}</span></div>` : "");
  const years = shownYears([...new Set(G.map(g => g.year))].sort());
  const counts = g => g.loc !== "Overhead" && (g.decision === "Approved" || (incP && g.year >= new Date().getFullYear() && isProp(g)));
  // stacked columns by year; colour follows the entity (its position in keys), never its rank
  const stacked = (keys, field, label) => {
    const part = (y, k, prop) => G.filter(g => g.year === y && counts(g) && (isProp(g)) === prop && (k === "Other" && !keys.includes(g[field]) || g[field] === k)).reduce((s, g) => s + val(g), 0);
    const both = (y, k) => part(y, k, false) + part(y, k, true);
    const tot = years.map(y => keys.reduce((s, k) => s + both(y, k), 0)), top = Math.max(1, ...tot), step = stepFor(top), ymax = Math.ceil(top / step) * step;
    const W = 760, H = 300, L = 56, B = 26, T = 18, pw = W - L - 10, ph = H - B - T, bw = Math.min(64, pw / years.length * 0.6);
    const col = (k, j) => (k === "Other" ? "#98a2b3" : SERIES[j % SERIES.length]);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">`;
    for (let v = 0; v <= ymax; v += step) { const y = T + ph - ph * v / ymax; svg += `<line x1="${L}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="#e6e9ef"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" class="ax">${axis(v)}</text>`; }
    years.forEach((y, i) => {
      const cx = L + pw * (i + 0.5) / years.length; let base = 0;
      keys.forEach((k, j) => [false, true].forEach(prop => { const v = part(y, k, prop); if (!v) return; const h = ph * v / ymax, y0 = T + ph - ph * base / ymax - h;
        svg += `<rect x="${cx - bw / 2}" y="${y0 + 1}" width="${bw}" height="${Math.max(0, h - 2)}" rx="2" fill="${col(k, j)}"${prop ? ` fill-opacity="0.4"` : ""}${tip(`${y} ${k}: ${cnt ? gifts(v) : money(v)} ${prop ? "proposed" : "approved"}, ${pct(v / tot[i])} of the year`)}/>`; base += v; }));
      svg += `<text x="${cx}" y="${T + ph - ph * tot[i] / ymax - 5}" text-anchor="middle" class="ax b">${fmt(tot[i])}</text><text x="${cx}" y="${H - 8}" text-anchor="middle" class="ax">${y}${y >= new Date().getFullYear() ? " plan" : ""}</text>`;
    });
    return `<div class="legend">${keys.map((k, j) => `<span><i style="background:${col(k, j)}"></i>${esc(k)}</span>`).join("")}${incP ? `<span class="lg-note"><i style="background:#667085;opacity:.4"></i>lighter shade = proposed, not yet approved</span>` : ""}</div>${svg}</svg>`;
  };
  const locs = (S.lists["Location"] || []).filter(l => l !== "Overhead");
  const catTot = {}; G.filter(g => g.loc !== "Overhead" && g.decision === "Approved").forEach(g => (catTot[g.cat] = (catTot[g.cat] || 0) + g.amount));
  const topCats = Object.keys(catTot).sort((a, b) => catTot[b] - catTot[a]).slice(0, 7);
  const cats = (S.lists["Category"] || []).filter(c => topCats.includes(c)).concat(Object.keys(catTot).length > 7 ? ["Other"] : []);
  // change against last year, per organization
  const cur = {}, prev = {};
  live.forEach(g => (cur[g.org] = (cur[g.org] || 0) + pipeline(g)));
  G.filter(g => g.year === S.year - 1 && g.decision === "Approved" && g.loc !== "Overhead").forEach(g => (prev[g.org] = (prev[g.org] || 0) + g.amount));
  const ch = [...new Set(Object.keys(cur).concat(Object.keys(prev)))].map(o => ({ o, c: cur[o] || 0, p: prev[o] || 0, d: (cur[o] || 0) - (prev[o] || 0) })).filter(x => x.c || x.p);
  const kind = x => (!x.p ? "New" : !x.c ? "Dropped" : x.d > 0 ? "Increased" : x.d < 0 ? "Decreased" : "Unchanged");
  const kc = {}; ch.forEach(x => { const k = kind(x); (kc[k] = kc[k] || { n: 0, d: 0 }); kc[k].n++; kc[k].d += x.d; });
  const moved = ch.filter(x => x.d).sort((a, b) => b.d - a.d), dmax = Math.max(1, ...moved.map(x => Math.abs(x.d)));
  const changes = `<div class="tiles">${["New", "Increased", "Unchanged", "Decreased", "Dropped"].map(k => `<div class="tile"><b>${(kc[k] || { n: 0 }).n}</b><span>${k}</span><small>${kc[k] && kc[k].d ? (kc[k].d > 0 ? "+" : "−") + money(Math.abs(kc[k].d)) : "&nbsp;"}</small></div>`).join("")}</div>` +
    (moved.length ? `<div class="hb dv">${moved.map(x => `<div class="dvrow"${tip(`${x.o}: ${money(x.p)} in ${S.year - 1}, ${money(x.c)} in ${S.year} (${kind(x).toLowerCase()})`)}><span class="hbl">${orgLink(x.o)}</span>
      <span class="dvt"><i class="${x.d > 0 ? "up" : "dn"}" style="width:${(50 * Math.abs(x.d) / dmax).toFixed(1)}%"></i></span><span class="hbv">${x.d > 0 ? "+" : "−"}${money(Math.abs(x.d))}</span><span class="hbp">${kind(x)}</span></div>`).join("")}</div>` : `<div class="empty">No organization's amount differs from ${S.year - 1}.</div>`);
  // cumulative sent by month, this year against last year and the target
  const cum = y => { const m = Array(12).fill(0); G.filter(g => g.year === y && g.decision === "Approved" && g.loc !== "Overhead" && isSent(g) && /^\d{4}-\d{2}/.test(g.date)).forEach(g => (m[+g.date.slice(5, 7) - 1] += amt(g))); let t = 0; return m.map(v => (t += v)); };
  const cy = cum(S.year), py = cum(S.year - 1), target = filtered || cnt ? 0 : S.targets["Total giving, excluding overhead ($)"] || 0, apprTot = live.filter(g => g.decision === "Approved").reduce((s, g) => s + amt(g), 0);
  const nowM = S.year < new Date().getFullYear() ? 11 : S.year > new Date().getFullYear() ? -1 : new Date().getMonth();
  const progress = (() => {
    const W = 760, H = 280, L = 56, R = 120, B = 26, T = 14, pw = W - L - R, ph = H - B - T, top = Math.max(1, target, apprTot, cy[11], py[11]), step = stepFor(top), ymax = Math.ceil(top / step) * step;
    const X = i => L + pw * i / 11, Y = v => T + ph - ph * v / ymax;
    let g = `<div class="legend"><span><i style="background:#2a78d6"></i>${S.year}</span><span><i style="background:#98a2b3"></i>${S.year - 1}</span></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative ${cnt ? "number of gifts" : "giving"} sent by month">`;
    for (let v = 0; v <= ymax; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e6e9ef"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" class="ax">${axis(v)}</text>`;
    MN.forEach((m, i) => (g += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" class="ax">${m}</text>`));
    const ref = (v, label, dash) => (v ? `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#667085" stroke-width="1.5" stroke-dasharray="${dash}"/><text x="${W - R + 6}" y="${Y(v) + 4}" class="ax b">${label} ${fmt(v)}</text>` : "");
    g += ref(target, "Target", "6 4");
    if (apprTot) g += ref(apprTot, "Approved", "2 3").replace(`y="${Y(apprTot) + 4}" class="ax b"`, `y="${Y(apprTot) + 4 + (target && Math.abs(Y(apprTot) - Y(target)) < 14 ? (apprTot > target ? -14 : 14) : 0)}" class="ax b"`);
    const line = (arr, n, color, name, yr) => { if (n < 0) return ""; const pts = arr.slice(0, n + 1);
      return `<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" points="${pts.map((v, i) => X(i) + "," + Y(v)).join(" ")}"/>` +
        pts.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="9" fill="transparent"${tip(`${MN[i]} ${yr}: ${cnt ? gifts(v) : money(v)} sent so far`)}/><circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="${color}" stroke="#fff" stroke-width="1.5" pointer-events="none"/>`).join("") +
        ""; };
    return g + line(py, 11, "#98a2b3", String(S.year - 1), S.year - 1) + line(cy, nowM, "#2a78d6", String(S.year), S.year) + `</svg>`;
  })();
  // largest recipients over all years in the sheet
  const allTot = {}, allD = {}, allN = {}; G.filter(g => g.decision === "Approved" && g.loc !== "Overhead").forEach(g => { allTot[g.org] = (allTot[g.org] || 0) + amt(g); allD[g.org] = (allD[g.org] || 0) + g.amount; allN[g.org] = (allN[g.org] || 0) + 1; });
  const grand = Object.values(allTot).reduce((s, v) => s + v, 0), top15 = Object.keys(allTot).sort((a, b) => allTot[b] - allTot[a] || allD[b] - allD[a]).slice(0, 15), tmax = Math.max(1, ...top15.map(o => allTot[o]));
  const largest = `<div class="hb wide">${top15.map(o => `<div class="hbrow"${tip(`${o}: ${money(allD[o])} in ${gifts(allN[o])} over ${years[0]} to ${years[years.length - 1]}, ${pct(allTot[o] / grand)} of all ${cnt ? "gifts" : "giving"}`)}><span class="hbl">${orgLink(o)}</span><span class="hbt"><i style="width:${(100 * allTot[o] / tmax).toFixed(1)}%"></i></span><span class="hbv">${cnt ? gifts(allN[o]) : money(allD[o])}</span><span class="hbp">${pct(allTot[o] / grand)}</span><span class="hbo">${cnt ? money(allD[o]) : gifts(allN[o])}</span></div>`).join("")}</div>`;
  // when the money goes out, for the selected year
  const sentM = Array(12).fill(0), cntM = Array(12).fill(0);
  YG.filter(g => g.decision === "Approved" && g.loc !== "Overhead" && /^\d{4}-\d{2}/.test(g.date)).forEach(g => { const m = +g.date.slice(5, 7) - 1; sentM[m] += g.amount; cntM[m]++; });
  const barM = cnt ? cntM : sentM, mmax = Math.max(1, ...barM);
  const months = `<div class="cols">${sentM.map((v, i) => `<div class="col"${tip(`${MN[i]} ${S.year}: ${money(v)} in ${cntM[i]} gifts`)}><b>${cnt ? cntM[i] || "" : v ? "$" + Math.round(v / 1000) + "K" : ""}</b><i style="height:${(100 * barM[i] / mmax).toFixed(1)}%"></i><span>${MN[i]}</span></div>`).join("")}</div>`;
  return filterBar(`<label>Measure <select id="chartmeasure"><option value="$">Dollars</option><option value="n"${cnt ? " selected" : ""}>Number of gifts</option></select></label><label><input type="checkbox" id="chartprop"${incP ? " checked" : ""}> Include proposed gifts</label>`) + `<div class="bar"><span>${S.year}: <b>${money(total)}</b> ${incP ? "approved or proposed" : "approved"} across ${live.length} gifts, excluding overhead${incP && totalP ? ` (${money(total - totalP)} approved, ${money(totalP)} proposed)` : ""}${filtered ? ", for the filters chosen. The overall target line is hidden while a filter is on" : ""}.</span>${incP ? `<span class="lg-note"><i class="sw"></i>solid = approved <i class="sw p"></i>lighter = proposed</span>` : ""}</div>
    <div class="grid2">${breakdown("By category", "cat")}${breakdown("By location", "loc")}${breakdown("By vehicle", "vehicle")}${breakdown("By who directs", "who")}</div>
    <div class="card"><h2>Changes against ${S.year - 1} <small>by organization${incP ? ", approved + proposed" : ", approved only"}</small></h2>${changes}</div>
    <div class="card"><h2>Progress through ${S.year} <small>cumulative ${cnt ? "number of gifts" : "dollars"} sent, by date sent</small></h2>${progress}</div>
    <div class="card"><h2>${cnt ? "Gifts" : "Giving"} by year and location <small>${incP ? `approved gifts; years marked "plan" also count proposals` : "approved gifts only"}</small></h2>${stacked(locs, "loc", "Giving by year and location")}</div>
    <div class="card"><h2>${cnt ? "Gifts" : "Giving"} by year and category <small>the seven largest categories, with the rest as Other</small></h2>${stacked(cats, "cat", "Giving by year and category")}</div>
    <div class="card"><h2>When gifts were sent in ${S.year} <small>by date sent</small></h2>${months}</div>
    <div class="card"><h2>Largest recipients, ${years[0]} to ${years[years.length - 1]} <small>approved gifts, ${cnt ? "by number of gifts" : "share of all giving"}</small></h2>${largest}</div>`;
}
const SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6"];
const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function viewOrg(name) {
  const o = S.orgs[name] || {}, rows = S.gifts.filter(g => g.org === name).sort((a, b) => b.year - a.year || b.date.localeCompare(a.date));
  let h = `<div class="bar"><button onclick="history.back()">Back</button></div><div class="card"><h2>${esc(name)}${/^https?:\/\//i.test(o["Website"] || "") ? ` <a class="site" href="${esc(o["Website"])}" target="_blank" rel="noopener">${esc(String(o["Website"]).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))}</a>` : ""} <small>${esc([o["Location"], o["Category"], o["Directed by"] && "directed by " + o["Directed by"], o["Org type"], o["Status"] && o["Status"] !== "Active" && o["Status"].toLowerCase()].filter(Boolean).join(" · "))}</small></h2>
    <div class="bar" style="padding:10px 12px;margin:0"><label style="flex:1;display:flex;gap:8px;align-items:center">Note about this organization <input id="orgnote" class="note" style="flex:1;max-width:none" data-orgname="${esc(name)}" value="${esc(o["Notes"] || "")}" placeholder="Anything worth remembering from year to year"></label></div>
    <div class="orgform" data-orgname="${esc(name)}">
      ${[["Location", "Location"], ["Category", "Category"], ["Directed by", "Directed by"], ["Org type", "Org type"]].map(([hd, list]) => `<label>${hd}<select data-of="${hd}"><option value=""></option>${optList(list, o[hd])}${o[hd] && !(S.lists[list] || []).includes(o[hd]) ? `<option selected>${esc(o[hd])}</option>` : ""}</select></label>`).join("")}
      ${[["Website", 34], ["EIN", 12], ["Address line 1", 28], ["Address line 2", 16], ["City", 16], ["State", 4], ["ZIP", 8], ["Country", 6]].map(([hd, size]) => `<label>${hd}<input data-of="${hd}" size="${size}" value="${esc(o[hd] == null ? "" : o[hd])}"></label>`).join("")}
    </div>
    <table><tr><th>Year</th><th>Decision</th><th class="n">Proposed</th><th class="n">Amount</th><th>Vehicle</th><th>Payment</th><th>Method</th><th>Reference</th><th>Date sent</th><th>Notes</th></tr>`;
  rows.forEach(g => (h += `<tr><td>${g.year}${pledgeTag(g)}</td><td><span class="tag ${esc(g.decision)}">${esc(g.decision)}</span></td><td class="n">${money(g.proposed)}</td><td class="n">${money(g.amount)}</td><td>${esc(g.vehicle)}</td><td>${esc(g.pay)}</td><td>${esc(g.method)}</td><td>${esc(g.ref)}</td><td>${esc(g.date)}</td><td>${esc(g.notes)}</td></tr>`));
  return h + `<tr class="tot"><td>Total given</td><td></td><td></td><td class="n">${money(rows.filter(g => g.decision === "Approved").reduce((s, g) => s + g.amount, 0))}</td><td colspan="6"></td></tr></table></div>`;
}

/* ---------- render and events ---------- */
function render() {
  if (!S.gifts.length && !S.tables) return;
  const hash = location.hash || "#decide", view = hash.split("/")[0];
  const ys = [...new Set(S.gifts.map(g => g.year))].sort((x, y) => y - x), ysel = $("#year"); // keep the year list current when a pledge adds future years
  if (ysel && ys.length && ysel.options.length !== ys.length) ysel.innerHTML = ys.map(y => `<option${y === S.year ? " selected" : ""}>${y}</option>`).join("");
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === view));
  const m = $("#main"), keep = focusKeep();
  if (view === "#org") m.innerHTML = viewOrg(decodeURIComponent(hash.slice(5)));
  else m.innerHTML = ({ "#decide": viewDecide, "#execute": viewExecute, "#budget": viewBudget, "#charts": viewCharts, "#pledges": viewPledges, "#history": viewHistory }[view] || viewDecide)();
  applySorts(); focusRestore(keep);
}
/* A save redraws the screen. Without this the field being typed in would lose the cursor (and anything typed while the
   save was under way), so tabbing from City to State to ZIP would not work. */
function focusKeep() {
  const el = document.activeElement, m = $("#main");
  if (!el || !m || !m.contains(el) || !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(el.tagName)) return null;
  const q = v => '"' + String(v).replace(/["\\]/g, "\\$&") + '"';
  let sel = el.id ? "[id=" + q(el.id) + "]" : el.tagName.toLowerCase() + ["of", "a", "x", "o", "f"].filter(k => el.dataset[k] != null).map(k => "[data-" + k + "=" + q(el.dataset[k]) + "]").join("");
  if (!el.id && sel === el.tagName.toLowerCase()) return null;
  const row = el.closest("tr[data-id],tr[data-cons]");
  if (row) sel = "tr[data-" + (row.dataset.id != null ? "id" : "cons") + "=" + q(row.dataset.id != null ? row.dataset.id : row.dataset.cons) + "] " + sel;
  let a = null, b = null; try { a = el.selectionStart; b = el.selectionEnd; } catch (e) {}
  return { sel, value: el.value, a, b, text: el.tagName !== "BUTTON" };
}
function focusRestore(k) {
  if (!k) return; let n; try { n = $("#main").querySelector(k.sel); } catch (e) { return; }
  if (!n) return;
  if (k.text && n.value !== k.value) { // typed while the save was running: put it back, and make sure leaving the field still saves it
    n.value = k.value; let changed = false;
    n.addEventListener("change", () => (changed = true), { once: true });
    n.addEventListener("blur", () => { if (!changed) n.dispatchEvent(new Event("change", { bubbles: true })); }, { once: true });
  }
  n.focus({ preventScroll: true });
  if (k.a != null) try { n.setSelectionRange(k.a, k.b); } catch (e) {}
}
/* ---------- click a column header to sort; the choice is kept per screen and table ---------- */
S.sort = {};
const sortKey = t => (location.hash || "#decide").split("/")[0] + ":" + [...document.querySelectorAll("#main table")].indexOf(t);
function cellVal(td) {
  if (!td) return "";
  const inp = td.querySelector("input:not([type=checkbox]),select"), t = (inp ? inp.value : td.textContent).trim();
  if (td.classList.contains("n") || /^[−+-]?\$?[\d,]+(\.\d+)?%?$/.test(t)) { const n = parseFloat(t.replace(/−/g, "-").replace(/[$,%+]/g, "")); return isNaN(n) ? 0 : n; }
  return t.toLowerCase();
}
function applySorts() {
  document.querySelectorAll("#main table").forEach(t => {
    const st = S.sort[sortKey(t)], head = t.querySelector("tr"); if (!head || !head.querySelector("th")) return;
    [...head.children].forEach((th, i) => { th.classList.add("sortable"); th.dataset.dir = st && st.col === i ? st.dir : ""; });
    if (!st) return;
    const body = head.parentNode, rows = [...body.children].filter(r => r !== head && !r.classList.contains("tot")), tot = [...body.children].filter(r => r.classList.contains("tot"));
    rows.sort((x, y) => { const a = cellVal(x.children[st.col]), b = cellVal(y.children[st.col]); return (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b))) * (st.dir === "asc" ? 1 : -1); });
    rows.concat(tot).forEach(r => body.appendChild(r));
  });
}
document.addEventListener("click", e => {
  const th = e.target.closest && e.target.closest("#main th"); if (!th) return;
  const t = th.closest("table"), k = sortKey(t), col = [...th.parentNode.children].indexOf(th), cur = S.sort[k];
  const numeric = th.classList.contains("n");
  S.sort[k] = { col, dir: cur && cur.col === col ? (cur.dir === "asc" ? "desc" : "asc") : numeric ? "desc" : "asc" };
  applySorts();
});
const giftOf = el => { const tr = el.closest("tr[data-id]"); return tr && S.gifts.find(g => g.id === tr.dataset.id); };
document.addEventListener("click", e => {
  const t = e.target;
  if (t.id === "signinbtn") return signIn();
  if (t.id === "retry") return S.token ? start() : signIn();
  if (t.id === "reload") return load().then(render).catch(() => {});
  if (t.dataset.org) return (location.hash = "#org/" + encodeURIComponent(t.dataset.org));
  if (t.id === "approveall") {
    const open = yearGifts().filter(passes).filter(g => g.decision === "Proposed" && g.loc !== "Overhead");
    if (!open.length || !confirm("Approve " + open.length + " gifts at their proposed amounts?")) return;
    return act(() => saveGifts(open.map(g => ({ gift: g, fields: { decision: "Approved", amount: g.proposed, pay: "To send" } }))));
  }
  if (t.id === "addgift") {
    const org = $("#neworg").value.trim(), amt = num($("#newamt").value), veh = $("#newveh").value;
    if (!S.orgs[org]) return say("Pick an organization from the list. Add new ones on the Organizations tab of the sheet first, then press Reload.", true);
    return act(() => addGift(org, amt, veh));
  }
  if (t.id === "addcons") {
    const name = $("#consname").value.trim(); if (!name) return say("Enter the organization's name.", true);
    return act(() => addOrg({ "Organization": name, "Location": $("#consloc").value, "Category": $("#conscat").value, "Directed by": $("#conswho").value, "Notes": $("#consnote").value.trim(), "Status": "Considering" }));
  }
  if (t.dataset.o) {
    const tr = t.closest("tr[data-cons]"), name = tr.dataset.cons;
    if (t.dataset.o === "propose") { const amt = num($('[data-c="amt"]', tr).value), veh = $('[data-c="veh"]', tr).value;
      if (!(amt > 0)) return say("Enter an amount to propose.", true);
      return act(async () => { await addGift(name, amt, veh); if (S.orgs[name] && S.orgs[name]["Status"] === "Considering") await saveOrgField(name, "Status", "Active"); }); }
    if (t.dataset.o === "drop") { if (!confirm("Remove " + name + " from consideration? It stays in the sheet, marked as not pursuing.")) return; return act(() => saveOrgField(name, "Status", "Not pursuing")); }
  }
  if (t.id === "addpledge") {
    const org = $("#plorg").value.trim(), y0 = parseInt($("#plyear").value, 10), amts = $("#plamts").value.split(/[;,\s]+(?=\$?\d)/).map(num).filter(x => x > 0), veh = $("#plveh").value, note = $("#plnote").value.trim();
    if (!S.orgs[org]) return say("Pick an organization from the list.", true);
    if (!(y0 > 2000) || !amts.length) return say("Enter the first year and an amount for each year of the pledge.", true);
    const label = org + " " + y0 + (amts.length > 1 ? "-" + (y0 + amts.length - 1) : "");
    if (!confirm("Record a pledge to " + org + ": " + amts.map((a, i) => (y0 + i) + " " + money(a)).join(", ") + "?")) return;
    // a year that already has an open gift to this organization from this vehicle becomes the pledged gift, so nothing is entered twice
    return act(async () => { const kept = [];
      for (let i = 0; i < amts.length; i++) {
        const ex = S.gifts.find(g => g.year === y0 + i && g.org === org && g.vehicle === veh && !g.pledge && (isProp(g) || g.decision === "Approved") && !isSent(g));
        if (!ex) { await addGift(org, amts[i], veh, null, { year: y0 + i, pledge: label, notes: note }); continue; }
        const fields = { pledge: label }; if (note && !ex.notes) fields.notes = note;
        if (isProp(ex)) fields.proposed = amts[i]; else if (ex.amount !== amts[i]) kept.push((y0 + i) + " stays at the approved " + money(ex.amount));
        await saveGifts([{ gift: ex, fields }]);
      }
      if (kept.length) setTimeout(() => say("Pledge recorded on the existing gifts. " + kept.join("; ") + ". Change the amount on Decide if the pledge differs."), 0);
    });
  }
  if (t.id === "addpay") {
    const org = $("#payorg").value.trim(), amt = num($("#payamt").value), date = $("#paydate").value;
    if (!S.orgs[org]) return say("Pick a payee from the list. Add new ones on the Organizations tab of the sheet first, then press Reload.", true);
    if (!(amt > 0) || !date) return say("Enter an amount and a date.", true);
    if (+date.slice(0, 4) !== S.year && !confirm("That date is not in " + S.year + ". Record it under " + S.year + " anyway?")) return;
    return act(() => addGift(org, amt, $("#payveh").value, { method: $("#paymeth").value, ref: $("#payref").value.trim(), date }));
  }
  if (t.dataset.envveh != null) {
    const card = t.closest(".card"), gs = [...card.querySelectorAll("tr[data-id]")].filter(tr => { const m = $('[data-x="method"]', tr); return m ? m.value === "Check" : true; }).map(giftOf).filter(Boolean);
    return gs.length ? printEnvelopes(gs) : say("None of these gifts has Check chosen as its method. Choose Check in the Method column, or use a row's Envelope button.", true);
  }
  const a = t.dataset.a, g = a && giftOf(t); if (!g) return;
  if (a === "envelope") return printEnvelopes([g]);
  const tr = t.closest("tr"), x = k => { const el = $(`[data-x="${k}"]`, tr); return el ? el.value : ""; };
  const payMethod = x("method") || (methodsFor(g.vehicle).length === 1 ? methodsFor(g.vehicle)[0] : "");
  const F = { approve: { decision: "Approved", amount: g.proposed, pay: "To send" }, defer: { decision: "Deferred" }, decline: { decision: "Declined" },
    reopen: { decision: "Proposed", amount: null, pay: null, proposed: g.proposed || g.amount }, sent: { pay: "Sent", method: payMethod, ref: x("ref"), date: x("date") },
    undecide: { decision: "Proposed", proposed: g.amount || g.proposed, amount: null, pay: null }, confirm: { pay: "Confirmed" }, unsend: { pay: "To send" } }[a];
  if ((a === "decline" || a === "defer") && g.pledge && !confirm("This gift is part of a pledge (" + g.pledge + "). " + (a === "decline" ? "Decline" : "Defer") + " it anyway?")) return;
  if (a === "sent" && !payMethod) return say("Choose how this was paid before marking it sent.", true);
  if (a === "undecide" && !confirm("Are you sure? " + g.org + " (" + money(g.amount) + ") will go back to the Decide screen as a proposal and leave this list.")) return;
  if (a === "reopen" && isSent(g)) return say("This gift is already marked sent. Change it in the sheet if that is wrong.", true);
  if (F) act(() => saveGifts([{ gift: g, fields: F }]));
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "year") { S.year = +t.value; readTargets(); return render(); }
  if (t.id === "showall") { S.showAll = t.checked; return render(); }
  if (t.id === "payveh") { $("#paymeth").innerHTML = methodOpts(t.value, "", true); return; }
  if (t.id === "histprop") { S.histProposed = t.checked; return render(); }
  if (t.id === "chartprop") { S.chartProposed = t.checked; return render(); }
  if (t.id === "lapsedall") { S.lapsedAll = t.checked; return render(); }
  if (t.id === "chartmeasure") { S.chartMeasure = t.value; return render(); }
  if (t.dataset.f) { S.filters[t.dataset.f] = t.value; return render(); }
  if (t.id === "orgnote") return act(() => saveOrgNote(t.dataset.orgname, t.value.trim()));
  if (t.dataset.of) { const name = t.closest(".orgform").dataset.orgname, hd = t.dataset.of, val = t.value.trim();
    return act(async () => { await saveOrgField(name, hd, val);
      const key = { "Location": "loc", "Category": "cat", "Directed by": "who" }[hd]; if (key) S.gifts.forEach(g => { if (g.org === name) g[key] = val; }); }); }
  const g = t.dataset.a && giftOf(t); if (!g) return;
  if (t.dataset.a === "proposed") act(() => saveGifts([{ gift: g, fields: { proposed: num(t.value) } }]));
  if (t.dataset.a === "vehicle") act(() => saveGifts([{ gift: g, fields: { vehicle: t.value } }]));
  if (t.dataset.a === "payfrom") {
    if (g.pledge && !confirm("This gift is part of a pledge (" + g.pledge + "). Moving it from " + g.vehicle + " to " + t.value + " changes which vehicle the pledge is counted under. Move it?")) { t.value = g.vehicle; return; }
    return act(() => saveGifts([{ gift: g, fields: { vehicle: t.value, method: null } }]));
  }
  if (t.dataset.a === "notes") act(() => saveGifts([{ gift: g, fields: { notes: t.value.trim() } }]));
});
window.addEventListener("hashchange", render);
window.addEventListener("load", () => {
  if (DEMO || restoreToken()) return start();
  // Signed in here before: try to get a token without a click. Browsers allow that only if pop-ups are allowed for this
  // page; otherwise the "Sign in with Google" button is still there.
  if (store.get("gt_was")) requestToken().then(start, () => {});
});
// Footer stamp: when the live copy of this file was published, read from the server's Last-Modified header, so it changes with every deploy
fetch("app.js", { method: "HEAD", cache: "no-store" }).then(r => {
  const d = new Date(r.headers.get("Last-Modified") || ""); if (isNaN(d)) return;
  $("#updated").textContent = " · Updated " + d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}).catch(() => {});

/* ---------- demo data (?demo): invented organizations, nothing is saved. Built in demo.js ---------- */
function demoTables() { return window.GT_DEMO_TABLES || window.GT_DEMO.tables(); } // GT_DEMO_TABLES is a test hook

/* ---------- demo banner and "start your own tracker" ----------
   The demo offers to create a new Google Sheet in the visitor's own Drive, blank or filled with the demo data, and
   then opens this page on that sheet (?sheet=<id>). With the drive.file scope the page can see only the sheet it made. */
function demoBar() {
  if (!DEMO || $("#demobar")) return;
  const d = document.createElement("div"); d.id = "demobar";
  d.innerHTML = `<span><b>Demo.</b> The family is borrowed from <i>Pride and Prejudice</i>; every organization and amount is invented. Try anything; changes are not saved and reset when the page reloads.</span><button id="ownbtn" class="primary">Start your own tracker</button>`;
  $("header").after(d);
}
function ownDialog() {
  let d = $("#owndlg"); if (!d) { d = document.createElement("dialog"); d.id = "owndlg"; document.body.appendChild(d); }
  d.innerHTML = `<h2>Start your own tracker</h2>
    <p>This creates one Google Sheet in your own Google Drive and opens it in this tracker. The sheet is yours: it holds all the data, and you decide who it is shared with.</p>
    <p>Google will ask you to sign in and to let this page work with files it creates. It can see only the sheet it makes for you, nothing else in your Drive.</p>
    <div class="choices"><button data-own="blank" class="primary">Create a blank sheet</button><button data-own="demo">Create a sheet with the demo data</button><button data-own="cancel">Cancel</button></div>
    <p class="small">A blank sheet has the headings and starter lists (locations, vehicles, categories) for you to change on its Config tab. The demo version is a copy to experiment with.</p><div id="ownmsg" role="status"></div>`;
  d.showModal();
}
const getToken = () => (tokenFresh() || restoreToken() ? Promise.resolve(S.token) : requestToken());
async function createSheet(withDemo) {
  const token = await getToken();
  const post = async (url, body) => {
    const r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error("Google could not create the sheet (" + r.status + "): " + (await r.text()).slice(0, 300));
    return r.json();
  };
  const v = GT_DEMO.sheetValues(withDemo ? GT_DEMO.tables() : GT_DEMO.blankTables());
  const tabs = ["Organizations", "Gifts", "Budget", "Config"];
  const made = await post(SHEETS, { properties: { title: withDemo ? "Giving Tracker (demo data)" : "Giving Tracker" },
    sheets: tabs.map((title, i) => ({ properties: { sheetId: i + 1, title, gridProperties: { rowCount: 1000, columnCount: 26, frozenRowCount: title === "Budget" ? 0 : 1 } } })) });
  const id = made.spreadsheetId;
  await post(SHEETS + "/" + id + "/values:batchUpdate", { valueInputOption: "USER_ENTERED", data: tabs.map(t => ({ range: t + "!A1", values: v[t] })) });
  // Formatting is a nicety; the tracker works without it, so a failure here is not fatal.
  const fmt = (sheetId, r0, r1, c0, c1, format) => ({ repeatCell: { range: { sheetId, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1 }, cell: { userEnteredFormat: format }, fields: "userEnteredFormat(" + Object.keys(format).join(",") + ")" } });
  const bold = { textFormat: { bold: true } }, money$ = { numberFormat: { type: "NUMBER", pattern: "$#,##0" } };
  try {
    await post(SHEETS + "/" + id + ":batchUpdate", { requests: [fmt(1, 0, 1, 0, 26, bold), fmt(2, 0, 1, 0, 26, bold), fmt(4, 0, 1, 0, 26, bold), fmt(3, 0, 1, 0, 1, bold), ...v.heads.map(r => fmt(3, r, r + 1, 0, 9, bold)),
      fmt(2, 1, 1000, 14, 15, { numberFormat: { type: "DATE", pattern: "yyyy-mm-dd" } }), fmt(2, 1, 1000, 6, 8, money$), fmt(2, 1, 1000, 9, 10, money$),
      fmt(3, 3, v.Budget.length, 1, 5, money$), fmt(3, 3, v.Budget.length, v.shareCol, v.shareCol + 1, { numberFormat: { type: "PERCENT", pattern: "0.0%" } })] });
  } catch (e) { console.warn(e); }
  return id;
}
document.addEventListener("click", async e => {
  const t = e.target;
  if (t.id === "ownbtn") return ownDialog();
  if (!t.dataset.own) return;
  const d = $("#owndlg"), msg = $("#ownmsg");
  if (t.dataset.own === "cancel") return d.close();
  d.querySelectorAll("button").forEach(b => (b.disabled = true)); msg.className = ""; msg.textContent = "Creating the sheet in your Google Drive…";
  try {
    const id = await createSheet(t.dataset.own === "demo"), url = location.origin + location.pathname + "?sheet=" + id;
    d.innerHTML = `<h2>Your sheet is ready</h2><p>Your tracker lives at this address. Bookmark it; it is how you get back to your own data:</p>
      <p><a href="${esc(url)}"><b>${esc(url)}</b></a></p>
      <p>To let family members use it, share the Google Sheet with them and send them the same address. View-only sharing lets them look without changing anything.</p>
      <div class="choices"><a class="btn primary" href="${esc(url)}">Open my tracker</a><a class="btn" target="_blank" rel="noopener" href="https://docs.google.com/spreadsheets/d/${esc(id)}/edit">Open the sheet</a></div>`;
  } catch (err) { msg.className = "err"; msg.textContent = err.message; d.querySelectorAll("button").forEach(b => (b.disabled = false)); }
});

/* ---------- hover tooltip for charts ---------- */
const tipEl = document.createElement("div"); tipEl.id = "tip"; tipEl.hidden = true; document.body.appendChild(tipEl);
document.addEventListener("mousemove", e => {
  const t = e.target.closest && e.target.closest("[data-tip]");
  if (!t) return (tipEl.hidden = true);
  tipEl.textContent = t.dataset.tip; tipEl.hidden = false;
  tipEl.style.left = Math.min(e.clientX + 12, innerWidth - tipEl.offsetWidth - 8) + "px"; tipEl.style.top = e.clientY + 14 + "px";
});
