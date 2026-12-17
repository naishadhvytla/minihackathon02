// UC04 Field Review Console — reads from Supabase when configured, otherwise from the bundled JSON in ./data
const SB_URL = (window.SUPABASE_URL || "").replace(/\/$/, "");
const SB_KEY = window.SUPABASE_ANON_KEY || "";
const USE_SB = !!(SB_URL && SB_KEY);
const PAGE = 50;
const fmt = (v, d = 0) => v == null || isNaN(v) ? "–" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, d = 1) => v == null ? "–" : (100 * v).toFixed(d) + " %";
const $ = (id) => document.getElementById(id);
const stateClass = (s) => s === "Review" ? "s-review" : s === "Review – uncertain" ? "s-review-u" : s === "Monitor – uncertain" ? "s-monitor-u" : "s-none";
let S, T, localQueue = null, page = 0, total = 0, rows = [];
const lazy = {}; // tab -> [chart builders], run the first time the tab is visible
const later = (tab, fn) => (lazy[tab] = lazy[tab] || []).push(fn);
function flush(tab) { (lazy[tab] || []).splice(0).forEach((fn) => fn()); }

async function sb(path, headers = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: { apikey: SB_KEY, ...headers } });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r;
}

async function loadMeta() {
  if (USE_SB) {
    try {
      const kv = await (await sb("uc04_kv?select=key,value")).json();
      const m = Object.fromEntries(kv.map((r) => [r.key, r.value]));
      if (m.summary && m.tables) { $("source").textContent = "● live · Supabase"; return [m.summary, m.tables]; }
    } catch (e) { console.warn("Supabase unavailable, using bundled data", e); }
  }
  $("source").textContent = "● bundled snapshot";
  return Promise.all([fetch("data/summary.json").then((r) => r.json()), fetch("data/tables.json").then((r) => r.json())]);
}

function table(el, data, cols, opts = {}) {
  const head = "<thead><tr>" + cols.map((c) => `<th class="${c.num ? "num" : ""}">${c.label}</th>`).join("") + "</tr></thead>";
  const body = "<tbody>" + data.map((r) => `<tr class="${opts.rowClass ? opts.rowClass(r) : ""}">` + cols.map((c) => {
    const v = c.fmt ? c.fmt(r[c.key], r) : r[c.key];
    const style = c.style ? c.style(r[c.key], r) : "";
    return `<td class="${c.num ? "num" : ""}" style="${style}">${v ?? "–"}</td>`;
  }).join("") + "</tr>").join("") + "</tbody>";
  el.innerHTML = head + body;
}

function renderExec() {
  const k = [
    ["Delivered objects", fmt(S.delivered_objects), ""],
    ["Eligible observations", fmt(S.eligible_observations), "accent"],
    ["Outside the decision view", fmt(S.outside_decision_view), ""],
    ["Selected for field review", fmt(S.selected_for_review), "accent"],
    ["Capacity used (cap 15 %)", S.capacity_used_pct.toFixed(2) + " %", ""],
    ["Selected but uncertain", fmt(S.review_uncertain), "warn"],
  ];
  $("kpis").innerHTML = k.map(([l, v, c]) => `<div class="kpi ${c}"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("");
  $("execNarrative").innerHTML = S.narrative?.exec || "";
  const tm = S.test_metrics, b = S.baselines_cost_per_1k;
  $("headlineCards").innerHTML = [
    ["Stress risk ranking", `<b>${S.chosen_model}</b> ranks held-out plots with ROC-AUC <b>${tm["ROC-AUC"].toFixed(3)}</b>. In the daily top 15 %, <b>${pct(tm["Precision@15%"])}</b> of visits find a stress event.`],
    ["Cost vs alternatives", `Cost per 1,000 observations: model <b>${fmt(tm["Cost per 1k obs"], 0)}</b> · low-moisture rule ${fmt(b["Rule: lowest soil moisture"], 0)} · random ${fmt(b["Random 15 %"], 0)} · no visits ${fmt(b["No visits"], 0)} · perfect foresight ${fmt(b["Oracle (perfect foresight)"], 0)}.`],
    ["Yield-loss estimate", `Expected yield loss MAE <b>${tm["Yield MAE (pp)"].toFixed(2)} pp</b>. The 80 % range covered the true value <b>${pct(tm["Yield 80% interval coverage"])}</b> of the time on held-out plots (mean width ${tm["Yield interval mean width (pp)"].toFixed(1)} pp).`],
  ].map(([h, t]) => `<div class="card"><h3>${h}</h3><p>${t}</p></div>`).join("");
  const d = T.daily;
  later("exec", () => new Chart($("dailyChart"), {
    type: "bar",
    data: { labels: d.map((r) => r.date.slice(5)), datasets: [
      { label: "Selected for review", data: d.map((r) => r.selected), backgroundColor: "#2f6b4f", stack: "s" },
      { label: "Eligible, not selected", data: d.map((r) => r.eligible - r.selected), backgroundColor: "#cfd8d2", stack: "s" },
    ] },
    options: { plugins: { legend: { position: "bottom" } }, scales: { x: { stacked: true, ticks: { maxTicksLimit: 12 } }, y: { stacked: true } } },
  }));
}

function renderModels() {
  const ch = S.chosen_model;
  table($("cmpTable"), T.model_comparison, [
    { key: "model", label: "Model" },
    { key: "ROC-AUC", label: "ROC-AUC", num: 1, fmt: (v) => v.toFixed(4) },
    { key: "AUC 95% CI", label: "AUC 95 % CI" },
    { key: "PR-AUC", label: "PR-AUC", num: 1, fmt: (v) => v.toFixed(4) },
    { key: "Recall@15%", label: "Recall @15 %", num: 1, fmt: (v) => pct(v) },
    { key: "Precision@15%", label: "Precision @15 %", num: 1, fmt: (v) => pct(v) },
    { key: "Cost per 1k obs", label: "Cost / 1k", num: 1, fmt: (v) => v.toFixed(1) },
    { key: "Cost/1k 95% CI", label: "Cost 95 % CI" },
    { key: "Yield MAE (pp)", label: "Yield MAE", num: 1, fmt: (v) => v.toFixed(2) },
    { key: "Avg cost increase under failures", label: "Δ cost under failures", num: 1, fmt: (v) => "+" + v.toFixed(1) },
    { key: "Train time (s)", label: "Train s", num: 1, fmt: (v) => v.toFixed(1) },
    { key: "Predict ms / 1k obs", label: "ms / 1k", num: 1, fmt: (v) => v.toFixed(1) },
  ], { rowClass: (r) => (r.model === ch ? "chosen" : "") });
  const m = T.model_comparison;
  const col = (r) => (r.model === ch ? "#2f6b4f" : "#9fb3a8");
  later("models", () => new Chart($("costChart"), { type: "bar", data: { labels: m.map((r) => r.model), datasets: [{ data: m.map((r) => r["Cost per 1k obs"]), backgroundColor: m.map(col) }] },
    options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { min: Math.floor(Math.min(...m.map((r) => r["Cost per 1k obs"])) * 0.97) } } } }));
  later("models", () => new Chart($("aucChart"), { type: "bar", data: { labels: m.map((r) => r.model), datasets: [{ data: m.map((r) => r["ROC-AUC"]), backgroundColor: m.map(col) }] },
    options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { min: Math.floor(Math.min(...m.map((r) => r["ROC-AUC"])) * 100 - 1) / 100 } } } }));
  $("whyModel").innerHTML = S.narrative?.why_model || "";
}

function renderEvidence() {
  table($("ablTable"), T.ablation, [
    { key: "feature set", label: "Feature set" }, { key: "n features", label: "#", num: 1 },
    { key: "ROC-AUC", label: "ROC-AUC", num: 1, fmt: (v) => v.toFixed(4) },
    { key: "Cost per 1k obs", label: "Cost / 1k", num: 1, fmt: (v) => v.toFixed(1) },
    { key: "Δ cost vs previous", label: "Δ cost", num: 1, fmt: (v) => (v == null ? "–" : (v > 0 ? "+" : "") + v.toFixed(1)) },
    { key: "Δ cost 95% CI", label: "Δ 95 % CI (paired)" },
    { key: "block pays?", label: "Kept?", fmt: (v, r) => (r["feature set"] === "numerical" ? "base" : v ? "yes" : "no") },
    { key: "Yield MAE (pp)", label: "Yield MAE", num: 1, fmt: (v) => v.toFixed(3) },
  ], { rowClass: (r) => (r["feature set"] === S.final_feature_set ? "chosen" : "") });
  $("ablNote").innerHTML = S.narrative?.evidence || "";
  $("calib").innerHTML = S.narrative?.calibration || "";
  const rob = T.robustness, models = [...new Set(rob.map((r) => r.model))], scen = [...new Set(rob.map((r) => r.scenario))];
  const vals = rob.map((r) => r["Cost per 1k obs"]), lo = Math.min(...vals), hi = Math.max(...vals);
  const piv = scen.map((s) => Object.fromEntries([["scenario", s], ...models.map((m) => [m, rob.find((r) => r.scenario === s && r.model === m)["Cost per 1k obs"]])]));
  table($("robTable"), piv, [{ key: "scenario", label: "Scenario" }, ...models.map((m) => ({ key: m, label: m + (m === S.chosen_model ? " ✓" : ""), num: 1, fmt: (v) => v.toFixed(1),
    style: (v) => { const a = (v - lo) / (hi - lo || 1); return `background:rgba(166,61,50,${(0.06 + 0.5 * a).toFixed(2)})`; } }))]);
  const e = T.error_breakdown;
  table($("errTable"), e, [{ key: "slice", label: "Slice" }, { key: "value", label: "Value" },
    ...["hit", "unneeded visit", "missed event", "correct no-visit"].map((k) => ({ key: k, label: k, num: 1, fmt: (v) => pct(v) }))]);
}

function renderGroups() {
  table($("grpTable"), T.groups, [
    { key: "group_name", label: "Group" }, { key: "plots", label: "Plots", num: 1, fmt: (v) => fmt(v) },
    { key: "stress_rate", label: "Stress rate", num: 1, fmt: (v) => pct(v) },
    { key: "yield_loss", label: "Mean yield loss %", num: 1, fmt: (v) => v.toFixed(2) },
    { key: "mean_risk", label: "Mean model risk", num: 1, fmt: (v) => v.toFixed(3) },
    { key: "moisture", label: "Moisture %", num: 1, fmt: (v) => v.toFixed(1) },
    { key: "temperature", label: "Temp °C", num: 1, fmt: (v) => v.toFixed(1) },
    { key: "rainfall", label: "Rain mm", num: 1, fmt: (v) => v.toFixed(1) },
    { key: "canopy", label: "Canopy", num: 1, fmt: (v) => v.toFixed(3) },
    { key: "crop_mix", label: "Crop mix" },
  ]);
  const g = T.groups;
  later("groups", () => new Chart($("grpChart"), { type: "bar", data: { labels: g.map((r) => r.group_name), datasets: [{ data: g.map((r) => 100 * r.stress_rate), backgroundColor: g.map((r) => (r.group_name === "No stable group" ? "#b9b6aa" : "#2f6b4f")) }] },
    options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: "% observations followed by a stress event" } } } } }));
  table($("cropTable"), T.crop_view, [
    { key: "crop", label: "Crop" }, { key: "obs", label: "Obs", num: 1, fmt: (v) => fmt(v) },
    { key: "stress_rate", label: "Stress rate", num: 1, fmt: (v) => pct(v) },
    { key: "loss_when_stressed", label: "Loss when stressed %", num: 1, fmt: (v) => v.toFixed(2) },
    { key: "share_selected", label: "Share selected", num: 1, fmt: (v) => pct(v) },
  ]);
}

function renderData() {
  table($("reconTable"), T.reconciliation, [{ key: "step", label: "Step" }, { key: "count", label: "Count", num: 1, fmt: (v) => fmt(v) }]);
  table($("dqTable"), T.data_quality.filter((r) => r.count > 0), [{ key: "issue", label: "Issue" }, { key: "count", label: "Count", num: 1, fmt: (v) => fmt(v) }]);
  $("decision").innerHTML = S.narrative?.decision || S.decision;
  $("limitsText").innerHTML = S.narrative?.limits || "";
}

// ---------- queue ----------
async function loadQueue() {
  const date = $("fDate").value, crop = $("fCrop").value, state = $("fState").value, plot = $("fPlot").value.trim().toUpperCase();
  if (USE_SB && $("source").textContent.includes("Supabase")) {
    const q = [`select=*`, `date=eq.${date}`, `order=queue_rank.asc`];
    if (crop) q.push(`crop=eq.${crop}`);
    if (state) q.push(`decision_state=eq.${encodeURIComponent(state)}`);
    if (plot) q.push(`plot_id=ilike.*${encodeURIComponent(plot)}*`);
    const r = await sb("uc04_review_queue?" + q.join("&"), { Range: `${page * PAGE}-${page * PAGE + PAGE - 1}`, Prefer: "count=exact" });
    total = +(r.headers.get("content-range") || "0/0").split("/")[1];
    rows = await r.json();
  } else {
    if (!localQueue) {
      const j = await fetch("data/queue_snapshot.json").then((r) => r.json());
      localQueue = j.rows.map((a) => Object.fromEntries(j.columns.map((c, i) => [c, a[i]])));
    }
    const f = localQueue.filter((r) => r.date === date && (!crop || r.crop === crop) && (!state || r.decision_state === state) && (!plot || r.plot_id.includes(plot)));
    total = f.length; rows = f.slice(page * PAGE, page * PAGE + PAGE);
  }
  const tb = $("qTable").querySelector("tbody");
  tb.innerHTML = rows.map((r, i) => `<tr data-i="${i}">
    <td class="num">${r.queue_rank}</td><td class="mono">${r.plot_id}</td><td>${r.farm_id}</td><td>${r.crop}</td>
    <td><div class="riskbar"><span class="t">${r.risk.toFixed(2)}</span><span class="b" style="width:${Math.round(120 * r.risk)}px"></span></div></td>
    <td class="num">${r.exp_yield_loss.toFixed(1)} % <span class="reasons">(${r.yield_lo.toFixed(1)}–${r.yield_hi.toFixed(1)})</span></td>
    <td><span class="pill ${stateClass(r.decision_state)}">${r.decision_state}</span></td>
    <td class="reasons">${r.uncertainty_reasons || "—"}</td></tr>`).join("");
  tb.querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", () => openDrawer(rows[+tr.dataset.i])));
  $("qCount").textContent = `${fmt(total)} observations${USE_SB ? "" : " (snapshot: top of each day)"}`;
  $("pageInfo").textContent = `page ${page + 1} / ${Math.max(1, Math.ceil(total / PAGE))}`;
}

function openDrawer(r) {
  const drivers = (r.drivers || "").split("; ").filter(Boolean).map((d) => `<li class="mono">${d}</li>`).join("");
  $("drawerBody").innerHTML = `
    <h2 class="mono">${r.plot_id}</h2><div class="hint">${r.record_id} · ${r.date} · ${r.crop} · farm ${r.farm_id}</div>
    <span class="pill ${stateClass(r.decision_state)}">${r.decision_state}</span>
    <dl>
      <dt>7-day stress risk</dt><dd><b>${(100 * r.risk).toFixed(1)} %</b> (rank ${r.queue_rank} today)</dd>
      <dt>Expected yield loss</dt><dd>${r.exp_yield_loss.toFixed(1)} % · 80 % range ${r.yield_lo.toFixed(1)}–${r.yield_hi.toFixed(1)} %</dd>
      <dt>Plot group</dt><dd>${r.group_name || "–"}</dd>
      <dt>Soil moisture</dt><dd>${fmt(r.soil_moisture_pct, 1)} %</dd>
      <dt>Air temperature</dt><dd>${fmt(r.air_temperature_c, 1)} °C</dd>
      <dt>Rainfall</dt><dd>${fmt(r.rainfall_mm, 1)} mm</dd>
      <dt>Canopy index</dt><dd>${fmt(r.canopy_index, 3)}</dd>
      <dt>Growth day</dt><dd>${fmt(r.growth_day)}</dd>
    </dl>
    <div class="box"><b>What pushed the score up</b><ul>${drivers || "<li>–</li>"}</ul></div>
    <div class="box"><b>Evidence provenance</b><br>
      Event time: ${r.time_source} · Farm: ${r.farm_source} · Missing core measurements: ${r.n_missing_core} · Canopy patch: ${r.patch_present ? "present" : "absent"} · Field note: ${r.note_cat}${r.note_cat === "untrusted_instruction" ? " <b>(quarantined: note contained instructions, ignored)</b>" : ""}</div>
    ${r.uncertainty_reasons ? `<div class="box" style="background:var(--amber-2)"><b>Uncertain because</b><br>${r.uncertainty_reasons}</div>` : ""}
    <p class="hint">A high score means “similar observations were often followed by stress within 7 days”. It is not a diagnosis and does not say which treatment, if any, would help.</p>`;
  $("drawer").classList.add("open");
}

function wire() {
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".tab,.panel").forEach((x) => x.classList.remove("active"));
    b.classList.add("active"); $(b.dataset.tab).classList.add("active"); flush(b.dataset.tab);
  }));
  ["fDate", "fCrop", "fState"].forEach((id) => $(id).addEventListener("change", () => { page = 0; loadQueue(); }));
  $("fPlot").addEventListener("input", () => { page = 0; clearTimeout(window._t); window._t = setTimeout(loadQueue, 300); });
  $("prev").onclick = () => { if (page > 0) { page--; loadQueue(); } };
  $("next").onclick = () => { if ((page + 1) * PAGE < total) { page++; loadQueue(); } };
  $("closeDrawer").onclick = () => $("drawer").classList.remove("open");
}

(async function init() {
  Chart.defaults.font.family = "IBM Plex Sans"; Chart.defaults.color = "#5f6b66";
  [S, T] = await loadMeta();
  $("fDate").innerHTML = T.daily.map((r) => `<option>${r.date}</option>`).reverse().join("");
  $("fDate").value = T.daily.reduce((a, r) => (r.eligible > a.eligible ? r : a)).date; // busiest day by default
  wire(); renderExec(); renderModels(); renderEvidence(); renderGroups(); renderData();
  const queued = loadQueue();
  const [h, opt] = location.hash.slice(1).split("&");
  if (h) document.querySelector(`.tab[data-tab="${h}"]`)?.click(); else flush("exec");
  if (opt === "detail") queued.then(() => rows[0] && openDrawer(rows[0])); // deep link: #queue&detail opens the top record
})();
