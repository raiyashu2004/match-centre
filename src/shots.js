function resultName(e) {
  return { "Off T": "Off target", Post: "Woodwork" }[e.outcome] || e.outcome;
}
function filterShots() {
  return S.filter(
    (e) =>
      inside(e) &&
      (group === "both" || e.team === group) &&
      (outcome === "all" ||
        (outcome === "target"
          ? ["Saved", "Goal"].includes(e.outcome)
          : e.outcome === outcome)),
  );
}
function order(rows, key, reverse) {
  return [...rows].sort((a, b) =>
    a[key] == null
      ? 1
      : b[key] == null
        ? -1
        : (reverse ? -1 : 1) *
          (typeof a[key] === "string"
            ? a[key].localeCompare(b[key])
            : a[key] - b[key]),
  );
}
function sortable(fields, key, rev, act) {
  return (
    "<thead><tr>" +
    Object.entries(fields)
      .map(
        ([k, v]) =>
          "<th " +
          (k === key
            ? 'aria-sort="' + (rev ? "descending" : "ascending") + '"'
            : "") +
          ">" +
          btn(
            act,
            k,
            v + icon(k === key ? (rev ? "down" : "up") : "sort"),
            "",
          ) +
          "</th>",
      )
      .join("") +
    "</tr></thead>"
  );
}
function shotMap(t, arr) {
  let rows = ofTeam(arr, t),
    width = 480;
  let marks = rows
    .sort((a, b) => b.xg - a.xg)
    .map((e) => {
      const x = 12 + e.y * 5.7,
        y = 18 + (120 - e.x) * 5.88,
        r = 4 + Math.sqrt(e.xg) * 13;
      return (
        '<g class="click" tabindex="0" role="button" aria-label="' +
        stamp(e) +
        " " +
        e.name +
        " " +
        resultName(e) +
        '" data-act="shot" data-v="' +
        e.idx +
        '" data-hover="' +
        e.idx +
        '">' +
        (e.goal
          ? '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="' +
            (r + 3) +
            '" fill="#102339"/>'
          : "") +
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        r +
        '" fill="' +
        colour[t] +
        '" stroke="white" stroke-width="1.3"/></g>'
      );
    })
    .join("");
  return (
    '<section class="panel pad"><div class="panelhead"><h3 class="key">' +
    crest(t) +
    club[t] +
    "</h3><b>" +
    rows.length +
    (rows.length === 1 ? " shot" : " shots") +
    " &nbsp;·&nbsp; " +
    sum(rows, "xg").toFixed(2) +
    ' xG</b></div><div class="pitchwrap"><svg class="pitch" viewBox="0 0 480 251" aria-label="' +
    club[t] +
    ' shot locations"><rect width="480" height="251" fill="#e7f1ed"/><path d="M12 251V18H468V251M114.6 18V123.8H365.4V18M183 18V53.28H297V18M194 123.8Q240 176 286 123.8" fill="none" stroke="#90ae9e" stroke-width="1.4"/><path d="M217 18V10H263V18" fill="none" stroke="#617e73" stroke-width="2.5"/><circle cx="240" cy="88.5" r="2.3" fill="#8faea4"/>' +
    marks +
    '</svg></div><div class="legend"><span><i class="ring"></i>Goal</span><span>Larger circle = higher xG</span></div></section>'
  );
}
function shotView() {
  const shots = order(filterShots(), shotSort, shotDesc);
  return (
    head("Shot map") +
    '<div class="toolrow" style="margin-bottom:16px"><div class="opts">' +
    select("group", teamOpts, group, "Team") +
    select(
      "outcome",
      {
        all: "All outcomes",
        target: "On target",
        Goal: "Goals",
        Saved: "Saved",
        "Off T": "Off target",
        Post: "Woodwork",
        Blocked: "Blocked",
      },
      outcome,
      "Shot outcome",
    ) +
    '</div><span class="note">Select a shot to see player positions at contact.</span></div>' +
    (shots.length
      ? '<div class="' +
        (group === "both" ? "grid even" : "singlepitch") +
        '">' +
        teams
          .filter((t) => group === "both" || t === group)
          .map((t) => shotMap(t, shots))
          .join("") +
        "</div>"
      : '<div class="panel nodata">No shots match these filters. ' +
        btn("resetshots", 0, "Show all shots") +
        "</div>") +
    '<section class="panel"><div class="optrow"><h3>Shot log <small>(' +
    shots.length +
    ")</small></h3>" +
    csvBtn("shots") +
    '</div><div class="scroll"><table class="freeze">' +
    sortable(
      {
        name: "Shooter",
        idx: "Match time",
        outcome: "Result",
        xg: "xG",
        body: "Body part",
        nearest: "Nearest defender",
        gap_m: "Gap (m)",
      },
      shotSort,
      shotDesc,
      "sortShot",
    ) +
    "<tbody>" +
    shots
      .map(
        (e) =>
          '<tr class="hover" data-act="shot" data-v="' +
          e.idx +
          '"><td><button>' +
          crest(e.team) +
          e.name +
          "</button></td><td>" +
          stamp(e) +
          '</td><td class="' +
          (e.goal ? e.team : "") +
          '">' +
          resultName(e) +
          "</td><td><strong>" +
          e.xg.toFixed(3) +
          "</strong></td><td>" +
          e.body +
          "</td><td>" +
          e.nearest +
          "</td><td>" +
          e.gap_m.toFixed(1) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div></section>"
  );
}
function pitchArt(content, opts = {}) {
  const { zoom = false, dark = false } = opts,
    bg = dark ? "#123d3d" : "#e7f1ed",
    stroke = dark ? "#72958c" : "#96b6a9";
  return (
    '<svg class="pitch" viewBox="' +
    (zoom ? "58 -2 65 84" : "-2 -2 124 84") +
    '" role="img" aria-label="Pitch with attack from left to right" style="background:' +
    bg +
    '"><g stroke-width=".27" stroke="' +
    stroke +
    '" fill="none"><path d="M0 0H120V80H0ZM60 0V80M0 18H18V62H0M0 30H6V50H0M120 18H102V62H120M120 30H114V50H120M0 36H-1.6V44H0M120 36H121.6V44H120M18 32Q26 40 18 48M102 32Q94 40 102 48"/><circle cx="60" cy="40" r="10"/><circle cx="60" cy="40" r=".32"/><circle cx="12" cy="40" r=".32"/><circle cx="108" cy="40" r=".32"/></g>' +
    content +
    "</svg>"
  );
}
function showShot(id) {
  let e = ev(+id),
    points = [
      ...SN.filter((p) => p.idx === e.idx),
      { name: e.name, x: e.x, y: e.y },
    ];
  let html =
    '<div class="flex spread"><div class="name">' +
    crest(e.team) +
    club[e.team] +
    '</div><strong class="' +
    e.team +
    '">' +
    resultName(e) +
    " &nbsp;·&nbsp; " +
    e.xg.toFixed(3) +
    ' xG</strong></div><div class="summary">' +
    [
      ["Body part", e.body],
      ["Phase", e.pattern],
      ["Nearest opponent", e.nearest + " · " + e.gap_m.toFixed(1) + " m"],
    ]
      .map(([l, v]) => "<div><small>" + l + "</small><h4>" + v + "</h4></div>")
      .join("") +
    '</div><div id="snapshot"></div><div class="links under">' +
    vid(e) +
    btn("openPlayer", e.name, "Player details", "btn") +
    (e.goal ? btn("openGoal", e.idx, "Goal sequence", "btn") : "") +
    '</div><p class="note">The video opens about 20 seconds before the shot. Distances use recorded outfield positions on a nominal 105 × 68 m pitch.</p>';
  modal(stamp(e) + "  /  " + e.name, html);
  function plot(focus) {
    let mapped = points.map((p) => ({ ...p, ...{ xx: p.y, yy: 120 - p.x } }));
    for (let pass = 0; pass < 12; pass++)
      for (let i = 0; i < mapped.length; i++)
        for (let j = i + 1; j < mapped.length; j++) {
          let p = mapped[i],
            q = mapped[j],
            dx = q.xx - p.xx,
            dy = q.yy - p.yy,
            len = Math.hypot(dx, dy) || 0.001;
          if (len < 4.7) {
            let push = (4.7 - len) / 2;
            p.xx -= (dx / len) * push;
            p.yy -= (dy / len) * push;
            q.xx += (dx / len) * push;
            q.yy += (dy / len) * push;
          }
        }
    const color = (n) => colour[player(n).team];
    const art = mapped
      .map(
        (p) =>
          '<g data-focus="' +
          p.name +
          '" opacity="' +
          (!focus || p.name === focus ? 1 : 0.38) +
          '" style="cursor:pointer"><circle cx="' +
          p.xx +
          '" cy="' +
          p.yy +
          '" r="2.18" fill="' +
          color(p.name) +
          '" stroke="' +
          (p.name === e.name ? "#ffca4a" : "white") +
          '" stroke-width="' +
          (p.name === e.name ? 0.7 : 0.3) +
          '"/><text pointer-events="none" x="' +
          p.xx +
          '" y="' +
          (p.yy + 0.76) +
          '" font-size="2.1" font-weight="700" text-anchor="middle" fill="white">' +
          player(p.name).no +
          "</text></g>",
      )
      .join("");
    $("#snapshot").innerHTML =
      '<svg class="pitch" style="background:#e7f1ed" viewBox="-4 -5 88 52" aria-label="Shot snapshot facing goal"><path d="M0 46V0H80V46M18 0V18H62V0M30 0V6H50V0M32 18Q40 26 48 18" fill="none" stroke="#97b8aa" stroke-width=".32"/><circle cx="40" cy="12" r=".32" fill="#97b8aa"/><path d="M36 0V-1.9H44V0" fill="none" stroke="#496659" stroke-width=".56"/>' +
      art +
      "</svg>" +
      '<div class="flex spread" style="margin:12px 0">' +
      legend() +
      '<small>Gold ring · shooter</small></div><div class="chips">' +
      points
        .map(
          (p) =>
            '<button class="' +
            (p.name === focus ? "chosen" : "") +
            '" data-focus="' +
            p.name +
            '"><b class="' +
            player(p.name).team +
            '">' +
            player(p.name).no +
            "</b> " +
            p.name +
            "</button>",
        )
        .join("") +
      '</div><div class="hint">' +
      points.length +
      " recorded players. Select a name to isolate it. Overlapping markers are offset for clarity.</div>";
    $$("#snapshot [data-focus]").forEach(
      (b) =>
        (b.onclick = () =>
          plot(b.dataset.focus === focus ? "" : b.dataset.focus)),
    );
  }
  plot("");
}
