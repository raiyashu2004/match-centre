// Separate, locally stored match for manual bench tagging. Never mixes with the fixture.
const emptySession = () => ({ elapsed: 0, events: [] });
let live = readStore("live", emptySession()),
  tick = null,
  epoch = null,
  origin = null;
function liveSeconds() {
  return (
    live.elapsed +
    (epoch === null ? 0 : Math.floor((Date.now() - epoch) / 1000))
  );
}
function saveLive() {
  return persist("live", { elapsed: liveSeconds(), events: live.events });
}
function manualShell() {
  const buttons = [
    ["left", "Left entry"],
    ["middle", "Central entry"],
    ["right", "Right entry"],
    ["shot", "Shot"],
    ["goal", "Goal"],
    ["break", "Beat press"],
    ["red", "Red card"],
  ];
  const row = (t) =>
    `<div class="tagline"><h4>${t === "RMA" ? "Our team" : "Opposition"}</h4><div>${buttons.map(([k, l]) => btn("tag", t + "|" + k, l, "btn")).join("")}</div></div>`;
  return `<section class="panel pad"><div class="toolrow"><div class="flex"><strong class="liveTime" id="liveclock"></strong>${btn("start", 0, "Start clock", "btn dark")}${btn("settime", 0, "Set time", "btn")}</div><div class="opts">${btn("undo", 0, "Undo last", "btn")}${btn("liveCSV", 0, "Export events", "btn")}${btn("restart", 0, "New match")}</div></div>
 <p class="hint" id="storageStatus">Manual event feed · no automatic broadcast input. Pause at half-time. A goal counts as a shot. Tag a press escape for the team that beat the press.</p></section>
 <div id="readout"></div><div class="grid deskgrid"><div class="panel pad"><h3>Quick tags</h3>${row("RMA")}${row("BAR")}<p class="hint">Log box entries separately, from the attacking team’s perspective. The brief updates after each tag.</p>
 <div class="under toolrow"><h3>Completed pass</h3>${select("liveSide", { RMA: "Our team", BAR: "Opposition" }, "RMA", "Passing team")}</div><p class="hint">Mark the start, then the destination. Both teams attack right. Use this for selected passes. Log entries separately.</p>
 <div class="pitchwrap" id="livePitch"></div><div class="toolrow"><small id="liveHelp" aria-live="polite">Select the start point</small>${btn("undoPoint", 0, "Clear pitch")}</div>
 </div><div><section class="panel pad brief" id="advice"></section><section class="panel pad spaced" id="reviewLive"></section><section class="panel pad spaced"><div class="toolrow"><h3>Recent tags</h3>${btn("model", 0, "Model details")}</div><div id="feed"></div></section></div></div>`;
}
function clockStop() {
  live.elapsed = liveSeconds();
  epoch = null;
  clearInterval(tick);
  tick = null;
  if ($("#liveclock")) {
    saveLive();
    updateLive();
  }
}
function clockToggle() {
  if (epoch !== null) return clockStop();
  epoch = Date.now();
  tick = setInterval(() => {
    updateLive();
    if (liveSeconds() % 10 === 0) saveLive();
  }, 1000);
  updateLive();
}
function updateLive() {
  const now = liveSeconds(),
    s = stateAt(live.events, now, "RMA", model, 600);
  updateScore(s, true);
  $("#readout").innerHTML = statRibbon(s, true);
  const text = coaching(s, true);
  if (text !== liveBrief) {
    $("#advice").innerHTML = text;
    liveBrief = text;
  }
  const review = $("#reviewLive");
  // Preserve button focus across clock ticks. Only the counters need to change.
  if (!review.querySelector(".liveResult")) {
    review.innerHTML =
      '<div class="toolrow"><h3>Five-minute check</h3>' +
      btn("intervene", 0, "Log instruction", "btn dark") +
      '</div><div class="liveResult"></div>';
  }
  const status = followUp(now);
  if (review.dataset.render !== status) {
    review.querySelector(".liveResult").innerHTML = status;
    review.dataset.render = status;
  }
  $("#liveclock").textContent = mmss(now);
  $('[data-act="start"]').textContent =
    epoch === null ? "Start clock" : "Pause";
  $('[data-act="undo"]').disabled = $('[data-act="liveCSV"]').disabled =
    !live.events.length;
  $("#feed").innerHTML = live.events.length
    ? live.events
        .slice(-8)
        .reverse()
        .map(
          (e) =>
            `<div class="feedrow"><small>${mmss(e.available)}</small><b>${e.team === "RMA" ? "Us" : "Opp."}</b><span>${escapeText(e.label)}</span></div>`,
        )
        .join("")
    : '<p class="hint">Your first tag will appear here.</p>';
}
function liveTag(team, kind, coords = {}) {
  const label = {
    left: "Left entry",
    middle: "Central entry",
    right: "Right entry",
    shot: "Shot",
    goal: "Goal",
    break: "Beat press",
    red: "Dismissal",
    pass: "Pass",
  };
  if (
    kind === "red" &&
    live.events.filter((e) => e.card === "Red Card" && e.team === team)
      .length >= 4
  )
    return;
  const location = { left: 24, middle: 40, right: 56 }[kind],
    time = liveSeconds();
  const row = {
    team,
    available: time,
    clock: mmss(time),
    label: label[kind],
    action: location
      ? "Entry"
      : {
          shot: "Shot",
          goal: "Shot",
          break: "Bypass",
          red: "Dismissal",
          pass: "Pass",
        }[kind],
    goal: +(kind === "goal"),
    card: kind === "red" ? "Red Card" : "",
    completed: +(kind === "pass"),
    entry: +!!location,
    check: null,
    x: null,
    y: null,
    u: null,
    v: location || null,
    probability: null,
    completion: null,
    expected: null,
    ...coords,
  };
  if (kind === "pass") {
    row.probability = shotLikelihood(model, row);
    row.completion = completionLikelihood(model, row);
    row.expected = row.completion * row.probability;
    row.label = "Pass · " + pct(row.probability);
  }
  live.events.push(row);
  board.idea = 0;
  if (!saveLive())
    $("#storageStatus").textContent =
      "Storage unavailable. Export events before leaving this page.";
  updateLive();
  return row;
}
function paintLive(art = "") {
  $("#livePitch").innerHTML = pitchArt(art);
}
function clearPoint() {
  origin = null;
  paintLive();
  $("#liveHelp").textContent = "Select the start point";
}
function tagPitch() {
  const node = $("#livePitch");
  clearPoint();
  node.onclick = (e) => {
    const svg = node.querySelector("svg");
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    const x = +Math.max(0, Math.min(120, p.x)).toFixed(1),
      y = +Math.max(0, Math.min(80, p.y)).toFixed(1);
    if (!origin) {
      origin = { x, y };
      paintLive(`<circle cx="${x}" cy="${y}" r="1.9" fill="#1a61db"/>`);
      $("#liveHelp").textContent = "Select where the pass arrived";
      return;
    }
    const row = liveTag($("#liveSide").value, "pass", {
      ...origin,
      u: x,
      v: y,
    });
    paintLive(
      `<path d="M${origin.x} ${origin.y}L${x} ${y}" stroke="#1a61db" stroke-width=".7"/><circle cx="${x}" cy="${y}" r="1.9" fill="#1a61db"/>`,
    );
    $("#liveHelp").textContent =
      pct(row.probability) +
      " shot | comp (" +
      pct(row.completion) +
      " comp · " +
      pct(row.expected) +
      " exp.) · Tap to start another pass";
    origin = null;
  };
}
function liveControls(action, v) {
  switch (action) {
    case "intervene": {
      const time = liveSeconds(),
        s = stateAt(live.events, time, "RMA", model, 600);
      const plan =
        brief(s, time >= 4500)[board.idea] || brief(s, time >= 4500)[0];
      liveTag("RMA", "instruction", {
        action: "Instruction",
        label: plan.title,
        check: plan.check,
      });
      break;
    }
    case "tag":
      liveTag(...v.split("|"));
      break;
    case "undoPoint":
      clearPoint();
      break;
    case "start":
      clockToggle();
      break;
    case "liveCSV":
      exportRows(
        live.events.map((e) => ({
          check: null,
          ...e,
          team: e.team === "RMA" ? "Our team" : "Opposition",
        })),
        "Match_tags",
      );
      break;
    case "undo":
      board.idea = 0;
      live.events.pop();
      clearPoint();
      saveLive();
      updateLive();
      break;
    case "settime":
      clockStop();
      modal(
        "Adjust match clock",
        `<p>Enter the elapsed match time, excluding the interval. Move forward or undo later tags first.</p><label>Minutes <input type="number" id="mins" min="0" max="180" value="${Math.floor(live.elapsed / 60)}"></label> <label>Seconds <input type="number" id="secs" min="0" max="59" value="${live.elapsed % 60}"></label> ${btn("applytime", 0, "Set clock", "btn dark")}<p id="err"></p>`,
      );
      break;
    case "applytime": {
      const m = $("#mins").valueAsNumber,
        s = $("#secs").valueAsNumber;
      if (
        !Number.isInteger(m) ||
        !Number.isInteger(s) ||
        m < 0 ||
        m > 180 ||
        s < 0 ||
        s >= 60 ||
        m * 60 + s < (live.events.at(-1)?.available || 0)
      ) {
        $("#err").textContent =
          "Choose a valid time after the last recorded event.";
        break;
      }
      live.elapsed = m * 60 + s;
      saveLive();
      updateLive();
      $("#modal").close();
      break;
    }
    case "restart":
      clockStop();
      modal(
        "Start a new match?",
        '<p>This clears the current clock and tags. Export your log first if you want to keep it.</p><div class="opts">' +
          btn("erase", 0, "Clear and start", "btn dark") +
          btn("close", 0, "Cancel", "btn") +
          "</div>",
      );
      break;
    case "erase":
      live = emptySession();
      board.idea = 0;
      saveLive();
      clearPoint();
      updateLive();
      $("#modal").close();
      break;
  }
}
function attachDesk() {
  if (board.mode) {
    liveBrief = null;
    updateLive();
    tagPitch();
    return;
  }
  updateReplay();
  $("#clock").oninput = (e) => {
    pauseClock();
    board.time = +e.target.value;
    updateReplay(true);
  };
}
function deskAction(action, v) {
  switch (action) {
    case "mode":
      pauseClock();
      clockStop();
      board.mode = +v;
      board.idea = 0;
      draw();
      break;
    case "jump":
      pauseClock();
      board.time = +v;
      updateReplay(true);
      break;
    case "runClock":
      playback();
      break;
    case "resetMark":
      board.marker = null;
      refreshMarker();
      break;
    case "idea":
      pauseClock();
      board.idea = +v;
      if (board.mode) {
        liveBrief = null;
        updateLive();
      } else $("#advice").innerHTML = coaching(replayState());
      break;
    case "model":
      pauseClock();
      showModel();
      break;
    case "passList":
      pauseClock();
      passList();
      break;
    case "saveCall":
      record();
      break;
    case "decisions":
      pauseClock();
      logbook();
      break;
    case "reveal":
      reveal(+v);
      break;
    case "exportCalls":
      exportRows(calls, "Coaching_decisions");
      break;
    case "clearCalls":
      modal(
        "Clear all saved calls?",
        "<p>This removes your notes and decisions from this device.</p>" +
          btn("eraseCalls", 0, "Clear notebook", "btn dark") +
          " " +
          btn("close", 0, "Cancel", "btn"),
      );
      break;
    case "eraseCalls":
      calls = [];
      persist("calls", calls);
      $("#ack").innerHTML = "";
      logbook();
      break;
    default:
      liveControls(action, v);
  }
}
window.addEventListener("pagehide", () => {
  if (epoch !== null) saveLive();
});

// Live call sheet. Each instruction also appears in the exported timeline.
let liveBrief = null;
function followUp(now) {
  const data = intervention(live.events, now);
  if (!data)
    return '<p class="hint">Log the selected instruction to compare shots and box entries before and after the call. Keep tagging both teams.</p>';
  const { call, before, after, elapsed, prior } = data;
  return `<p class="followName"><b>${mmss(call.available)} · ${escapeText(call.label)}</b></p>
 <p class="hint">${escapeText(call.check)} ${elapsed === 300 ? "Review ready." : mmss(300 - elapsed) + " left to observe."}</p>
 <div class="progress"><i style="width:${elapsed / 3}%"></i></div>
 <table class="checktable"><thead><tr><th>Logged events</th><th>Before<br>${mmss(prior)}</th><th>After<br>${mmss(elapsed)}</th></tr></thead>
 <tbody>${["Entries against", "Shots against", "Our entries", "Our shots"].map((metric, i) => `<tr><td>${metric}</td><td>${before[i]}</td><td>${after[i]}</td></tr>`).join("")}</tbody></table>
 <p class="hint">Counts cover tagged events only. Observe the full window before comparing. A change cannot establish cause.</p>`;
}
