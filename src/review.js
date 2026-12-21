const analysis = [
  [
    "The second ball",
    "After the corner, Marcelo found Ramos. His shot hit the post and Casemiro finished the rebound one second later.",
    "Which defender can react to the rebound while the first shot is still in flight?",
  ],
  [
    "Messi turns inside",
    "Rakitić played inside to Messi. Two carries took him through the centre of the area before the finish.",
    "Who protects the inside lane as the pass arrives?",
  ],
  [
    "Space outside the box",
    "After Alba played inside, the next shot came from Rakitić outside the area. It carried just 0.033 xG.",
    "Which midfielder is best placed to close the space in front of the box?",
  ],
  [
    "James returns to the box",
    "James combined with Carvajal on the right. Kroos switched play to Marcelo and James arrived to finish the return pass.",
    "When does James leave the right side, and who follows him?",
  ],
  [
    "Roberto breaks the press",
    "Roberto beat Modrić and Marcelo, then played left to Gomes. Alba cut the ball back to Messi. The closest recorded Madrid outfielder was Nacho, about 3.2 m away.",
    "When the first challenge fails, who delays Roberto and who checks the late run?",
  ],
];
const moves = (i) =>
  E.filter(
    (e) =>
      e.team === G[i].team &&
      e.pos === G[i].pos &&
      ["Pass", "Carry", "Shot"].includes(e.action),
  ).slice(-[5, 10, 10, 10, 10][i]);
function tactics() {
  const e = G[seq],
    ar = moves(seq),
    a = analysis[seq];
  step = ar.length - 1;
  return (
    head(
      "Goal sequences",
      select(
        "chooseGoal",
        Object.fromEntries(
          G.map((e, i) => [
            i,
            stamp(e) + " · " + e.name + " · " + scoreAt(e.idx),
          ]),
        ),
        seq,
        "Select goal",
      ),
      false,
    ) +
    '<div class="grid"><section class="panel pad"><div class="panelhead"><h3>' +
    a[0] +
    '</h3><span class="key">' +
    crest(e.team) +
    "<b>" +
    e.xg.toFixed(3) +
    ' xG</b></span></div><div class="pitchwrap dark" id="tacticPitch"></div><div class="legend"><span><i style="background:#155fa8;height:3px;width:19px"></i>Pass</span><span><i style="border-top:3px dashed #048253;width:20px"></i>Carry</span><span><i class="swatch" style="background:#e7584d"></i>Shot</span></div><div class="playbar"><button id="play" class="btn dark" data-act="play">' +
    icon("play") +
    'Replay</button><input id="step" type="range" min="0" max="' +
    (ar.length - 1) +
    '" value="' +
    step +
    '" aria-label="Sequence step"><time id="playTime"></time></div><div class="hint" id="currentPass"></div></section>' +
    '<section class="panel pad"><div class="panelhead"><h3>Final actions</h3>' +
    btn("shot", e.idx, "Shot snapshot") +
    '</div><div class="list steps">' +
    ar
      .map(
        (q, i) =>
          '<button class="eventrow" data-act="step" data-v="' +
          i +
          '"><time>' +
          stamp(q) +
          '</time><span class="who">' +
          q.name +
          '</span><span class="desc">' +
          (q.action === "Pass"
            ? q.receiver
              ? "To " + q.receiver
              : "Pass"
            : q.goal
              ? "Goal"
              : q.action) +
          "</span></button>",
      )
      .join("") +
    "</div></section></div>" +
    '<section class="panel pad"><div class="panelhead"><h3>Coaching review</h3>' +
    vid(e, "Watch goal") +
    '</div><p class="summarytxt">' +
    a[1] +
    '</p><p class="under"><b>Review question</b> &nbsp;' +
    a[2] +
    '</p></section><p class="hint">Teams attack to the right. Each step is a recorded attacking action from the final part of the possession. Gaps may include defensive interventions. Playback uses equal time per step. Lines show ball movement, not player tracks.</p>'
  );
}
function showStep(scroll = false) {
  const ar = moves(seq),
    q = ar[step],
    end = step === ar.length - 1;
  const art = ar
    .slice(0, step + 1)
    .map((e, i) => {
      let c =
          e.action === "Shot"
            ? "#ff8371"
            : e.action === "Pass"
              ? "#c0e1ff"
              : "#78f4bf",
        angle = (Math.atan2(e.v - e.y, e.u - e.x) * 180) / Math.PI;
      return (
        '<g opacity="' +
        (i === step || end ? 1 : 0.62) +
        '"><line x1="' +
        e.x +
        '" y1="' +
        e.y +
        '" x2="' +
        e.u +
        '" y2="' +
        e.v +
        '" stroke="' +
        c +
        '" stroke-width=".8" ' +
        (e.action === "Carry" ? 'stroke-dasharray="1.6 1"' : "") +
        '/><circle cx="' +
        e.x +
        '" cy="' +
        e.y +
        '" r=".85" fill="' +
        c +
        '"/>' +
        (Math.hypot(e.u - e.x, e.v - e.y) > 4
          ? '<path d="M0 0L-2.3 1.2V-1.2Z" fill="' +
            c +
            '" transform="translate(' +
            e.u +
            " " +
            e.v +
            ") rotate(" +
            angle +
            ')"/>'
          : "") +
        "</g>"
      );
    })
    .join("");
  let tags = ar
    .slice(0, step + 1)
    .filter((e, i, a) => !a.slice(i + 1).some((p) => p.name === e.name))
    .map((e) => ({
      name: e.name,
      x: Math.max(12, Math.min(e.x, 108)),
      y: e.y > 67 ? e.y - 5 : Math.max(5, e.y + 5),
    }));
  for (let i = 0; i < tags.length; i++)
    for (let j = 0; j < i; j++) {
      if (
        Math.abs(tags[i].x - tags[j].x) < 19 &&
        Math.abs(tags[i].y - tags[j].y) < 5
      )
        tags[i].y += 5;
    }
  const labels = tags
    .map(
      (t) =>
        '<text x="' +
        t.x +
        '" y="' +
        Math.min(79, t.y) +
        '" text-anchor="middle" font-size="2.85" fill="white" stroke="#123d3d" stroke-width="1.2" paint-order="stroke" font-weight="700">' +
        t.name +
        "</text>",
    )
    .join("");
  $("#tacticPitch").innerHTML = pitchArt(
    art +
      '<circle cx="' +
      q.u +
      '" cy="' +
      q.v +
      '" r="1.65" fill="white" stroke="#08192b" stroke-width=".5"/>' +
      labels,
    { dark: true },
  );
  $("#playTime").textContent = stamp(q);
  $("#step").value = step;
  $("#currentPass").textContent =
    "Step " +
    (step + 1) +
    " of " +
    ar.length +
    " · " +
    q.name +
    " · " +
    (q.action === "Pass" && q.receiver
      ? "Pass to " + q.receiver
      : q.action === "Shot"
        ? resultName(q)
        : q.action);
  $$(".steps button").forEach((b, i) => {
    b.classList.toggle("on", i === step);
    b.setAttribute("aria-pressed", i === step);
    if (i === step && scroll) {
      const sc = $(".steps");
      sc.scrollTop = b.offsetTop - sc.clientHeight / 2 + 20;
    }
  });
  if (end) stopPlay();
}
function stopPlay() {
  clearInterval(timer);
  timer = null;
  if ($("#play"))
    $("#play").innerHTML =
      icon("play") + (step === moves(seq).length - 1 ? "Replay" : "Play");
}
function play() {
  if (timer) return stopPlay();
  if (step === moves(seq).length - 1) step = 0;
  showStep(true);
  $("#play").innerHTML = icon("pause") + "Pause";
  timer = setInterval(() => {
    step++;
    showStep(true);
  }, 1050);
}
function video() {
  const items = keyEvents
    .map(
      (e, i) =>
        '<section class="panel pad"><div class="panelhead"><div class="name">' +
        crest(e.team) +
        e.name +
        " " +
        (e.goal ? scoreAt(e.idx) : "· Red card") +
        "</div><b>" +
        stamp(e) +
        '</b></div><p class="summarytxt">' +
        (e.goal
          ? analysis[G.indexOf(e)][2]
          : "What cover was available when Ramos stepped in? Compare Madrid’s chances before and after his dismissal.") +
        '</p><div class="under flex spread"><span class="note">SoccerNet · H' +
        e.period +
        " " +
        SYNC[i].gameTime.slice(-5) +
        "</span>" +
        vid(e, "Watch clip", "link") +
        "</div></section>",
    )
    .join("");
  return (
    head(
      "Video review",
      segment("videoTab", ["Key clips", "YOLO samples"], videoTab),
      false,
    ) +
    (videoTab
      ? '<div class="grid"><section class="panel pad"><div class="panelhead"><h3>Person detections</h3><b id="sampleTime"></b></div><div id="board" class="pitchwrap samplebox"></div><div class="legend"><span><i class="swatch" style="background:#0b805b"></i>Pitch candidates</span><span><i class="swatch" style="background:#738196"></i>Other detections</span></div><div class="playbar">' +
        btn("sample", -1, "Prev", "btn") +
        '<input type="range" id="sample" min="0" max="645" value="' +
        sample +
        '" aria-label="Preview number">' +
        btn("sample", 1, "Next", "btn") +
        '</div><div class="playbar"><label for="threshold">Min. confidence</label><input type="range" id="threshold" min="25" max="95" step="5" value="' +
        cutoff * 100 +
        '"><strong id="thresholdText"></strong></div><div id="sampleStats"></div></section><section class="panel pad"><h3>Coverage check</h3>' +
        summary([
          ["Previews", "646"],
          ["Person boxes", "4,422"],
          ["Pitch candidates", "3,514"],
        ]) +
        '<p>YOLO11s processed 320 × 180 previews about ten seconds apart. The diagram plots the resulting boxes on a blank image plane. Select a sample and compare it with the video.</p><p class="under">The totals above use 25% confidence. Across the 646 frames, 480 pass the grass filter (&gt; 38% green), 908 boxes are filtered out (711 on non-pitch frames, 730 outside 5–55 px height), and 0 frames exceed 22 candidates. Because pitch candidates have a median height of just 18.9 px, raising confidence to 50% retains only 34.9% of candidates (1,225).</p><p class="under">Raw preview images are not bundled, so human-labeled precision/recall cannot be audited offline. A box is one observation and cannot establish a player’s identity or distance covered.</p></section></div>'
      : '<div class="grid even">' +
        items +
        '</div><p class="hint">Video links open LaLiga’s full match on YouTube with approximately 20 seconds of lead-in. SoccerNet timestamps use separate half files. Event and broadcast clocks can differ by a few seconds.</p>')
  );
}
function drawSample() {
  const sec = sample * 10;
  const det = obs.filter((o) => o.sample === sample && o.confidence >= cutoff);
  $("#sample").value = sample;
  $("#sampleTime").textContent =
    Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  $("#thresholdText").textContent = Math.round(100 * cutoff) + "%";
  $("#board").innerHTML =
    '<svg class="pitch" viewBox="0 0 320 180" aria-label="Image plane with detected people" style="background:#102438">' +
    det
      .map(
        (o) =>
          '<rect x="' +
          o.x1 +
          '" y="' +
          o.y1 +
          '" width="' +
          (o.x2 - o.x1) +
          '" height="' +
          (o.y2 - o.y1) +
          '" stroke="' +
          (o.pitch_candidate ? "#97f7c2" : "#99a6bb") +
          '" fill="none" stroke-width=".8"><title>' +
          Math.round(o.confidence * 100) +
          "%</title></rect>",
      )
      .join("") +
    (det.length
      ? ""
      : '<text x="160" y="90" font-size="9" fill="white" text-anchor="middle">No detections at this threshold</text>') +
    "</svg>";
  $("#sampleStats").innerHTML =
    summary([
      ["Sample", sample + 1 + " / 646"],
      ["People", det.length],
      ["Candidates", sum(det, "pitch_candidate")],
    ]) + yt(sec, "Compare with video");
}
