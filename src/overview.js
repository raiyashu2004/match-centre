function compare(ar) {
  const metrics = {
    shots: "Shots",
    target: "Shots on target",
    each: "xG per shot",
    complete: "Completed passes",
    pct: "Pass completion",
    entries: "Box entries",
    pressures: "Pressure events",
  };
  let result = teams.map((t) => totals(ofTeam(ar, t)));
  return (
    '<section class="panel pad compare"><div class="panelhead"><h3>Team comparison</h3><div class="legend">' +
    teams.map((t) => '<span class="key">' + sw(t) + t + "</span>").join("") +
    '</div></div><div class="statrows">' +
    Object.entries(metrics)
      .map(([k, label]) => {
        let [a, b] = result.map((o) => o[k]),
          share = a + b ? (100 * a) / (a + b) : 50;
        return (
          '<div class="stat"><div class="statline"><b>' +
          fmt(a, k) +
          "</b>" +
          label +
          "<b>" +
          fmt(b, k) +
          '</b></div><div class="bars ' +
          (a + b ? "" : "empty") +
          '"><i style="width:' +
          share +
          '%"></i><i style="width:' +
          (100 - share) +
          '%"></i></div></div>'
        );
      })
      .join("") +
    "</div></section>"
  );
}
const metricTitles = {
  xg: "Expected goals",
  shots: "Shots",
  entries: "Box entries",
};
function trend(ar) {
  return (
    '<section class="panel pad"><div class="panelhead"><h3>' +
    metricTitles[chart] +
    "</h3>" +
    segment(
      "chart",
      ["xG", "Shots", "Box entries"],
      Object.keys(metricTitles).indexOf(chart),
      "small",
    ) +
    '</div><div class="charttop">' +
    teams
      .map(
        (t) =>
          '<span class="key">' +
          sw(t) +
          club[t] +
          " <strong>" +
          fmt(totals(ofTeam(ar, t))[chart], chart) +
          "</strong></span>",
      )
      .join("") +
    '</div><div class="race" id="race"></div><div class="chartfoot"><div class="legend"><span>' +
    ball +
    " Goal</span>" +
    (!period || period === 2
      ? '<span><i class="cardicon"></i> Red card</span>'
      : "") +
    '</div><span class="note">Select a point to review the play</span></div></section>'
  );
}
function drawRace() {
  const node = $("#race");
  if (!node) return;
  const w = node.clientWidth,
    h = node.clientHeight;
  if (w < 40) return;
  const ar = data(),
    events = ar.filter((e) =>
      chart === "entries" ? e.entry : e.action === "Shot",
    ),
    [a, b] = ranges[period],
    l = 30,
    r = w - 20,
    top = 21,
    base = h - 35;
  const max = Math.max(...teams.map((t) => totals(ofTeam(ar, t))[chart])),
    unit =
      chart === "xg"
        ? max > 2
          ? 1
          : max > 1
            ? 0.5
            : max > 0.5
              ? 0.2
              : 0.1
        : max > 15
          ? 5
          : max > 7
            ? 3
            : max > 4
              ? 2
              : 1,
    limit = Math.ceil(max / unit) * unit || unit;
  const X = (v) => l + ((r - l) * (v - a)) / (b - a),
    Y = (v) => base - ((base - top) * v) / limit;
  const text = (x, y, txt, align = "middle", col = "#586b80") =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" fill="' +
    col +
    '" font-size="12" text-anchor="' +
    align +
    '">' +
    txt +
    "</text>";
  const ln = (x, y, u, v, c = "#e5eaf0", dash = "") =>
    '<line x1="' +
    x +
    '" x2="' +
    u +
    '" y1="' +
    y +
    '" y2="' +
    v +
    '" stroke="' +
    c +
    '" stroke-dasharray="' +
    dash +
    '"/>';
  let html = "",
    markers = "",
    pts = [];
  for (let v = 0; v <= limit + 1e-6; v += unit) {
    html +=
      text(l - 10, Y(v) + 4, String(+v.toFixed(1)), "end") +
      ln(l, Y(v), r, Y(v), "#dde4eb", v ? "4 4" : "");
  }
  const ticks = [
    [
      [0, "0′"],
      [900, "15′"],
      [1800, "30′"],
      [2847, "HT"],
      [3747, "60′"],
      [4647, "75′"],
      [5718, "FT"],
    ],
    [
      [0, "0′"],
      [600, "10′"],
      [1200, "20′"],
      [1800, "30′"],
      [2400, "40′"],
      [2847, "HT"],
    ],
    [
      [2847, "HT"],
      [3447, "55′"],
      [4047, "65′"],
      [4647, "75′"],
      [5247, "85′"],
      [5718, "FT"],
    ],
    [
      [a, "Red"],
      [4947, "80′"],
      [5247, "85′"],
      [5547, "90′"],
      [b, "FT"],
    ],
    [
      [a, "85′"],
      [5367, "87′"],
      [5487, "89′"],
      [5607, "91′"],
      [b, "FT"],
    ],
  ][period];
  for (let [ts, t] of ticks) html += text(X(ts), base + 23, t);
  if (!period) html += ln(X(2847), top, X(2847), base, "#9eb1c3", "5 4");
  if (period === 0 || period === 2) {
    const cx = X(ev(3183).time);
    html +=
      ln(cx, top, cx, base, "#e28387", "3 4") +
      '<rect x="' +
      (cx - 4.5) +
      '" y="3" width="9" height="13" rx="1.5" fill="#da2537" transform="rotate(9 ' +
      cx +
      ' 9)"/>' +
      text(cx + 10, 15, "77′", "start", "#ad1f39");
  }
  for (const t of teams) {
    const c = colour[t];
    let v = 0,
      path = "M" + l + " " + base;
    for (let e of ar.filter(
      (e) => e.team === t && (events.includes(e) || e.goal),
    )) {
      const inc = chart === "entries" ? e.entry : chart === "shots" ? 1 : e.xg;
      v += inc;
      let x = X(e.time),
        y = Y(v);
      path += " H" + x + " V" + y;
      pts.push({ x, y, e, v });
      if (e.goal)
        markers +=
          '<g transform="translate(' +
          (x - 9) +
          " " +
          (y - 9) +
          ')"><circle cx="9" cy="9" r="11" fill="' +
          c +
          '"/>' +
          ball.replace('width="17" height="17"', 'width="18" height="18"') +
          "</g>";
      else
        markers +=
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="2.6" fill="' +
          c +
          '" stroke="white" stroke-width=".8"/>';
    }
    path += " H" + r;
    html +=
      '<path fill="' +
      c +
      '" opacity=".048" d="' +
      path +
      " V" +
      base +
      " H" +
      l +
      ' Z"/><path fill="none" stroke="' +
      c +
      '" stroke-width="2.7" stroke-linejoin="round" d="' +
      path +
      '"/>';
  }
  const sorted = pts.sort((q, p) => q.e.idx - p.e.idx);
  node.innerHTML =
    '<svg width="100%" height="100%" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" aria-label="Cumulative ' +
    metricTitles[chart] +
    ' by team" role="group">' +
    html +
    markers +
    '<g id="cursor" pointer-events="none"></g>' +
    sorted
      .map(
        ({ e, x, y }, i) =>
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="8" fill="transparent" tabindex="0" role="button" data-pt="' +
          i +
          '" aria-label="' +
          e.clock +
          " " +
          e.name +
          " " +
          (e.outcome || "Entry") +
          '"/>',
      )
      .join("") +
    "</svg>";
  const near = (event) => {
    const rect = node.getBoundingClientRect(),
      x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    return sorted.reduce((best, p) =>
      Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y)
        ? p
        : best,
    );
  };
  function highlight({ x, y, e, v }) {
    const rect = node.getBoundingClientRect();
    $("#cursor").innerHTML =
      ln(x, top, x, base, "#778fa8", "3 4") +
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="12" fill="none" stroke="' +
      colour[e.team] +
      '" stroke-width="1.5"/>';
    tooltip(
      rect.left + x,
      rect.top + y,
      "<b>" +
        stamp(e) +
        " &nbsp; " +
        e.name +
        "</b><small>" +
        (e.action === "Shot"
          ? resultName(e) + " · " + e.xg.toFixed(3) + " xG"
          : e.action + " into the box") +
        "</small><small>" +
        club[e.team] +
        " · " +
        fmt(v, chart) +
        " " +
        (chart === "xg" ? "xG" : metricTitles[chart].toLowerCase()) +
        "</small>",
    );
  }
  function open(p) {
    hide();
    p.e.action === "Shot" ? showShot(p.e.idx) : showPlayer(p.e.name, "Entry");
  }
  function hide() {
    tipOff();
    if ($("#cursor")) $("#cursor").innerHTML = "";
  }
  node.style.cursor = "pointer";
  node.onpointermove = (e) => {
    if (e.pointerType !== "touch") highlight(near(e));
  };
  node.onpointerleave = hide;
  node.onclick = (e) => open(near(e));
  node.querySelectorAll("[data-pt]").forEach((el) => {
    el.onfocus = () => highlight(sorted[+el.dataset.pt]);
    el.onblur = hide;
    el.onkeydown = (e) => {
      if (["Enter", " "].includes(e.key)) {
        e.preventDefault();
        open(sorted[+el.dataset.pt]);
      }
    };
  });
}
function tooltip(x, y, html) {
  let box = $("#tip");
  box.innerHTML = html;
  box.hidden = false;
  box.style.left =
    Math.min(
      Math.max(6, x - box.offsetWidth / 2),
      innerWidth - box.offsetWidth - 6,
    ) + "px";
  box.style.top =
    (y - box.offsetHeight > 15 ? y - box.offsetHeight - 13 : y + 15) + "px";
}
function tipOff() {
  $("#tip").hidden = true;
}
const keyEvents = E.filter((e) => e.goal || e.card === "Red Card");
function scoreAt(id) {
  return teams
    .map((t) => G.filter((e) => e.idx <= id && e.team === t).length)
    .join(" – ");
}
function moments(ar) {
  return (
    '<section class="panel pad"><div class="panelhead"><h3>Key moments</h3>' +
    btn("tab", 4, "Video review") +
    '</div><div class="list">' +
    keyEvents
      .filter((e) => ar.includes(e))
      .map(
        (e) =>
          '<button class="eventrow" data-act="' +
          (e.goal ? "shot" : "red") +
          '" data-v="' +
          e.idx +
          '"><time>' +
          stamp(e) +
          '</time><span class="tag">' +
          (e.goal ? ball : '<i class="cardicon"></i>') +
          "</span>" +
          crest(e.team) +
          '<span class="who">' +
          e.name +
          '</span><span class="desc">' +
          (e.goal ? e.xg.toFixed(2) + " xG" : "Red card") +
          '</span><span class="result">' +
          scoreAt(e.idx) +
          '</span><span class="play">' +
          icon("play") +
          "</span></button>",
      )
      .join("") +
    "</div></section>"
  );
}
const rankopts = {
  xg: "Expected goals",
  entries: "Box entries",
  sa: "Shot assists",
  pressures: "Pressures",
  complete: "Passes completed",
  shots: "Shots",
};
function leaders() {
  const top = playerRows()
    .sort((a, b) => b[rank] - a[rank])
    .filter((p) => p[rank] > 0)
    .slice(0, 5);
  return (
    '<section class="panel pad"><div class="panelhead"><h3>Player leaders</h3>' +
    select("rank", rankopts, rank, "Rank players by") +
    '</div><div class="list">' +
    top
      .map(
        (p, i) =>
          '<button class="eventrow" data-act="player" data-v="' +
          p.name +
          '"><span class="rank">' +
          (i + 1) +
          "</span>" +
          crest(p.team) +
          '<span class="who">' +
          p.name +
          '</span><span class="result">' +
          fmt(p[rank], rank) +
          "</span></button>",
      )
      .join("") +
    '<button class="textbtn" data-act="allplayers">View player table</button></div></section>'
  );
}
function overview() {
  let ar = data();
  return (
    head("Match overview") +
    '<div class="grid">' +
    trend(ar) +
    compare(ar) +
    '</div><div class="grid">' +
    moments(ar) +
    leaders() +
    "</div>" +
    phaseTable()
  );
}
function phaseTable() {
  let phases = [...new Set(data().map((e) => e.phase))];
  return (
    '<section class="panel"><div class="optrow"><h3>Chances by scoreline</h3><span class="note">Score before each attempt · Madrid first</span></div><div class="scroll"><table class="freeze"><thead><tr><th>Match state</th>' +
    teams
      .map(
        (t) =>
          "<th>" +
          t +
          " shots</th><th>" +
          t +
          " xG</th><th>" +
          t +
          " entries</th>",
      )
      .join("") +
    "</tr></thead><tbody>" +
    phases
      .map(
        (p) =>
          "<tr><td>" +
          phaseNames[p] +
          "</td>" +
          teams
            .map((t) => {
              let a = totals(
                data().filter((e) => e.team === t && e.phase === p),
              );
              return (
                "<td>" +
                a.shots +
                '</td><td class="' +
                t +
                '"><b>' +
                a.xg.toFixed(3) +
                "</b></td><td>" +
                a.entries +
                "</td>"
              );
            })
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div></section>"
  );
}
