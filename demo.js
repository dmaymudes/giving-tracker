"use strict";
/* Demo data and new-sheet templates for the giving tracker.
   The family (the Darcys and the Bingleys) and the places are borrowed from Pride and Prejudice; every organization
   and amount is invented. Amounts are in dollars all the same.
   GT_DEMO.tables()       -> [gifts, organizations, config] in the same shape the tracker reads from a sheet
   GT_DEMO.blankTables()  -> the same three tabs with headings and starter lists only
   GT_DEMO.sheetValues(t) -> the four tabs (with formulas) to write into a newly created Google Sheet */
window.GT_DEMO = (function () {
  const OH = ["Org ID", "Organization", "Location", "Category", "Directed by", "Org type", "EIN", "Usual vehicle", "Country", "Address line 1", "Address line 2", "City", "State", "ZIP", "Also appears as", "Notes", "Status", "Website"];
  const GH = ["Gift ID", "Year", "Organization", "Location", "Category", "Directed by", "Org total last year ($)", "Proposed ($)", "Decision", "Amount ($)", "Vehicle", "Payment status", "Method", "Reference", "Date sent", "Notes", "Pledge"];
  const FF = "Family foundation", DAF = "Donor-advised fund", CF = "Community foundation", PE = "Personal";
  const L = "Derbyshire", T = "Hertfordshire", N = "National", I = "International";
  // name, location, category, directed by, vehicle, usual amount, first year (relative to this year), last year (relative; 0 = still current), extras
  const ORGS = [
    ["Lambton Food Bank", L, "Basic Needs", "Darcys", FF, 7500, -4, 0, { addr: ["4 Market Square", "Lambton", "Derbyshire", "DE99 9ZZ"] }],
    ["Lambton Night Shelter", L, "Basic Needs", "Darcys", FF, 5000, -4, 0],
    ["Lambton Parent Network", L, "Family/Parent Support", "Elizabeth", FF, 4000, -4, 0],
    ["Kympton Scholars", L, "Educational Equity", "Elizabeth", DAF, 4000, -4, 0],
    ["Pemberley Youth Orchestra", L, "Arts", "Fitzwilliam", DAF, 2500, -4, 0],
    ["Lambton Playhouse", L, "Arts", "Fitzwilliam", DAF, 1000, -3, 0],
    ["Kympton Neighborhood House", L, "Community Building", "Darcys", FF, 3000, -4, 0, { addr: ["12 Kympton Lane", "Kympton", "Derbyshire", "DE99 9ZY"] }],
    ["Bright Start Childcare Fund", L, "Family/Parent Support", "Elizabeth", FF, 2500, -2, 0],
    ["Lambton Public Radio", L, "Journalism", "Darcys", DAF, 1200, -4, 0],
    ["The Lambton Ledger", L, "Journalism", "Fitzwilliam", DAF, 1000, -1, 0, { note: "Nonprofit newsroom, started giving last year" }],
    ["Lambton Transit Riders", L, "Community Building", "Fitzwilliam", PE, 500, -3, 0, { type: "501c4" }],
    ["Kympton Free Clinic", L, "Health and Mental Health", "Elizabeth", FF, 3000, -4, 0],
    ["Lambton Counseling Collective", L, "Health and Mental Health", "Elizabeth", FF, 2500, -3, 0],
    ["Lambton Tenants Alliance", L, "Basic Needs", "Darcys", FF, 2500, -4, -1, { note: "Merged into Open Door Legal Aid" }],
    ["Welcome Table Refugee Services", L, "Basic Needs", "Elizabeth", FF, 2000, -4, 0],
    ["Riverbend Reading Partners", L, "Educational Equity", "Elizabeth", DAF, 2000, -4, 0],
    ["Derbyshire Budget Watch", L, "Democracy", "Darcys", FF, 2500, -4, 0],
    ["Fair Count Derbyshire", L, "Democracy", "Darcys", PE, 1000, -2, 0, { type: "501c4" }],
    ["Pemberley Woods Arts Center", L, "Arts", "Fitzwilliam", DAF, 1000, -4, -2],
    ["Lambton Diaper Bank", L, "Family/Parent Support", "Elizabeth", FF, 2000, -4, 0],
    ["Lambton Farmers Market", L, "Community Building", "Fitzwilliam", DAF, 500, -4, 0],
    ["Open Door Legal Aid", L, "Basic Needs", "Darcys", FF, 3000, -4, 0],
    ["Lambton Math Circle", L, "Educational Equity", "Fitzwilliam", DAF, 1000, 0, 0, { type: "Fiscally Sponsored", note: "New this year; fiscally sponsored by Kympton Scholars" }],
    ["Kympton Playgarden", L, "Family/Parent Support", "Elizabeth", FF, 2000, -3, 0],
    ["Lambton Street Paper", L, "Journalism", "Darcys", FF, 1500, -4, -1],
    ["Lambton College Foundation", L, "Alumni", "Fitzwilliam", PE, 500, -4, 0],
    ["Oakham Mount Land Trust", T, "Conservation/Climate", "All", FF, 7500, -4, 0, { addr: ["PO Box 12", "Meryton", "Hertfordshire", "HR99 9ZZ"] }],
    ["Meryton Hospice House", T, "Health and Mental Health", "All", FF, 5000, -2, 0, { addr: ["3 Longbourn Road", "Meryton", "Hertfordshire", "HR99 9ZY"], site: "https://example.org" }],
    ["Friends of the Meryton Library", T, "Community Building", "Jane", CF, 2500, -4, 0, { note: "Online giving is card only; the community foundation sends a grant" }],
    ["Longbourn Hedgerow Conservation Association", T, "Conservation/Climate", "All", FF, 3000, -4, 0],
    ["Meryton Health Center", T, "Health and Mental Health", "All", FF, 5000, -4, 0],
    ["Meryton Assembly Rooms", T, "Community Building", "All", FF, 3000, -4, 0],
    ["Longbourn Neighbors Fund", T, "Basic Needs", "All", FF, 3000, -3, 0, { note: "Emergency help for year-round residents" }],
    ["Meryton Food Pantry", T, "Basic Needs", "All", CF, 2000, -4, 0],
    ["Lucas Lodge Players", T, "Arts", "Charles", CF, 1500, -4, 0],
    ["Meryton Historical Society", T, "Community Building", "Jane", DAF, 1000, -4, 0],
    ["Meryton Community Radio", T, "Journalism", "All", FF, 1500, -4, 0],
    ["Netherfield Arts Center", T, "Arts", "Charles", DAF, 1000, -4, 0],
    ["Meryton Housing Partnership", T, "Basic Needs", "All", FF, 2500, -1, 0],
    ["Longbourn Brook Restoration Project", T, "Conservation/Climate", "All", DAF, 2000, -4, 0],
    ["Meryton Farmers Market", T, "Community Building", "All", CF, 500, -4, 0],
    ["Longbourn Orchard Growers Alliance", T, "Community Building", "Jane", CF, 1000, -3, 0],
    ["Meryton Gazette Journalism Project", T, "Journalism", "All", FF, 1500, -2, 0],
    ["Meryton Seniors Council", T, "Community Building", "Charles", DAF, 1000, -4, -1],
    ["Longbourn Community Kitchen", T, "Basic Needs", "All", CF, 1500, -4, 0],
    ["Netherfield Children's Center", T, "Family/Parent Support", "All", FF, 2000, -4, 0],
    ["Netherfield Music Festival", T, "Arts", "Jane", DAF, 500, -4, 0],
    ["Meryton Field Studies Institute", T, "Conservation/Climate", "All", DAF, 1500, -4, 0],
    ["Open Ballot Project", N, "Democracy", "Fitzwilliam", DAF, 3000, -4, 0],
    ["Clear Skies Climate Fund", N, "Conservation/Climate", "Darcys", DAF, 1500, -4, 0],
    ["Parents Forward Institute", N, "Family/Parent Support", "Elizabeth", DAF, 1000, -4, 0],
    ["Level Districts Education Fund", N, "Democracy", "Fitzwilliam", DAF, 1500, -2, 0],
    ["Hunsford Book Center", N, "Arts", "Fitzwilliam", FF, 2000, -4, -1],
    ["Second Look Justice Data", N, "Democracy", "Fitzwilliam", DAF, 1000, -4, 0],
    ["Rosings College", N, "Alumni", "Fitzwilliam", PE, 1000, -4, 0],
    ["Ashgrove University", N, "Alumni", "Elizabeth", PE, 1000, -4, 0],
    ["Common Table Health Access", N, "Health and Mental Health", "Elizabeth", DAF, 1500, -3, 0],
    ["Gracechurch Street Policy Lab", N, "Democracy", "Darcys", FF, 3000, -4, 0],
    ["Rural Newsroom Fund", N, "Journalism", "Darcys", DAF, 1000, -1, 0],
    ["Blue Mountain Clinic Partners", I, "Health and Mental Health", "Elizabeth", DAF, 1500, -4, 0],
    ["Global Girls Schooling Fund", I, "Educational Equity", "Elizabeth", DAF, 1500, -4, 0],
    ["Clean Wells Collective", I, "Basic Needs", "Darcys", DAF, 1000, -3, 0]
  ];
  const EVALUATE = [
    ["Netherfield Park Trust", T, "Conservation/Climate", "All", "Suggested at the summer family meeting", "Considering"],
    ["Lambton Bike Works", L, "Community Building", "Fitzwilliam", "Charles heard good things about the youth program", "Considering"],
    ["Pemberley Chorus", L, "Arts", "Fitzwilliam", "Looked at last year; decided not to add", "Not pursuing"]
  ];
  const OVERHEAD = [["Charities Registration Office", 25, "Card", 2, "Annual registration"], ["Annual Return Filing Service", 180, "Card", 4, "Tax filing"], ["Phillips & Gardiner Advisors", 2400, "Check", 6, "Advisor fee"]];
  const METHODS = { [FF]: ["Check", "eCheck", "Card"], [DAF]: ["Online grant"], [CF]: ["Online grant"], [PE]: ["Card", "Check"] };

  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const p2 = n => String(n).padStart(2, "0");

  // ret: the envelope return addresses, "Location: line | line | line", with "Other" for every other location
  function configTable(y, lists, targets, budgets, ret) {
    const head = ["Location", "Vehicle", "Category", "Directed by", "Org type", "Decision", "Payment status", "Method", "Vehicle methods", "Switchable vehicles", "", "Soft target", y, "Source / notes", "", "Vehicle budget", y, "Source / notes", "", "Return addresses"];
    const n = Math.max(targets.length, budgets.length, ret.length, ...lists.map(l => l.length)), rows = [head];
    for (let i = 0; i < n; i++) rows.push(lists.map(l => (l[i] == null ? "" : l[i])).concat([""], targets[i] || ["", "", ""], [""], budgets[i] || ["", "", ""], ["", ret[i] || ""]));
    return rows;
  }
  const CATS = ["Alumni", "Arts", "Basic Needs", "Community Building", "Conservation/Climate", "Democracy", "Educational Equity", "Family/Parent Support", "Health and Mental Health", "Journalism"];
  const DECISIONS = ["Proposed", "Approved", "Declined", "Deferred"], PAY = ["To send", "Sent", "Confirmed"];

  function tables(now) {
    now = now || new Date();
    const y = now.getFullYear(), mo = now.getMonth() + 1, day = now.getDate(), prog = (mo - 1 + Math.min(day, 30) / 30) / 12, R = rng(20261208);
    const orgs = [OH], gifts = [GH]; let on = 1, gn = 1, check = 1001, grant = 50210;
    const org = (name, loc, cat, who, veh, x) => { x = x || {}; const a = x.addr || [];
      orgs.push(["O" + String(on++).padStart(3, "0"), name, loc, cat, who, x.type || (loc === "Overhead" ? "Other" : "501c3"), "", veh || "", a.length ? "England" : "", a[0] || "", "", a[1] || "", a[2] || "", a[3] || "", "", x.note || "", x.status || "", x.site || ""]); };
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
        if (name === "Lambton Playhouse") { gift(yr, name, { proposed: amt, decision: "Declined", vehicle: veh, notes: "Paused while they look for a new space" }); continue; }
        if (name === "Rosings College") { gift(yr, name, { proposed: amt, decision: "Declined", vehicle: veh, notes: "Skipping this year" }); continue; }
        if (name === "Gracechurch Street Policy Lab" || name === "Meryton Field Studies Institute") { gift(yr, name, { proposed: amt, decision: "Deferred", vehicle: veh, notes: name === "Gracechurch Street Policy Lab" ? "Waiting for their annual report" : "Decide after the site visit" }); continue; }
        if (name === "Lambton Food Bank") { gift(yr, name, { proposed: amt + 2500, decision: "Proposed", vehicle: veh, notes: "Asked for more this year; demand is up" }); continue; }
        if (name === "Longbourn Neighbors Fund") { gift(yr, name, { proposed: amt, decision: "Proposed", vehicle: veh, notes: "Fitzwilliam to confirm the amount with Jane" }); continue; }
        const pledge = name === "Meryton Hospice House" ? "Meryton Hospice House " + (y - 1) + "-" + (y + 1) : "";
        if (u < a) { const p = paid(veh), d = dateIn(yr, mo, day), recent = +d.slice(5, 7) === mo; gift(yr, name, { proposed: amt, decision: "Approved", amount: amt, vehicle: veh, pay: recent ? "Sent" : "Confirmed", method: p.method, ref: p.ref, date: d, pledge }); }
        else if (u < b) gift(yr, name, { proposed: amt, decision: "Approved", amount: name === "Open Ballot Project" ? amt - 1000 : amt, vehicle: veh, pay: "To send", method: METHODS[veh].length === 1 ? METHODS[veh][0] : "", pledge, notes: name === "Open Ballot Project" ? "Trimmed to make room for the Level Districts gift" : "" });
        else gift(yr, name, { proposed: amt, decision: "Proposed", vehicle: veh, pledge });
      }
    });
    // a second gift to one organization in the same year, a paid pledge year, and future pledge years
    [y - 1, y].forEach(yr => { if (yr < y || mo >= 4) gift(yr, "Lambton Food Bank", { decision: "Approved", amount: 1000, vehicle: PE, pay: "Confirmed", method: "Card", date: yr + "-04-" + p2(yr < y || mo > 4 ? 18 : Math.min(18, day)), notes: "Spring appeal" }); });
    gifts.forEach(g => { if (g[2] === "Meryton Hospice House" && g[1] === y - 1) g[16] = "Meryton Hospice House " + (y - 1) + "-" + (y + 1); });
    gift(y + 1, "Meryton Hospice House", { proposed: 5000, decision: "Proposed", vehicle: FF, pledge: "Meryton Hospice House " + (y - 1) + "-" + (y + 1), notes: "Final year of a three-year pledge" });
    gift(y + 1, "Lambton Parent Network", { proposed: 3000, decision: "Proposed", vehicle: FF, pledge: "Lambton Parent Network " + (y + 1) + "-" + (y + 2), notes: "Agreed by email in June" });
    gift(y + 2, "Lambton Parent Network", { proposed: 2000, decision: "Proposed", vehicle: FF, pledge: "Lambton Parent Network " + (y + 1) + "-" + (y + 2), notes: "Agreed by email in June" });
    EVALUATE.forEach(([name, loc, cat, who, note, status]) => org(name, loc, cat, who, "", { note, status }));
    OVERHEAD.forEach(([name, amt, method, month, note]) => { org(name, "Overhead", "Overhead", "All", FF, { type: "Other" });
      for (let yr = y - 4; yr <= y; yr++) if (yr < y || month < mo) gift(yr, name, { decision: "Approved", amount: amt, vehicle: FF, pay: "Confirmed", method, ref: method === "Check" ? String(check++) : "", date: yr + "-" + p2(month) + "-15", notes: note }); });
    gifts.splice(1, gifts.length - 1, ...gifts.slice(1).sort((p, q) => p[1] - q[1])); // by year, as a sheet kept over time would be
    gifts.slice(1).forEach((g, i) => (g[0] = "G" + String(i + 1).padStart(4, "0")));

    const cfg = configTable(y,
      [[L, T, N, I, "Overhead"], [FF, DAF, CF, PE], CATS.concat(["Overhead"]), ["Elizabeth", "Fitzwilliam", "Darcys", "Jane", "Charles", "All"], ["501c3", "501c4", "Fiscally Sponsored", "Other"], DECISIONS, PAY, ["Check", "eCheck", "Card", "Online grant", "Other"],
        Object.keys(METHODS).map(v => v + ": " + METHODS[v].join(", ")), [FF, DAF]],
      [["Total giving, excluding overhead ($)", 120000, "Agreed at the January family meeting"], [L + ", maximum share of total", 0.45, "Keep room for Hertfordshire"], [T + ", minimum share of total", 0.35, ""],
        [L + ", maximum number of gifts", 24, "Fewer, larger gifts"], [L + ", maximum gifts of $2,500 or less", 14, ""]],
      [[CF, 10500, "Spendable amount the community foundation set for this year"]],
      [T + ": The Bingleys | Netherfield Park | Meryton, Hertfordshire HT99 1NP", "Other: The Darcys | Pemberley House | Lambton, Derbyshire DE99 1PH"]);
    return [gifts, orgs, cfg];
  }

  function blankTables(now) {
    const y = (now || new Date()).getFullYear();
    const cfg = configTable(y,
      [["Local", "National", "International", "Other", "Overhead"], ["Foundation", "Donor-advised fund", "Personal"], CATS.concat(["Overhead"]), ["All"], ["501c3", "501c4", "Fiscally Sponsored", "Other"], DECISIONS, PAY, ["Check", "eCheck", "Card", "Online grant", "Other"],
        ["Foundation: Check, eCheck, Card", "Donor-advised fund: Online grant", "Personal: Card, Check"], ["Foundation", "Donor-advised fund"]],
      [["Total giving, excluding overhead ($)", "", "Optional: this year's giving target in dollars"], ["Local, maximum share of total", "", "Optional: a fraction such as 0.4. Name these rows after your own locations."],
        ["Local, minimum share of total", "", "Optional"], ["Local, maximum number of gifts", "", "Optional"], ["Local, maximum gifts of $2,500 or less", "", "Optional"]],
      [["", "", "Optional: a vehicle name and the amount it has available this year"]],
      ["Other: Your name | Street address | City ST ZIP"]);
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
