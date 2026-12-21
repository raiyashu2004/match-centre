"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const unpack = ({ columns, data }) =>
  data.map((row) => Object.fromEntries(columns.map((k, i) => [k, row[i]])));
const E = unpack(raw.events),
  P = unpack(raw.players),
  SN = unpack(raw.snap),
  SYNC = unpack(raw.sync),
  S = E.filter((e) => e.action === "Shot"),
  G = S.filter((e) => e.goal),
  samples = unpack(raw.samples),
  obs = unpack(raw.detections);
const teams = ["RMA", "BAR"],
  club = { RMA: "Real Madrid", BAR: "Barcelona" },
  colour = { RMA: "#1a61db", BAR: "#cf305e" },
  player = (n) => P.find((p) => p.name === n),
  ev = (id) => E[id - 1];
const paths = {
  "Coach desk":
    '<rect x="3" y="5" width="18" height="17" rx="2"/><path d="M8 3h8v4H8zM7 16l3-4 5 3 2-4"/>',
  Overview:
    '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  "Shot map":
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  Players:
    '<circle cx="9" cy="7" r="3.5"/><path d="M2 20v-2a5 5 0 015-5h4a5 5 0 015 5v2M16 4a3.5 3.5 0 010 7M18 14q4 .5 4 6"/>',
  Tactics:
    '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 4v16M2 9h3v6H2M22 9h-3v6h3"/><circle cx="12" cy="12" r="3.2"/>',
  "Video review":
    '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 9l5 3-5 3z"/>',
  play: '<path d="M6 4l13 8-13 8z"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  csv: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  sort: '<path d="M7 9l5-5 5 5M7 15l5 5 5-5"/>',
  reset: '<path d="M4 4v6h6M4 10a8 8 0 118 10"/>',
};
const icon = (n) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24">' + paths[n] + "</svg>";
const ball =
  '<svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" style="stroke:none;fill:#122641"><circle cx="10" cy="10" r="9" fill="white" stroke="#122641" stroke-width="1.4"/><path d="m10 6 4 3-1.5 4.5h-5L6 9zM7 2l3 2 3-2M2 7l2 1-2 4M18 7l-2 1 2 4M4 16l3-1 1 3M16 16l-3-1-1 3"/><path d="M10 3v4m-7 1 4 1m6 0 4-1M6 16l2-3m6 3-2-3" stroke="#122641" stroke-width=".9"/></svg>';
const crest = (t) =>
  '<img class="tinycrest" src="' + $("#" + t).src + '" alt="' + club[t] + '">';
const sw = (t) => '<i class="swatch" style="background:' + colour[t] + '"></i>';
const sections = [
  "Overview",
  "Shot map",
  "Players",
  "Tactics",
  "Video review",
  "Coach desk",
];
const phaseNames = [
  "Level at 0–0",
  "Madrid lead 1–0",
  "Level at 1–1",
  "1–2 before red card",
  "1–2 after red card",
  "Level at 2–2",
];
const windows = [
  "Full match",
  "First half",
  "Second half",
  "After red card",
  "At 2–2",
];
function stamp(e) {
  if (e.period === 1 && e.time >= 2700) return e.clock + " (1H)";
  return e.clock;
}
let tab = 5,
  period = 0,
  chart = "xg",
  group = "both",
  outcome = "all",
  rank = "xg",
  roster = "both",
  query = "",
  sortKey = "xg",
  desc = true,
  shotSort = "idx",
  shotDesc = false,
  seq = 4,
  step = 0,
  timer = null,
  sample = 62,
  cutoff = 0.25,
  videoTab = 0,
  metricMap = "Pass",
  observer;
const ranges = [
  [0, 5718],
  [0, 2847],
  [2847, 5718],
  [ev(3183).time, 5718],
  [ev(3439).time, 5718],
];
function inside(e) {
  return [true, e.period === 1, e.period === 2, e.idx > 3183, e.idx > 3439][
    period
  ];
}
function data() {
  return E.filter(inside);
}
const ofTeam = (ar, t) => ar.filter((x) => x.team === t);
const sum = (ar, k) => ar.reduce((a, v) => a + (v[k] || 0), 0);
function totals(arr) {
  const count = (k) => arr.filter((e) => e.action === k).length,
    shots = count("Shot"),
    passes = count("Pass"),
    complete = sum(arr, "completed"),
    xg = sum(arr, "xg");
  return {
    shots,
    goals: sum(arr, "goal"),
    xg,
    each: shots ? xg / shots : null,
    target: arr.filter(
      (e) => e.action === "Shot" && ["Saved", "Goal"].includes(e.outcome),
    ).length,
    passes,
    complete,
    pct: passes ? (100 * complete) / passes : null,
    entries: sum(arr, "entry"),
    pressures: count("Pressure"),
    carries: count("Carry"),
    sa: sum(arr, "key_pass"),
    recoveries: count("Ball Recovery"),
  };
}
function playerRows() {
  const arr = data();
  return P.map((p) => ({
    name: p.name,
    team: p.team,
    no: p.no,
    role: p.role,
    ...totals(arr.filter((e) => e.name === p.name)),
  })).filter((p) => E.some((e) => inside(e) && e.name === p.name));
}
function segment(act, values, selected, cls = "") {
  return (
    '<div class="seg ' +
    cls +
    '">' +
    values
      .map(
        (v, i) =>
          '<button data-act="' +
          act +
          '" data-v="' +
          i +
          '" class="' +
          (i === selected ? "on" : "") +
          '" aria-pressed="' +
          (i === selected) +
          '">' +
          v +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function select(id, opts, v, aria) {
  return (
    '<label class="chooser"><select aria-label="' +
    aria +
    '" id="' +
    id +
    '">' +
    Object.entries(opts)
      .map(
        ([k, t]) =>
          '<option value="' +
          k +
          '" ' +
          (String(v) === String(k) ? "selected" : "") +
          ">" +
          t +
          "</option>",
      )
      .join("") +
    "</select>" +
    icon("down") +
    "</label>"
  );
}
const teamOpts = { both: "Both teams", ...club };
const csvBtn = (what) =>
  '<button class="btn csv" data-act="csv" data-v="' +
  what +
  '">' +
  icon("csv") +
  "Export CSV</button>";
function head(title, extra = "", useTime = true) {
  return (
    '<div class="sectionTitle"><h2>' +
    title +
    '</h2><div class="opts">' +
    extra +
    (useTime ? segment("period", windows, period, "period") : "") +
    "</div></div>"
  );
}
function fmt(v, k) {
  return v === null
    ? "—"
    : k === "pct"
      ? v.toFixed(1) + "%"
      : k === "xg"
        ? v.toFixed(2)
        : k === "each"
          ? v.toFixed(3)
          : v;
}
function summary(rows) {
  return (
    '<div class="summary">' +
    rows
      .map(
        ([a, b]) =>
          "<div><small>" +
          a +
          '</small><div class="metric">' +
          b +
          "</div></div>",
      )
      .join("") +
    "</div>"
  );
}
function btn(act, value, txt, cls = "textbtn") {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    act +
    '" data-v="' +
    value +
    '">' +
    txt +
    "</button>"
  );
}
function vid(e, label = "Watch on YouTube", cls = "link dark") {
  const seconds = Math.max(0, e.time + (e.period === 1 ? 363 : 649) - 20);
  return yt(seconds, label, cls);
}
function yt(sec, label, cls = "link") {
  return (
    '<a class="' +
    cls +
    '" href="https://www.youtube.com/watch?v=xMSzST7WTgI&t=' +
    sec +
    's" rel="noopener noreferrer" target="_blank">' +
    icon("play") +
    label +
    "</a>"
  );
}
function legend() {
  return (
    '<div class="legend">' +
    teams.map((t) => "<span>" + sw(t) + club[t] + "</span>").join("") +
    "</div>"
  );
}
