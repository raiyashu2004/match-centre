const cols = {
  name: "Player",
  xg: "xG",
  shots: "Shots",
  goals: "Goals",
  sa: "Shot assists",
  entries: "Box entries",
  complete: "Passes made",
  pct: "Pass %",
  pressures: "Pressures",
  carries: "Carries",
};
function filteredPlayers() {
  let key = (s) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace("ø", "o");
  return order(
    playerRows().filter(
      (p) =>
        (roster === "both" || p.team === roster) &&
        key(player(p.name).full + " " + p.name).includes(key(query.trim())),
    ),
    sortKey,
    desc,
  );
}
function playerTable() {
  const rows = filteredPlayers();
  const max = Math.max(...rows.map((p) => p[sortKey])) || 1;
  return rows.length
    ? '<div class="scroll"><table class="freeze">' +
        sortable(cols, sortKey, desc, "playerSort") +
        "<tbody>" +
        rows
          .map(
            (p) =>
              '<tr data-act="player" class="hover" data-v="' +
              p.name +
              '"><td><button class="name">' +
              crest(p.team) +
              '<span class="num">' +
              p.no +
              "</span>" +
              p.name +
              "</button></td>" +
              Object.keys(cols)
                .slice(1)
                .map((k) => {
                  const v = fmt(p[k], k);
                  return (
                    "<td>" +
                    (sortKey === k
                      ? '<span class="cell" style="--len:' +
                        (100 * p[k]) / max +
                        '%">' +
                        v +
                        "</span>"
                      : v) +
                    "</td>"
                  );
                })
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div>"
    : '<div class="nodata">No matching players. ' +
        btn("clearplayers", 0, "Clear filters") +
        "</div>";
}
function playerView() {
  return (
    head("Player comparison") +
    '<section class="panel"><div class="optrow"><div class="opts"><input type="search" id="q" placeholder="Find a player" aria-label="Find a player" autocomplete="off">' +
    select("roster", teamOpts, roster, "Filter players by club") +
    "</div>" +
    btn("duel", 0, "Head to head", "btn dark") +
    csvBtn("players") +
    '</div><div id="playerTable">' +
    playerTable() +
    '</div></section><p class="hint">Select any player to explore passes, carries, pressures and shots. Totals include players with an event in the selected period. Passes made are successful passes. Scroll sideways for more columns.</p>'
  );
}
function showPlayer(name, mode = "Pass") {
  const p = player(name),
    ar = (tab > 2 ? E : data()).filter((e) => e.name === name),
    a = totals(ar);
  metricMap = mode;
  const title =
    '<div class="name">' +
    crest(p.team) +
    club[p.team] +
    " &nbsp;·&nbsp; " +
    (p.starter ? "Starter" : "Substitute") +
    "</div>";
  modal(
    p.no + "  /  " + p.name,
    title +
      "<p>" +
      p.full +
      " · " +
      p.role +
      " · " +
      windows[tab > 2 ? 0 : period] +
      "</p>" +
      summary([
        ["Passes", a.complete + "/" + a.passes],
        ["Shot assists", a.sa],
        ["Entries", a.entries],
        ["Shots", a.shots],
        ["xG", fmt(a.xg, "xg")],
        ["Goals", a.goals],
      ]) +
      '<div id="actionmap"></div><div id="combos" class="under"></div>',
  );
  function plot() {
    let opts = ["Pass", "Carry", "Entry", "Pressure", "Shot"],
      ar2 = ar.filter(
        (e) =>
          (metricMap === "Entry" ? e.entry : e.action === metricMap) &&
          e.x != null,
      );
    let art = ar2
      .map((e) => {
        let c =
          e.action === "Pass" && !e.completed
            ? "#bf3861"
            : e.action === "Shot" && e.goal
              ? "#b46e00"
              : "#1262be";
        if (!["Pass", "Carry"].includes(e.action))
          return (
            '<circle cx="' +
            e.x +
            '" cy="' +
            e.y +
            '" r="' +
            (e.action === "Shot" ? 1.15 + Math.sqrt(e.xg) * 2 : 1.12) +
            '" fill="' +
            c +
            '" stroke="white" stroke-width=".28"/>'
          );
        return (
          '<path d="M' +
          e.x +
          " " +
          e.y +
          " L" +
          e.u +
          " " +
          e.v +
          '" fill="none" stroke="' +
          c +
          '" stroke-width=".43" opacity=".63"/><circle cx="' +
          e.u +
          '" cy="' +
          e.v +
          '" r=".78" fill="' +
          c +
          '"/>'
        );
      })
      .join("");
    $("#actionmap").innerHTML =
      segment(
        "map",
        opts.map(
          (k, i) => ["Passes", "Carries", "Entries", "Pressures", "Shots"][i],
        ),
        opts.indexOf(metricMap),
        "small",
      ) +
      '<div class="pitchwrap">' +
      pitchArt(art) +
      "</div><small>" +
      ar2.length +
      " actions · Attacking right. " +
      {
        Pass: "Dots mark endpoints. Blue passes were completed, pink passes were unsuccessful.",
        Carry: "Dots mark the end of each carry.",
        Entry: "Completed passes and carries into the penalty area.",
        Pressure: "Dots mark recorded pressure events.",
        Shot: "Gold marks goals. Circle size reflects xG.",
      }[metricMap] +
      "</small>";
    $$("#actionmap button").forEach(
      (b) =>
        (b.onclick = () => {
          metricMap = opts[+b.dataset.v];
          plot();
        }),
    );
  }
  plot();
  let counts = {};
  ar.filter((e) => e.completed && e.receiver).forEach(
    (e) => (counts[e.receiver] = (counts[e.receiver] || 0) + 1),
  );
  const pairs = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  $("#combos").innerHTML =
    "<h4>Most frequent pass recipients</h4><p>" +
    (pairs.map(([n, v]) => n + " (" + v + ")").join(" &nbsp;·&nbsp; ") ||
      "No completed passes recorded.") +
    "</p>" +
    (a.shots
      ? '<h4>Shots</h4><div class="chips under">' +
        ar
          .filter((e) => e.action === "Shot")
          .map((e) => btn("shot", e.idx, stamp(e) + " · " + resultName(e), ""))
          .join("") +
        "</div>"
      : "");
}
let pairing = ["Ronaldo", "Messi"];
function duel() {
  const players = playerRows(),
    names = players.map((p) => p.name);
  if (!names.includes(pairing[0]))
    pairing[0] = names.find((n) => n !== pairing[1]);
  if (!names.includes(pairing[1]))
    pairing[1] = names.find((n) => n !== pairing[0]);
  let [a, b] = pairing.map((n) => players.find((p) => p.name === n));
  let pick = (i) =>
    select(
      "duel" + i,
      Object.fromEntries(
        players
          .filter((p) => p.name !== pairing[1 - i])
          .map((p) => [p.name, p.name + " · " + p.team]),
      ),
      pairing[i],
      i ? "Second player" : "First player",
    );
  const metrics = {
    shots: "Shots",
    target: "Shots on target",
    xg: "Expected goals",
    goals: "Goals",
    sa: "Shot assists",
    entries: "Box entries",
    complete: "Completed passes",
    pct: "Pass completion",
    carries: "Carries",
    pressures: "Pressures",
  };
  const compareRows = Object.keys(metrics)
    .map((k) => {
      let limit = Math.max(a[k], b[k]) || 1;
      return (
        '<div class="duelrow"><b>' +
        fmt(a[k], k) +
        '</b><div class="fill leftfill"><div style="width:' +
        (100 * a[k]) / limit +
        '%"></div></div><span>' +
        metrics[k] +
        '</span><div class="fill rightfill"><div style="width:' +
        (100 * b[k]) / limit +
        '%"></div></div><b>' +
        fmt(b[k], k) +
        "</b></div>"
      );
    })
    .join("");
  modal(
    "Head to head",
    '<div class="flex spread duelselect">' +
      pick(0) +
      pick(1) +
      '</div><div class="duelnames"><div>' +
      crest(a.team) +
      "<b>" +
      a.name +
      "</b></div><small>" +
      windows[period] +
      "</small><div><b>" +
      b.name +
      "</b>" +
      crest(b.team) +
      "</div></div>" +
      compareRows +
      '<div class="hint">Totals for the selected period. The longer bar in each row shows the higher value. A dash means there were no attempts.</div><div class="spread flex under">' +
      btn("player", a.name, "Explore " + a.name, "btn") +
      btn("player", b.name, "Explore " + b.name, "btn") +
      "</div>",
  );
  for (let i = 0; i < 2; i++)
    $("#duel" + i).onchange = (e) => {
      pairing[i] = e.target.value;
      duel();
    };
}
