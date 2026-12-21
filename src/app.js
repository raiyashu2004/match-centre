function modal(title, html) {
  pauseClock();
  stopPlay();
  tipOff();
  $("#modalTitle").textContent = title;
  $("#modalBody").innerHTML = html;
  if (!$("#modal").open) $("#modal").showModal();
  $("#modal").scrollTop = 0;
  $(".modalbar button").focus({ preventScroll: true });
}
function notes() {
  modal(
    "Sources & methods",
    '<h4>Match data</h4><p>Real Madrid 2–3 Barcelona, 23 April 2017. Independent analysis using <a href="https://github.com/statsbomb/open-data" target="_blank" rel="noopener">StatsBomb Open Data</a>, La Liga fixture 267569. The event file contains 3,667 records, including 38 attempts and 438 other player positions captured at those attempts.</p><h4>Time filters</h4><p>Coach desk shows the replay score or the separate manual log. All other views show the final result. Overview, shot map and player filters use the selected period. Charts start at zero for each period. Event order separates first-half added time from the second half. The red card filter starts after the Ramos foul at 76:48. The 2–2 window starts after James scored at 84:59. Tactics and video cover the whole match.</p><h4>How to read the numbers</h4><p>Expected goals (xG) sum StatsBomb shot probabilities. Goals and saved shots count as on target. Box entries count completed passes and carries from outside into the penalty area, including restarts. A shot assist is a pass linked to a shot. Pressures count recorded events. Distances use a 105 × 68 m pitch assumption. Player names use the report’s abbreviations. Shot positions show only recorded players.</p><h4>Video and detection</h4><p><a href="https://huggingface.co/datasets/SoccerNet/SN-Labels" target="_blank" rel="noopener">SoccerNet</a> supplies action and camera labels. Video links use approximate offsets in LaLiga’s upload. The YOLO11s sample study covers individual previews only. It does not provide full player trajectories or identity assignments.</p><h4>Credits</h4><p>Illustrative stadium photograph by <a href="https://commons.wikimedia.org/wiki/File:Bernabeu_en_un_Madrid-Atleti.JPG" target="_blank" rel="noopener">Elemaki</a>. The cropped and tinted image is available under <a href="https://creativecommons.org/licenses/by-sa/2.5/" target="_blank" rel="noopener">CC BY-SA 2.5</a>. It depicts another fixture. Club crests identify the teams and belong to their respective clubs. Fonts are Inter and Barlow Condensed.</p><div class="links">' +
      btn("pdf", 0, "Download report", "btn") +
      csvBtn("events") +
      "</div>",
  );
}
function download(blob, name) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function csv(mode) {
  const data =
    mode === "players"
      ? filteredPlayers()
      : mode === "shots"
        ? order(filterShots(), shotSort, shotDesc)
        : E;
  if (!data.length) return;
  const keys = Object.keys(data[0]),
    cell = (v) => '"' + String(v ?? "").replaceAll('"', '""') + '"';
  const body = [keys, ...data.map((row) => keys.map((k) => row[k]))]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
  download(
    new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }),
    "Clasico_" +
      mode +
      (mode === "events" ? "" : "_" + windows[period].replaceAll(" ", "_")) +
      ".csv",
  );
}
function draw() {
  const scroll = $(".scroll")?.scrollLeft || 0,
    focus = document.activeElement?.dataset?.act;
  stopPlay();
  tipOff();
  if (observer) observer.disconnect();
  viewHeader();
  $("#nav").innerHTML = [5, 0, 1, 2, 3, 4]
    .map((i) => {
      const t = sections[i];
      return (
        '<button data-act="tab" data-v="' +
        i +
        '" ' +
        (tab === i ? 'aria-current="page"' : "") +
        ">" +
        icon(t) +
        '<span class="longname">' +
        t +
        '</span><span class="shortname">' +
        ["Overview", "Shots", "Players", "Tactics", "Video", "Coach"][i] +
        "</span></button>"
      );
    })
    .join("");
  let n = $("#nav [aria-current]");
  $("#nav").scrollLeft = Math.max(
    0,
    n.offsetLeft -
      $("#nav").offsetLeft -
      $("#nav").clientWidth / 2 +
      n.offsetWidth / 2,
  );
  $("#main").innerHTML = [overview, shotView, playerView, tactics, video, desk][
    tab
  ]();
  if (tab === 5) attachDesk();
  if (!tab) {
    drawRace();
    observer = new ResizeObserver(() => drawRace());
    observer.observe($("#race"));
  }
  if (["playerSort", "sortShot"].includes(focus) && $(".scroll"))
    $(".scroll").scrollLeft = scroll;
  if (tab === 2) {
    $("#q").value = query;
    $("#q").oninput = (e) => {
      query = e.target.value;
      $("#playerTable").innerHTML = playerTable();
      $(".csv").disabled = !filteredPlayers().length;
    };
    $(".csv").disabled = !filteredPlayers().length;
  }
  if (tab === 1) {
    $(".csv").disabled = !filterShots().length;
    $$("[data-hover]").forEach((b) => {
      const e = ev(+b.dataset.hover),
        show = () => {
          const r = b.getBoundingClientRect();
          tooltip(
            r.left + r.width / 2,
            r.top,
            "<b>" +
              stamp(e) +
              " · " +
              e.name +
              "</b><small>" +
              resultName(e) +
              " · " +
              e.xg.toFixed(3) +
              " xG</small>",
          );
        };
      b.onmouseenter = show;
      b.onmouseleave = tipOff;
      b.onfocus = show;
      b.onblur = tipOff;
      b.onkeydown = (k) => {
        if (k.key === "Enter" || k.key === " ") {
          k.preventDefault();
          showShot(e.idx);
        }
      };
    });
  }
  if (tab === 3) {
    showStep(true);
    $("#step").oninput = (e) => {
      stopPlay();
      step = +e.target.value;
      showStep(true);
      stopPlay();
    };
  }
  if (tab === 4 && videoTab) {
    drawSample();
    $("#sample").oninput = (e) => {
      sample = +e.target.value;
      drawSample();
    };
    $("#threshold").oninput = (e) => {
      cutoff = +e.target.value / 100;
      drawSample();
    };
  }
}
function go(i) {
  if ($("#modal").open) $("#modal").close();
  if (tab === 5) {
    pauseClock();
    if (board.mode) clockStop();
  }
  const sticky = window.scrollY > 60;
  tab = i;
  draw();
  if (sticky) window.scrollTo(0, $("header").offsetHeight);
}
document.addEventListener("change", (e) => {
  const v = e.target.value;
  switch (e.target.id) {
    case "window":
    case "side":
      pauseClock();
      board[e.target.id] = e.target.id === "window" ? +v : v;
      return updateReplay(true);
    case "choosePass":
      pauseClock();
      board.pass = +v.slice(1);
      board.marker = null;
      return refreshMarker();
    case "speed":
      board.speed = +v;
      return;
    case "liveSide":
      return clearPoint();
    case "rank":
      rank = v;
      break;
    case "group":
      group = v;
      break;
    case "outcome":
      outcome = v;
      break;
    case "roster":
      roster = v;
      break;
    case "chooseGoal":
      seq = +v;
      break;
    default:
      return;
  }
  draw();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const v = b.dataset.v,
    i = +v;
  switch (b.dataset.act) {
    case "tab":
      return go(i);
    case "notes":
      return notes();
    case "duel":
      return duel();
    case "close":
      return $("#modal").close();
    case "pdf":
      return download(
        new Blob([Uint8Array.from(atob(pdf), (ch) => ch.charCodeAt(0))], {
          type: "application/pdf",
        }),
        "Post_Match_Report.pdf",
      );
    case "csv":
      return csv(v);
    case "period":
      period = i;
      break;
    case "chart":
      chart = Object.keys(metricTitles)[i];
      break;
    case "shot":
      return showShot(i);
    case "red":
      return modal(
        "76:48  /  Sergio Ramos",
        '<h4>Real Madrid reduced to ten men</h4><p>After the dismissal Madrid took six shots worth 0.62 xG. Barcelona took three worth 0.32. Both teams scored once in this period.</p><div class="links">' +
          vid(ev(3183)) +
          btn("after", 0, "Analyse after red card", "btn") +
          "</div>",
      );
    case "after":
      period = 3;
      return go(0);
    case "player":
    case "openPlayer":
      return showPlayer(v);
    case "allplayers":
      query = "";
      roster = "both";
      sortKey = rank;
      desc = true;
      return go(2);
    case "clearplayers":
      query = "";
      roster = "both";
      period = 0;
      break;
    case "resetshots":
      group = "both";
      outcome = "all";
      period = 0;
      break;
    case "sortShot":
      shotDesc = shotSort === v ? !shotDesc : ["xg", "gap_m"].includes(v);
      shotSort = v;
      break;
    case "playerSort":
      desc = sortKey === v ? !desc : v !== "name";
      sortKey = v;
      break;
    case "openGoal":
      seq = G.findIndex((e) => e.idx === i);
      return go(3);
    case "step":
      step = i;
      stopPlay();
      return showStep();
    case "play":
      return play();
    case "videoTab":
      videoTab = i;
      break;
    case "sample":
      sample = (sample + i + 646) % 646;
      return drawSample();
    default:
      if (tab === 5) deskAction(b.dataset.act, v);
      return;
  }
  draw();
});
$("#modal").addEventListener("click", (e) => {
  if (e.target === $("#modal")) {
    const r = e.target.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      e.target.close();
  }
});
window.addEventListener("scroll", tipOff, { passive: true });
draw();
