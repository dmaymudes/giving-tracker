"use strict";
/* Demo data and new-sheet templates for the giving tracker.
   Everything here is invented: the places (Larkhaven, Tern Island), the people and every organization and amount.
   GT_DEMO.tables()       -> [gifts, organizations, config] in the same shape the tracker reads from a sheet
   GT_DEMO.blankTables()  -> the same three tabs with headings and starter lists only
   GT_DEMO.sheetValues(t) -> the four tabs (with formulas) to write into a newly created Google Sheet */
window.GT_DEMO = (function () {
  const OH = ["Org ID", "Organization", "Location", "Category", "Directed by", "Org type", "EIN", "Usual vehicle", "Country", "Address line 1", "Address line 2", "City", "State", "ZIP", "Also appears as", "Notes", "Status", "Website"];
  const GH = ["Gift ID", "Year", "Organization", "Location", "Category", "Directed by", "Org total last year ($)", "Proposed ($)", "Decision", "Amount ($)", "Vehicle", "Payment status", "Method", "Reference", "Date sent", "Notes", "Pledge"];
  const FF = "Family foundation", DAF = "Donor-advised fund", CF = "Community foundation", PE = "Personal";
  const L = "Larkhaven", T = "Tern Island", N = "National", I = "International";
  // name, location, category, directed by, vehicle, usual amount, first year (relative to this year), last year (relative; 0 = still current), extras
  const ORGS = [
    ["Larkhaven Food Bank", L, "Basic Needs", "A&J", FF, 7500, -4, 0, { addr: ["410 Mill Street", L, "OR", "97999"] }],
    ["Lantern Street Shelter", L, "Basic Needs", "A&J", FF, 5000, -4, 0],
    ["Larkhaven Parent Network", L, "Family/Parent Support", "Jordan", FF, 4000, -4, 0],
    ["Eastbank Scholars", L, "Educational Equity", "Jordan", DAF, 4000, -4, 0],
    ["Larkhaven Youth Symphony", L, "Arts", "Alex", DAF, 2500, -4, 0],
    ["Second Story Theater", L, "Arts", "Alex", DAF, 1000, -3, 0],
    ["Maple Hill Neighborhood House", L, "Community Building", "A&J", FF, 3000, -4, 0, { addr: ["88 Maple Hill Road", L, "OR", "97999"] }],
    ["Bright Start Childcare Fund", L, "Family/Parent Support", "Jordan", FF, 2500, -2, 0],
    ["Larkhaven Public Radio", L, "Journalism", "A&J", DAF, 1200, -4, 0],
    ["The Larkhaven Ledger", L, "Journalism", "Alex", DAF, 1000, -1, 0, { note: "Nonprofit newsroom, started giving last year" }],
    ["Greenline Transit Riders", L, "Community Building", "Alex", PE, 500, -3, 0, { type: "501c4" }],
    ["Northside Free Clinic", L, "Health and Mental Health", "Jordan", FF, 3000, -4, 0],
    ["Harborview Counseling Collective", L, "Health and Mental Health", "Jordan", FF, 2500, -3, 0],
    ["Larkhaven Tenants Alliance", L, "Basic Needs", "A&J", FF, 2500, -4, -1, { note: "Merged into Open Door Legal Aid" }],
    ["Welcome Table Refugee Services", L, "Basic Needs", "Jordan", FF, 2000, -4, 0],
    ["Riverbend Reading Partners", L, "Educational Equity", "Jordan", DAF, 2000, -4, 0],
    ["Larkhaven Budget Watch", L, "Democracy", "A&J", FF, 2500, -4, 0],
    ["Fair Count Larkhaven", L, "Democracy", "A&J", PE, 1000, -2, 0, { type: "501c4" }],
    ["Stone Bridge Arts Center", L, "Arts", "Alex", DAF, 1000, -4, -2],
    ["Cedar Street Diaper Bank", L, "Family/Parent Support", "Jordan", FF, 2000, -4, 0],
    ["Larkhaven Farmers Market Alliance", L, "Community Building", "Alex", DAF, 500, -4, 0],
    ["Open Door Legal Aid", L, "Basic Needs", "A&J", FF, 3000, -4, 0],
    ["Larkhaven Math Circle", L, "Educational Equity", "Alex", DAF, 1000, 0, 0, { type: "Fiscally Sponsored", note: "New this year; fiscally sponsored by Eastbank Scholars" }],
    ["Kite Hill Playgarden", L, "Family/Parent Support", "Jordan", FF, 2000, -3, 0],
    ["Night Bus Street Paper", L, "Journalism", "A&J", FF, 1500, -4, -1],
    ["Larkhaven Community College Foundation", L, "Alumni", "Alex", PE, 500, -4, 0],
    ["Tern Island Land Trust", T, "Conservation/Climate", "All", FF, 7500, -4, 0, { addr: ["PO Box 12", T, "ME", "04999"] }],
    ["Tern Island Hospice House", T, "Health and Mental Health", "All", FF, 5000, -2, 0, { addr: ["3 Lantern Way", T, "ME", "04999"], site: "https://example.org" }],
    ["Friends of the Tern Island Library", T, "Community Building", "Robin", CF, 2500, -4, 0, { note: "Online giving is card only; the community foundation sends a grant" }],
    ["Saltmarsh Conservation Association", T, "Conservation/Climate", "All", FF, 3000, -4, 0],
    ["Tern Island Health Center", T, "Health and Mental Health", "All", FF, 5000, -4, 0],
    ["Oyster Point Community Hall", T, "Community Building", "All", FF, 3000, -4, 0],
    ["Island Neighbors Fund", T, "Basic Needs", "All", FF, 3000, -3, 0, { note: "Emergency help for year-round residents" }],
    ["Tern Island Food Pantry", T, "Basic Needs", "All", CF, 2000, -4, 0],
    ["Driftwood Stage Company", T, "Arts", "Robin", CF, 1500, -4, 0],
    ["Tern Island Historical Society", T, "Community Building", "Robin", DAF, 1000, -4, 0],
    ["Island Public Radio", T, "Journalism", "All", FF, 1500, -4, 0],
    ["Lighthouse Arts Center", T, "Arts", "Robin", DAF, 1000, -4, 0],
    ["Tern Island Housing Partnership", T, "Basic Needs", "All", FF, 2500, -1, 0],
    ["Herring Run Restoration Project", T, "Conservation/Climate", "All", DAF, 2000, -4, 0],
    ["Island Farmers Market", T, "Community Building", "All", CF, 500, -4, 0],
    ["Tern Island Shellfish Alliance", T, "Community Building", "Robin", CF, 1000, -3, 0],
    ["Outer Shore Journalism Project", T, "Journalism", "All", FF, 1500, -2, 0],
    ["Tern Island Seniors Council", T, "Community Building", "Robin", DAF, 1000, -4, -1],
    ["Island Community Kitchen", T, "Basic Needs", "All", CF, 1500, -4, 0],
    ["Bayberry Children's Center", T, "Family/Parent Support", "All", FF, 2000, -4, 0],
    ["Tern Island Music Festival", T, "Arts", "Robin", DAF, 500, -4, 0],
    ["Coastal Studies Institute", T, "Conservation/Climate", "All", DAF, 1500, -4, 0],
    ["Open Ballot Project", N, "Democracy", "Alex", DAF, 3000, -4, 0],
    ["Clear Skies Climate Fund", N, "Conservation/Climate", "A&J", DAF, 1500, -4, 0],
    ["Parents Forward Institute", N, "Family/Parent Support", "Jordan", DAF, 1000, -4, 0],
    ["Level Districts Education Fund", N, "Democracy", "Alex", DAF, 1500, -2, 0],
    ["Paper Lantern Book Center", N, "Arts", "Alex", FF, 2000, -4, -1],
    ["Second Look Justice Data", N, "Democracy", "Alex", DAF, 1000, -4, 0],
    ["Whitlock College", N, "Alumni", "Alex", PE, 1000, -4, 0],
    ["Ashgrove University", N, "Alumni", "Jordan", PE, 1000, -4, 0],
    ["Common Table Health Access", N, "Health and Mental Health", "Jordan", DAF, 1500, -3, 0],
    ["Longview Policy Lab", N, "Democracy", "A&J", FF, 3000, -4, 0],
    ["Rural Newsroom Fund", N, "Journalism", "A&J", DAF, 1000, -1, 0],
    ["Blue Mountain Clinic Partners", I, "Health and Mental Health", "Jordan", DAF, 1500, -4, 0],
    ["Global Girls Schooling Fund", I, "Educational Equity", "Jordan", DAF, 1500, -4, 0],
    ["Clean Wells Collective", I, "Basic Needs", "A&J", DAF, 1000, -3, 0]
  ];
  const EVALUATE = [
    ["Tern Island Dune Trust", T, "Conservation/Climate", "All", "Suggested at the summer family meeting", "Considering"],
    ["Larkhaven Bike Works", L, "Community Building", "Alex", "Robin heard good things about the youth program", "Considering"],
    ["Harbor Lights Chorus", L, "Arts", "Alex", "Looked at last year; decided not to add", "Not pursuing"]
  ];
  const OVERHEAD = [["State Charities Office", 25, "Card", 2, "Annual registration"], ["Form 990 Filing Service", 180, "Card", 4, "Tax filing"], ["Kestrel Giving Advisors", 2400, "Check", 6, "Advisor fee"]];
  const METHODS = { [FF]: ["Check", "eCheck", "Card"], [DAF]: ["Online grant"], [CF]: ["Online grant"], [PE]: ["Card", "Check"] };

  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const p2 = n => String(n).padStart(2, "0");

  function configTable(y, lists, targets, budgets) {
    const head = ["Location", "Vehicle", "Category", "Directed by", "Org type", "Decision", "Payment status", "Method", "Vehicle methods", "Switchable vehicles", "", "Soft target", y, "Source / notes", "", "Vehicle budget", y, "Source / notes"];
    const n = Math.max(targets.length, budgets.length, ...lists.map(l => l.length)), rows = [head];
    for (let i = 0; i < n; i++) rows.push(lists.map(l => (l[i] == null ? "" : l[i])).concat([""], targets[i] || ["", "", ""], [""], budgets[i] || ["", "", ""]));
    return rows;
  }
  const CATS = ["Alumni", "Arts", "Basic Needs", "Community Building", "Conservation/Climate", "Democracy", "Educational Equity", "Family/Parent Support", "Health and Mental Health", "Journalism"];
  const DECISIONS = ["Proposed", "Approved", "Declined", "Deferred"], PAY = ["To send", "Sent", "Confirmed"];

  function tables(now) {
    now = now || new Date();
    const y = now.getFullYear(), mo = now.getMonth() + 1, day = now.getDate(), prog = (mo - 1 + Math.min(day, 30) / 30) / 12, R = rng(20261208);
    const orgs = [OH], gifts = [GH]; let on = 1, gn = 1, check = 1001, grant = 50210;
    const org = (name, loc, cat, who, veh, x) => { x = x || {}; const a = x.addr || [];
      orgs.push(["O" + String(on++).padStart(3, "0"), name, loc, cat, who, x.type || (loc === "Overhead" ? "Other" : "501c3"), "", veh || "", a.length ? "USA" : "", a[0] || "", "", a[1] || "", a[2] || "", a[3] || "", "", x.note || "", x.status || "", x.site || ""]); };
    const gift = (year, name, o) => gifts.push(["G" + String(gn++).padStart(4, "0"), year, name, "", "", "", "", o.proposed || "", o.decision, o.amount || "", o.vehicle, o.pay || "", o.method || "", o.ref || "", o.date || "", o.notes || "", o.pledge || ""]);
    const paid = (veh, forceMethod) => { const ms = METHODS[veh], r = R(), method = forceMethod || (veh === FF ? (r < 0.7 ? "Check" : r < 0.92 ? "eCheck" : "Card") : veh === PE ? (r < 0.8 ? "Card" : "Check") : ms[0]);
      return { method, ref: method === "Check" ? String(check++) : method === "Online grant" ? "GR-" + grant++ : "" }; };
    const dateIn = (year, lastMonth, lastDay) => { // giving bunches up in spring and at year end
      const w = [2, 2, 5, 6, 4, 3, 2, 2, 3, 5, 9, 14].slice(0, lastMonth), tot = w.reduce((a, b) => a + b, 0); let r = R() * tot, m = 0;
      while (m < w.length - 1 && r > w[m]) r -= w[m++];
      const d = 1 + Math.floor(R() * (m + 1 === lastMonth && lastDay ? lastDay : 28)); return year + "-" + p2(m + 1) + "-" + p2(d); };
    const stepped = (base, yr) => (yr <= y - 3 && base >= 2000 ? Math.round(base * 0.8 / 500) * 500 : base);

    ORGS.forEach(([name, loc, cat, who, veh, base, first, last, x], idx) => {
      org(name, loc, cat, who, veh, x);
      for (let yr = y + first; yr <= y + last; yr++) {
        const amt = stepped(base, yr);
        if (yr < y) { const p = paid(veh); gift(yr, name, { decision: "Approved", amount: amt, vehicle: veh, pay: "Confirmed", method: p.method, ref: p.ref, date: dateIn(yr, 12) }); continue; }
        // this year: some sent, some approved and waiting, the rest still proposed; further along later in the year
        const u = (idx * 0.618 + 0.11) % 1, a = 0.15 + 0.6 * prog, b = a + 0.2;
        if (name === "Second Story Theater") { gift(yr, name, { proposed: amt, decision: "Declined", vehicle: veh, notes: "Paused while they look for a new space" }); continue; }
        if (name === "Whitlock College") { gift(yr, name, { proposed: amt, decision: "Declined", vehicle: veh, notes: "Skipping this year" }); continue; }
        if (name === "Longview Policy Lab" || name === "Coastal Studies Institute") { gift(yr, name, { proposed: amt, decision: "Deferred", vehicle: veh, notes: name === "Longview Policy Lab" ? "Waiting for their annual report" : "Decide after the site visit" }); continue; }
        if (name === "Larkhaven Food Bank") { gift(yr, name, { proposed: amt + 2500, decision: "Proposed", vehicle: veh, notes: "Asked for more this year; demand is up" }); continue; }
        if (name === "Island Neighbors Fund") { gift(yr, name, { proposed: amt, decision: "Proposed", vehicle: veh, notes: "Alex to confirm the amount with Robin" }); continue; }
        const pledge = name === "Tern Island Hospice House" ? "Hospice House " + (y - 1) + "-" + (y + 1) : "";
        if (u < a) { const p = paid(veh), d = dateIn(yr, mo, day), recent = +d.slice(5, 7) === mo; gift(yr, name, { proposed: amt, decision: "Approved", amount: amt, vehicle: veh, pay: recent ? "Sent" : "Confirmed", method: p.method, ref: p.ref, date: d, pledge }); }
        else if (u < b) gift(yr, name, { proposed: amt, decision: "Approved", amount: name === "Open Ballot Project" ? amt - 1000 : amt, vehicle: veh, pay: "To send", method: METHODS[veh].length === 1 ? METHODS[veh][0] : "", pledge, notes: name === "Open Ballot Project" ? "Trimmed to make room for the Level Districts gift" : "" });
        else gift(yr, name, { proposed: amt, decision: "Proposed", vehicle: veh, pledge });
      }
    });
    // a second gift to one organization in the same year, a paid pledge year, and future pledge years
    [y - 1, y].forEach(yr => { if (yr < y || mo >= 4) gift(yr, "Larkhaven Food Bank", { decision: "Approved", amount: 1000, vehicle: PE, pay: "Confirmed", method: "Card", date: yr + "-04-" + p2(yr < y || mo > 4 ? 18 : Math.min(18, day)), notes: "Spring appeal" }); });
    gifts.forEach(g => { if (g[2] === "Tern Island Hospice House" && g[1] === y - 1) g[16] = "Hospice House " + (y - 1) + "-" + (y + 1); });
    gift(y + 1, "Tern Island Hospice House", { proposed: 5000, decision: "Proposed", vehicle: FF, pledge: "Hospice House " + (y - 1) + "-" + (y + 1), notes: "Final year of a three-year pledge" });
    gift(y + 1, "Larkhaven Parent Network", { proposed: 3000, decision: "Proposed", vehicle: FF, pledge: "Parent Network " + (y + 1) + "-" + (y + 2), notes: "Agreed by email in June" });
    gift(y + 2, "Larkhaven Parent Network", { proposed: 2000, decision: "Proposed", vehicle: FF, pledge: "Parent Network " + (y + 1) + "-" + (y + 2), notes: "Agreed by email in June" });
    EVALUATE.forEach(([name, loc, cat, who, note, status]) => org(name, loc, cat, who, "", { note, status }));
    OVERHEAD.forEach(([name, amt, method, month, note]) => { org(name, "Overhead", "Overhead", "All", FF, { type: "Other" });
      for (let yr = y - 4; yr <= y; yr++) if (yr < y || month < mo) gift(yr, name, { decision: "Approved", amount: amt, vehicle: FF, pay: "Confirmed", method, ref: method === "Check" ? String(check++) : "", date: yr + "-" + p2(month) + "-15", notes: note }); });
    gifts.splice(1, gifts.length - 1, ...gifts.slice(1).sort((p, q) => p[1] - q[1])); // by year, as a sheet kept over time would be
    gifts.slice(1).forEach((g, i) => (g[0] = "G" + String(i + 1).padStart(4, "0")));

    const cfg = configTable(y,
      [[L, T, N, I, "Overhead"], [FF, DAF, CF, PE], CATS.concat(["Overhead"]), ["Alex", "Jordan", "A&J", "Robin", "All"], ["501c3", "501c4", "Fiscally Sponsored", "Other"], DECISIONS, PAY, ["Check", "eCheck", "Card", "Online grant", "Other"],
        Object.keys(METHODS).map(v => v + ": " + METHODS[v].join(", ")), [FF, DAF]],
      [["Total giving, excluding overhead ($)", 120000, "Agreed at the January family meeting"], [L + ", maximum share of total", 0.45, "Keep room for Tern Island"], [T + ", minimum share of total", 0.35, ""],
        [L + ", maximum number of gifts", 24, "Fewer, larger gifts"], [L + ", maximum gifts of $2,500 or less", 14, ""]],
      [[CF, 10500, "Spendable amount the community foundation set for this year"]]);
    return [gifts, orgs, cfg];
  }

  function blankTables(now) {
    const y = (now || new Date()).getFullYear();
    const cfg = configTable(y,
      [["Local", "National", "International", "Other", "Overhead"], ["Foundation", "Donor-advised fund", "Personal"], CATS.concat(["Overhead"]), ["All"], ["501c3", "501c4", "Fiscally Sponsored", "Other"], DECISIONS, PAY, ["Check", "eCheck", "Card", "Online grant", "Other"],
        ["Foundation: Check, eCheck, Card", "Donor-advised fund: Online grant", "Personal: Card, Check"], ["Foundation", "Donor-advised fund"]],
      [["Total giving, excluding overhead ($)", "", "Optional: this year's giving target in dollars"], ["Local, maximum share of total", "", "Optional: a fraction such as 0.4. Name these rows after your own locations."],
        ["Local, minimum share of total", "", "Optional"], ["Local, maximum number of gifts", "", "Optional"], ["Local, maximum gifts of $2,500 or less", "", "Optional"]],
      [["", "", "Optional: a vehicle name and the amount it has available this year"]]);
    return [[GH], [OH], cfg];
  }

  /* The values to write into a new Google Sheet: the three tabs above plus a Budget summary tab, with the
     lookup formulas the Gifts tab uses filled down so rows added later pick them up. */
  function sheetValues(t, now) {
    const [g, o, c] = t, y = (now || new Date()).getFullYear(), ROWS = 1000, col = i => String.fromCharCode(65 + i);
    const zi = OH.indexOf("ZIP"), orgs = o.map((r, i) => (i && r[zi] ? r.map((v, k) => (k === zi ? "'" + v : v)) : r)); // keep leading zeros
    const lookup = (r, c2, miss) => `=IF($C${r}="","",IFERROR(INDEX(Organizations!$${c2}:$${c2},MATCH($C${r},Organizations!$B:$B,0)),"${miss}"))`;
    const gifts = [g[0]];
    for (let r = 2; r <= ROWS; r++) { const src = g[r - 1] || ["", "", ""], row = src.slice();
      row[3] = lookup(r, "C", "not in Organizations"); row[4] = lookup(r, "D", ""); row[5] = lookup(r, "E", ""); row[6] = `=IF($C${r}="","",SUMIFS($J:$J,$C:$C,$C${r},$B:$B,$B${r}-1))`; gifts.push(row); }
    const ch = c[0], ti = ch.indexOf("Soft target"), totalRow = c.findIndex(r => r[ti] === "Total giving, excluding overhead ($)");
    const list = h => c.slice(1).map(r => r[ch.indexOf(h)]).filter(Boolean), locs = list("Location").filter(l => l !== "Overhead"), vehs = list("Vehicle");
    const head = ["Still proposed ($)", "Approved ($)", "Of which sent ($)", "Approved + proposed ($)", "Gifts approved", "Share of giving"];
    const line = (r, k, tot) => [`=SUMIFS(Gifts!$H:$H,Gifts!$B:$B,$B$1,Gifts!$${k}:$${k},$A${r},Gifts!$I:$I,"Proposed")+SUMIFS(Gifts!$H:$H,Gifts!$B:$B,$B$1,Gifts!$${k}:$${k},$A${r},Gifts!$I:$I,"Deferred")`,
      `=SUMIFS(Gifts!$J:$J,Gifts!$B:$B,$B$1,Gifts!$${k}:$${k},$A${r},Gifts!$I:$I,"Approved")`,
      `=SUMIFS(Gifts!$J:$J,Gifts!$B:$B,$B$1,Gifts!$${k}:$${k},$A${r},Gifts!$L:$L,"Sent")+SUMIFS(Gifts!$J:$J,Gifts!$B:$B,$B$1,Gifts!$${k}:$${k},$A${r},Gifts!$L:$L,"Confirmed")`,
      `=B${r}+C${r}`, `=COUNTIFS(Gifts!$B:$B,$B$1,Gifts!$${k}:$${k},$A${r},Gifts!$I:$I,"Approved")`, `=IF($E$${tot}=0,0,E${r}/$E$${tot})`];
    const sums = (a, b) => ["B", "C", "D", "E", "F"].map(x => `=SUM(${x}${a}:${x}${b})`);
    const budget = [["Year", y, "Change the year in B1. This tab is a summary for reading in the sheet; the tracker page does its own sums. If you add a location or vehicle on the Config tab, add a row for it here."], [], ["By location"].concat(head, ["Soft target"])];
    const l0 = 4, lt = l0 + locs.length;
    locs.forEach((k, i) => budget.push([k].concat(line(l0 + i, "D", lt))));
    budget.push(["Total giving, excluding overhead"].concat(sums(l0, lt - 1), [""], [totalRow > 0 ? `=Config!$${col(ti + 1)}$${totalRow + 1}` : ""]));
    budget.push(["Overhead", "", `=SUMIFS(Gifts!$J:$J,Gifts!$B:$B,$B$1,Gifts!$D:$D,$A${lt + 1},Gifts!$I:$I,"Approved")`], [], ["By vehicle"].concat(head));
    const v0 = lt + 4, vt = v0 + vehs.length;
    vehs.forEach((k, i) => budget.push([k].concat(line(v0 + i, "K", vt))));
    budget.push(["Total, including overhead"].concat(sums(v0, vt - 1)));
    return { Organizations: orgs, Gifts: gifts, Budget: budget, Config: c, heads: [2, v0 - 2], shareCol: 6 };
  }
  return { tables, blankTables, sheetValues };
})();
