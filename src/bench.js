// Coach desk. Keep this view separate from the full-match score and shot logs.
const model = raw.model;
const board = {
  time: 5248,
  side: "RMA",
  window: 600,
  timer: null,
  idea: 0,
  mode: 0,
  pass: null,
  marker: null,
  reveal: false,
};
const initialHero = $(".hero").innerHTML;
const startTitle = document.title;
const pct = (v) => (100 * v).toFixed(1) + "%";
const escapeText = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const replayState = () =>
  stateAt(E, board.time, board.side, model, board.window);
function viewHeader() {
  const coaching = tab === 5;
  document.body.classList.toggle("isbench", coaching);
  document.body.classList.toggle("manual", coaching && board.mode === 1);
  if (!coaching) {
    if ($(".hero .benchscore")) $(".hero").innerHTML = initialHero;
    document.title = startTitle;
  } else {
    document.title = "Coach desk • Match Centre";
    if (!$(".hero .benchscore")) {
      const imgs = teams.map((t) => $("#" + t).outerHTML);
      $(".hero").innerHTML =
        `<div class="wrap benchscore"><div class="teamleft"><b id="homeLabel"></b>${imgs[0]}</div><div class="now"><span id="nowLabel"></span><strong id="boardScore"></strong></div><div class="teamright">${imgs[1]}<b id="awayLabel"></b></div></div>`;
    }
  }
}
function updateScore(s, manual = false) {
  $("#homeLabel").textContent = manual ? "Our team" : club.RMA;
  $("#awayLabel").textContent = manual ? "Opposition" : club.BAR;
  $("#boardScore").textContent = s.home.score + " – " + s.away.score;
  $("#nowLabel").textContent = manual
    ? "MANUAL LOG"
    : board.time >= 5719
      ? "FULL TIME"
      : board.time === 2847
        ? "HALF-TIME"
        : "REPLAY  /  " + displayTime(board.time);
}
function desk() {
  return `<div class="sectionTitle coachtitle"><h2>Coach desk</h2>${segment("mode", ["Match replay", "Live tagging"], board.mode)}</div>${board.mode ? manualShell() : replayShell()}`;
}
function replayShell() {
  return `<section class="panel timeline"><div class="clockline">${btn("runClock", 0, icon("play") + "Play", "btn dark")}<input type="range" id="clock" min="0" max="5719" step="1" aria-label="Match clock" value="${board.time}"><strong id="clockLabel"></strong>${select("speed", { 1: "1×", 5: "5×", 15: "15×", 30: "30×" }, board.speed || 15, "Replay speed")}</div>
 <div class="toolrow"><div class="jumps">${[
   [0, "KO"],
   [1800, "30′"],
   [2847, "HT"],
   [3747, "60′"],
   [4767, "77′"],
   [5248, "85′"],
   [5547, "90′"],
 ]
   .map(([v, n]) => btn("jump", v, n, ""))
   .join("")}</div>
 <div class="opts">${select("side", club, board.side, "Coaching perspective")}${select("window", { 300: "Last 5 min", 600: "Last 10 min", 900: "Last 15 min" }, board.window, "Lookback")}</div></div></section>
 <div id="readout"></div><div class="grid deskgrid"><section class="panel pad" id="lab"></section><section class="panel pad brief" id="advice"></section></div>
 <section class="panel pad"><div class="toolrow"><h3>Decision notebook</h3>${btn("decisions", 0, "Previous calls", "textbtn")}</div><p class="hint">Choose an instruction, then record your call before reviewing the next five minutes. Keep notes on this device or export a CSV.</p><div class="noterow"><input id="note" maxlength="260" aria-label="Tactical note" placeholder="Add a coaching instruction or a reason (optional)">${btn("saveCall", 0, "Log decision", "btn dark")}</div><div id="ack" aria-live="polite"></div></section>
 <p class="hint">Historical replay. The scoreboard and brief use actions completed by the displayed second. The model scores completed passes. Staff instructions use coaching rules. ${btn("model", 0, "Model & evidence")}</p>`;
}
function statRibbon(s, manual = false) {
  const pair = (key, prec = 0) =>
    [s.us, s.them].map((a) => a[key].toFixed(prec)).join(" / ");
  const stats = [
    ["Players", [11 - s.us.reds, 11 - s.them.reds].join(" / ")],
    ["Box entries", pair("entries")],
    ["Shots", pair("shots")],
    manual ? ["Press escapes", pair("breaks")] : ["Shot xG", pair("xg", 2)],
    ["Flagged passes", pair("high")],
  ];
  return `<div class="ribbon"><div class="stripTitle"><b>${manual ? "Our team" : club[s.us.id]} first</b><small>Last ${s.windowSeconds / 60} min · players now</small></div>${stats.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>`;
}
function coaching(s, manual = false) {
  const tips = brief(s, manual ? liveSeconds() >= 4500 : board.time >= 4647);
  if (board.idea >= tips.length) board.idea = 0;
  const a = tips[board.idea];
  return `<div class="panelhead"><div class="eyebrow">Touchline brief</div><span class="note">${manual ? "Our team" : club[s.us.id]}</span></div><h2>${a.title}</h2>
 <p>${a.reason}</p><div class="instruction">${a.call}</div>
 <div class="risk"><b>Trade-off</b><p>${a.cost}</p></div><div class="risk"><b>Check next</b><p>${a.check}</p></div>
 <div class="othercalls"><small>Other options</small>${tips.map((x, i) => (i === board.idea ? "" : btn("idea", i, x.title, "altcall"))).join("")}</div>`;
}
function selectedPass(s) {
  let list = s.us.ranked;
  return list.find((p) => p.idx === board.pass) || list[0];
}
function targetPitch(p, mark) {
  // The same SVG coordinates are used for mouse, touch and arrow keys.
  const c = mark || p;
  const arrow = (dest, color, trial) =>
    `<path d="M${p.x} ${p.y}L${dest.u} ${dest.v}" fill="none" stroke="${color}" stroke-width=".85" ${trial ? 'stroke-dasharray="2.4 1.6"' : ""}/><circle cx="${dest.u}" cy="${dest.v}" r="2.2" fill="${color}" stroke="#092a2c" stroke-width=".5"/>`;
  const stripes = Array.from(
    { length: 6 },
    (_, i) =>
      `<rect x="${i * 20}" y="0" width="10" height="80" fill="white" opacity=".035"/>`,
  ).join("");
  const content =
    stripes +
    arrow(p, "#a0f5c1", false) +
    (mark ? arrow(c, "#ffcb69", true) : "") +
    `<circle cx="${p.x}" cy="${p.y}" r="1.9" stroke="#102a2c" fill="white" stroke-width=".5"/><circle cx="${c.u}" cy="${c.v}" r="3.5" stroke="${mark ? "#ffcb69" : "#a0f5c1"}" fill="none" stroke-width=".35"/>`;
  return pitchArt(content, { dark: true });
}
function labPanel(s) {
  const p = selectedPass(s);
  const header = `<div class="panelhead"><h3>Pass lab</h3>${btn("model", 0, "Model details", "textbtn")}</div>`;
  if (!p)
    return (
      header +
      '<p class="nodata">Play forward until your team completes a pass in this window.</p>'
    );
  const options = Object.fromEntries(
    s.us.ranked
      .slice(0, 6)
      .map((q) => [
        "p" + q.idx,
        q.clock +
          " · " +
          q.name +
          " to " +
          (q.receiver || "teammate") +
          " · " +
          pct(q.risk),
      ]),
  );
  return (
    header +
    `<div class="passpick">${select("choosePass", options, "p" + p.idx, "Passes ranked by model probability")}</div><div class="labgrid">
 <div><div id="target" tabindex="0" role="group" aria-label="Alternative pass destination. Select a spot or use arrow keys."></div>
 <div class="labkey"><span>Start</span><span>Recorded</span><span>Alternative</span></div></div><div class="gauge"><small>Shot within 10s</small><div id="prob"></div>
 ${btn("resetMark", 0, "Reset target", "textbtn")}</div></div>
 <p class="hint">Select a new target on the pitch to compare destinations. Expected threat multiplies completion probability by conditional shot likelihood. Models still omit defenders and offside.</p>
 <div class="under flags"><span>${s.us.high} of ${s.us.ranked.length} completed passes reached the 20% alert threshold.</span>${btn("passList", 0, "Review both teams")}</div>`
  );
}
function refreshMarker() {
  const p = selectedPass(replayState());
  if (!p || !$("#target")) return;
  $("#target").innerHTML = targetPitch(p, board.marker);
  const comp = completionLikelihood(model, p),
    exp = comp * p.risk;
  let altHtml = '<div class="prompt">Tap pitch to test a pass</div>';
  if (board.marker) {
    const trial = { ...p, ...board.marker };
    const altShot = shotLikelihood(model, trial),
      altComp = completionLikelihood(model, trial),
      altExp = altComp * altShot,
      expDiff = altExp - exp;
    altHtml = `<b>${pct(altShot)}</b><small>Alt. shot | comp</small><div class="submetric"><span>Comp. ${pct(altComp)}</span><span>Exp. ${pct(altExp)}</span></div><div class="diff">${expDiff > 0 ? "+" : ""}${(expDiff * 100).toFixed(1)} pp exp.</div>`;
  }
  $("#prob").innerHTML =
    `<b>${pct(p.risk)}</b><small>Recorded shot | comp</small><div class="submetric"><span>Comp. ${pct(comp)}</span><span>Exp. ${pct(exp)}</span></div>${altHtml}`;
}
function linkPitch(node, fn) {
  function aim(e) {
    const svg = node.querySelector("svg");
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    fn({
      u: Math.round(Math.max(0, Math.min(120, pt.x)) * 10) / 10,
      v: Math.round(Math.max(0, Math.min(80, pt.y)) * 10) / 10,
    });
  }
  node.onpointerdown = (e) => {
    if (e.button !== 0) return;
    node.setPointerCapture(e.pointerId);
    aim(e);
  };
  node.onpointermove = (e) => {
    if (node.hasPointerCapture(e.pointerId)) aim(e);
  };
}
function updateReplay(clear = false) {
  if (clear) {
    board.pass = null;
    board.marker = null;
    board.idea = 0;
  }
  const s = replayState();
  updateScore(s);
  $("#clockLabel").textContent = displayTime(board.time);
  $("#clock").value = board.time;
  $$(".jumps button").forEach((b) =>
    b.classList.toggle("current", +b.dataset.v === board.time),
  );
  $("#readout").innerHTML = statRibbon(s);
  $("#lab").innerHTML = labPanel(s);
  $("#advice").innerHTML = coaching(s);
  refreshMarker();
  const n = $("#target");
  if (n) {
    const move = (dest) => {
      pauseClock();
      board.marker = dest;
      refreshMarker();
    };
    linkPitch(n, move);
    n.onkeydown = (e) => {
      const dir = {
        ArrowUp: [0, -2],
        ArrowDown: [0, 2],
        ArrowLeft: [-2, 0],
        ArrowRight: [2, 0],
      }[e.key];
      if (!dir) return;
      e.preventDefault();
      const m = board.marker || selectedPass(s);
      move({
        u: Math.max(0, Math.min(120, m.u + dir[0])),
        v: Math.max(0, Math.min(80, m.v + dir[1])),
      });
    };
  }
}
function pauseClock() {
  clearInterval(board.timer);
  board.timer = null;
  if ($(".clockline button"))
    $(".clockline button").innerHTML = icon("play") + "Play";
}
function playback() {
  if (board.timer) return pauseClock();
  if (board.time === 5719) board.time = 0;
  $(".clockline button").innerHTML = icon("pause") + "Pause";
  board.timer = setInterval(() => {
    board.time = Math.min(5719, board.time + Number($("#speed").value));
    updateReplay(true);
    if (board.time >= 5719) pauseClock();
  }, 1000);
}
function showModel() {
  const m = model,
    t = m.test,
    c = m.completion,
    rules = raw.audit?.rules,
    row = ([k, v]) =>
      `<tr><td>${k}</td><td>${v.auc.toFixed(3)}</td><td>${v.ap.toFixed(3)}</td><td>${v.brier.toFixed(4)}</td></tr>`;
  modal(
    "Pass models & evidence",
    `<h4>Two-stage pass evaluation</h4><p>Given a pass’s start and end geometry (14 mirror-invariant features including distance, goal-mouth viewing angle, forward gain, and pass angle), one logistic model estimates <b>P(complete)</b> and a second estimates <b>P(shot within 10s | completed)</b>. Multiplying them gives expected shot threat when testing an unplayed destination.</p>
 <h4>Chronological split across 120 matches</h4><p>Trained on 80 early 2015/16 La Liga matches across all 20 clubs (${c.trainN.toLocaleString("en-US")} attempted, ${m.trainN.toLocaleString("en-US")} completed). Tested on the next 40 matches from late 2015/16 and pre-Clásico 2016/17 (${c.test.n.toLocaleString("en-US")} attempted, ${t.n.toLocaleString("en-US")} completed, ${t.positives} leading to a shot). This Clásico (267569) was excluded from both sets.</p>
 <h4>1. Shot within 10s (conditional on completion)</h4>
 <div class="scroll"><table><thead><tr><th>Model</th><th>ROC AUC</th><th>Avg. precision</th><th>Brier</th></tr></thead><tbody>${[
   ["Training rate", m.constant],
   ["Distance only", m.distance],
   ["Pass model (14-feat LR)", t],
   ["GBDT benchmark", m.hgbt],
   ["+Pressure/height/speed (GBDT)", m.contextHgbt],
 ]
   .map(row)
   .join("")}</tbody></table></div>
 <p>Match-clustered 95% CIs vs distance-only: ΔAP ${m.deltaCi.ap.map((x) => (x >= 0 ? "+" : "") + x.toFixed(3)).join(" to ")}, ΔAUC ${m.deltaCi.auc.map((x) => (x >= 0 ? "+" : "") + x.toFixed(3)).join(" to ")}. Adding <code>goal_angle</code> improves AP over distance alone, while geometry-only GBDT ties LR (${m.hgbt.auc.toFixed(3)} AUC). Adding kick-time context (<code>under_pressure</code>, pass height, cross, speed) reaches ${m.contextHgbt.ap.toFixed(3)} AP.</p>
 <h4>2. Pass completion probability</h4>
 <div class="scroll"><table><thead><tr><th>Model</th><th>ROC AUC</th><th>Avg. precision</th><th>Brier</th></tr></thead><tbody>${[
   ["Training rate", c.constant],
   ["Length only", c.lengthOnly],
   ["Completion model (14-feat LR)", c.test],
   ["GBDT benchmark", c.hgbt],
   ["+Pressure/height/speed (GBDT)", c.contextHgbt],
 ]
   .map(row)
   .join("")}</tbody></table></div>
 <p>Test completion (${pct(c.test.baseRate)}) exceeds training (${pct(c.trainBase)}) because the 2016/17 test subset follows high-possession Barcelona fixtures. Kick-time aerial/pressure context explains most of the gap up to ${c.contextHgbt.auc.toFixed(3)} AUC.</p>
 <h4>Shot alerts & calibration</h4>
 <p>At the 20% conditional threshold, ${m.alert.hits} of ${m.alert.count} flagged passes preceded a shot (${pct(m.alert.precision)} precision, ${pct(m.alert.recall)} recall).</p>
 ${m.calibration.map((b) => `<div class="calrow"><span>${Math.round(b.lo * 100)}–${Math.round(b.hi * 100)}%</span><div><i style="width:${100 * b.predicted}%"></i><i style="width:${100 * b.observed}%"></i></div><span>${pct(b.predicted)} / ${pct(b.observed)}</span><small>n = ${b.count.toLocaleString("en-US")}</small></div>`).join("")}
 <p>Blue is predicted, green is observed. Passes within a possession are correlated. Never sum probabilities across an attack, and remember the browser models do not see defenders, offside, or aerial height.</p>${
   rules
     ? `<h4>Coaching rule base rates (${rules.windows.toLocaleString("en-US")} windows)</h4><div class="scroll"><table><thead><tr><th>Condition</th><th>Share</th><th>Next 5m our shots</th><th>Next 5m opp. shots</th></tr></thead><tbody>${rules.rules
         .slice(0, 6)
         .map(
           (r) =>
             `<tr><td>${r.label}</td><td>${pct(r.share)}</td><td>${r.next5mUsShots.toFixed(2)}</td><td>${r.next5mThemShots.toFixed(2)}</td></tr>`,
         )
         .join(
           "",
         )}</tbody></table></div><p>Descriptive base rates across 10-minute windows in the 120-match cohort (not causal treatment effects).</p>`
     : ""
 }`,
  );
}
function passList() {
  const { us, them } = replayState();
  modal(
    "Pass alerts",
    [us, them]
      .map(
        (t) =>
          `<h4>${club[t.id]} · ${t.high} flagged</h4><div class="scroll"><table><thead><tr><th>Time</th><th>From</th><th>To</th><th>Shot within 10s</th></tr></thead><tbody>${t.ranked
            .slice(0, 8)
            .map(
              (p) =>
                `<tr><td>${p.clock}</td><td>${p.name}</td><td>${p.receiver || "—"}</td><td>${pct(p.risk)}</td></tr>`,
            )
            .join("")}</tbody></table></div>`,
      )
      .join("") +
      "<p>Up to eight passes per side, ranked by estimated shot likelihood. The threshold is 20%. Switch the coaching perspective to explore the other side’s destinations.</p>",
  );
}
const readStore = (k, init) => {
  try {
    return JSON.parse(localStorage.getItem("clasico-" + k)) ?? init;
  } catch {
    return init;
  }
};
function persist(k, value) {
  try {
    localStorage.setItem("clasico-" + k, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
let calls = readStore("calls", []);
function record() {
  pauseClock();
  const state = replayState(),
    pick = brief(state, board.time >= 4647)[board.idea];
  const pass = selectedPass(state);
  const trial = board.marker && pass ? { ...pass, ...board.marker } : null;
  const row = {
    time: board.time,
    clock: displayTime(board.time),
    side: board.side,
    window: board.window,
    score: state.us.score + "–" + state.them.score,
    instruction: pick.title,
    watch: pick.check,
    note: $("#note").value.trim(),
    pass: pass?.idx ?? null,
    recorded: pass?.risk ?? null,
    recordedComp: pass ? completionLikelihood(model, pass) : null,
    recordedExpected: pass ? expectedShotLikelihood(model, pass) : null,
    trialX: board.marker?.u ?? null,
    trialY: board.marker?.v ?? null,
    alternative: trial ? shotLikelihood(model, trial) : null,
    altComp: trial ? completionLikelihood(model, trial) : null,
    altExpected: trial ? expectedShotLikelihood(model, trial) : null,
  };
  calls.push(row);
  const stored = persist("calls", calls);
  $("#note").value = "";
  $("#ack").innerHTML =
    `<div class="toolrow under"><span>${stored ? "Saved locally" : "Kept for this session"} · ${row.clock} · ${pick.title}</span>${btn("decisions", 0, "Review call")}</div>`;
}
function exportRows(rows, filename) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const body = [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
  download(
    new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }),
    filename + ".csv",
  );
}
function logbook() {
  modal(
    "Decision notebook",
    calls.length
      ? `<p>Your decisions are separate from the recorded match. Revealing the next five minutes shows what happened historically. It cannot measure the effect of your call.</p>
 <div class="toolrow">${btn("exportCalls", 0, "Export calls", "btn")}${btn("clearCalls", 0, "Clear notebook")}</div>${calls
   .map(
     (c, i) =>
       `<div class="under"><div class="eyebrow">${escapeText(c.clock)} · ${club[c.side]} · ${escapeText(c.score)}</div><h4>${escapeText(c.instruction)}</h4><p>${escapeText(c.note || c.watch)}</p>${c.alternative != null ? "<p>Pass #" + Number(c.pass) + " · recorded " + pct(c.recorded) + (c.recordedExpected != null ? " (exp. " + pct(c.recordedExpected) + ")" : "") + " · alternative " + pct(c.alternative) + (c.altExpected != null ? " (exp. " + pct(c.altExpected) + ")" : "") + "</p>" : ""}<div id="reveal${i}">${btn("reveal", i, "Reveal next 5 min", "btn")}</div></div>`,
   )
   .reverse()
   .join("")}`
      : "<p>No calls recorded. Choose an instruction on the coach desk and log your decision.</p>",
  );
}
function reveal(i) {
  const c = calls[i],
    end = Math.min(c.time + 300, 5719);
  const events = E.filter((e) => e.available > c.time && e.available <= end);
  const outcome = (t) => {
    const r = totals(ofTeam(events, t));
    return `<p>${club[t]} · ${r.goals} ${r.goals === 1 ? "goal" : "goals"} · ${r.shots} ${r.shots === 1 ? "shot" : "shots"} · ${r.xg.toFixed(2)} xG · ${r.entries} box ${r.entries === 1 ? "entry" : "entries"}</p>`;
  };
  $("#reveal" + i).innerHTML =
    `<b>Recorded play through ${displayTime(end)}</b>${outcome(c.side)}${outcome(sideOf(c.side))}`;
}
