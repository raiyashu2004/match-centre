// Pure functions shared by the replay, live tagging and Node tests.
// Coordinates use the StatsBomb 120 by 80 grid. The attacking team faces right.
function goalAngle(u, v) {
  const dx = Math.max(0, (120 - u) * 0.875);
  const dy = Math.abs(v - 40) * 0.85;
  return Math.atan2(7.32 * dx, dx * dx + dy * dy - 3.66 * 3.66);
}
function passVector(x, y, u, v) {
  const width = Math.abs(v - 40);
  const dx = (u - x) * 0.875;
  const dy = Math.abs(v - y) * 0.85;
  const fwd = u - x;
  const plen = Math.hypot(dx, dy);
  const fwdPos = Math.max(0, fwd);
  return [
    u,
    width,
    Math.hypot((120 - u) * 0.875, (v - 40) * 0.85),
    goalAngle(u, v),
    fwd,
    plen,
    +(u >= 102 && v >= 18 && v <= 62),
    +(u >= 80 && width <= 12),
    +(Math.abs(y - v) >= 32),
    +(x >= 102 && u < x && width < Math.abs(y - 40)),
    fwdPos,
    Math.atan2(dy, dx),
    Math.log1p(plen),
    fwdPos * plen,
  ];
}
function logisticScore(weights, intercept, p) {
  const v = passVector(p.x, p.y, p.u, p.v);
  const logOdds = v.reduce((acc, x, i) => acc + x * weights[i], intercept);
  return 1 / (1 + Math.exp(-logOdds));
}
function shotLikelihood(model, p) {
  return logisticScore(model.weights, model.intercept, p);
}
function completionLikelihood(model, p) {
  return logisticScore(model.completion.weights, model.completion.intercept, p);
}
function expectedShotLikelihood(model, p) {
  return completionLikelihood(model, p) * shotLikelihood(model, p);
}
function sideOf(t) {
  return t === "RMA" ? "BAR" : "RMA";
}
function mmss(seconds) {
  const time = Math.max(0, Math.floor(seconds));
  return [Math.floor(time / 60), time % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
function displayTime(seconds) {
  return (
    (seconds > 2847 ? "2H  " : "1H  ") +
    mmss(seconds > 2847 ? seconds - 147 : seconds)
  );
}
// Gate every calculation on action completion, not the start of the movement.
function stateAt(events, now, side, model, windowSeconds = 600) {
  const past = events.filter((e) => e.available <= now);
  const local = past.filter((e) => e.available > now - windowSeconds);
  function team(t) {
    const game = past.filter((e) => e.team === t);
    const recent = local.filter((e) => e.team === t);
    const entries = recent.filter((e) => e.entry);
    const lanes = [0, 0, 0];
    entries.forEach((e) => lanes[e.v < 32 ? 0 : e.v <= 48 ? 1 : 2]++);
    const ranked = recent
      .filter((e) => e.completed === 1)
      .map(({ idx, available, clock, name, receiver, x, y, u, v }) => {
        const p = { idx, available, clock, name, receiver, x, y, u, v };
        return { ...p, risk: shotLikelihood(model, p) };
      })
      .sort((a, b) => b.risk - a.risk);
    return {
      id: t,
      score: game.filter((e) => e.goal).length,
      reds: game.filter((e) => e.card === "Red Card").length,
      entries: entries.length,
      lanes,
      ranked,
      shots: recent.filter((e) => e.action === "Shot").length,
      xg: recent.reduce((v, e) => v + (e.xg || 0), 0),
      presses: recent.filter((e) => e.action === "Pressure").length,
      breaks: recent.filter((e) => e.action === "Bypass").length,
      high: ranked.filter((p) => p.risk >= 0.2).length,
    };
  }
  const home = team("RMA"),
    away = team("BAR");
  const [us, them] = side === "RMA" ? [home, away] : [away, home];
  return { home, away, us, them, now, windowSeconds };
}
// Transparent coaching heuristics. No outcome or future actions are model inputs.
function brief(state, late) {
  const { us, them } = state;
  const lead = us.score - them.score,
    down = us.reds > them.reds;
  const maxLane = Math.max(...them.lanes),
    lane = ["right", "centre", "left"][them.lanes.indexOf(maxLane)];
  const ideas = [];
  const add = (title, reason, call, cost, check) =>
    ideas.push({ title, reason, call, cost, check });
  if (down)
    add(
      "Keep cover behind the press",
      `You have ${11 - us.reds} players against ${11 - them.reds}. The opposition have taken ${them.shots} ${them.shots === 1 ? "shot" : "shots"} in this window.`,
      "Let the first defender slow the ball. Keep the second defender inside and hold the far full-back until midfield recovers.",
      "The opposition can recycle wide.",
      "Count central box entries conceded.",
    );
  if (them.breaks >= 2)
    add(
      "Stagger the first two defenders",
      `The opposition beat your press ${them.breaks} times in this window.`,
      "Ask the nearest midfielder to screen the inside pass. Press the next backwards touch instead of chasing the first forward run.",
      "Their centre-backs get more time on the ball.",
      "Count further bypasses of the first line.",
    );
  if (maxLane >= 2 && them.lanes.filter((n) => n === maxLane).length === 1)
    add(
      lane === "centre" ? "Screen the middle" : `Cover your ${lane} side`,
      `${maxLane} of ${them.entries} opposition entries ended ${lane === "centre" ? "centrally" : "on your " + lane}.`,
      lane === "centre"
        ? "Keep one midfielder between ball and goal. Force the next pass outside the box."
        : "Send the nearest winger back to support the full-back. Leave the holding midfielder free to cover a cutback.",
      "The switch to the opposite flank may be easier.",
      "Count repeat entries in that channel.",
    );
  if (them.high >= 2 || them.shots >= 3)
    add(
      "Deny the inside return",
      them.high >= 2
        ? `The model flagged ${them.high} completed opposition passes at 20% or above. They may belong to the same move.`
        : `The opposition took ${them.shots} shots in the window.`,
      "When the ball goes wide, the nearest midfielder should check the runner behind them before joining the challenge.",
      "Holding the middle may concede a cross.",
      "Count the next shots from inside the box.",
    );
  if (lead < 0)
    add(
      "Attack with a delayed runner",
      `You trail by ${-lead}. Your side made ${us.entries} box ${us.entries === 1 ? "entry" : "entries"} in this window.`,
      "Keep one winger wide. When the full-back steps out, release the runner behind and send the far midfielder to the edge of the box.",
      "A turnover can expose the ball-side channel.",
      "Count box entries ending in a shot.",
    );
  if (lead > 0 && late)
    add(
      "Protect the first pass out",
      `You lead by ${lead} late in the game.`,
      "Keep a forward available on the far side when defending. Use that outlet before committing a second runner.",
      "Fewer players attack the second ball.",
      "Check whether the opposition counter immediately after a clearance.",
    );
  if (us.shots === 0 && us.entries >= 2)
    add(
      "Find a second target",
      `${us.entries} entries and no shots in this window.`,
      "Make the near-post run first and hold a second runner at the penalty spot for the cutback.",
      "An extra runner leaves less midfield cover.",
      "Track whether the next two entries produce a shot.",
    );
  if (us.entries < 2 && state.now > 240)
    add(
      "Move the block before entering",
      `Just ${us.entries} attacking box ${us.entries === 1 ? "entry" : "entries"} in this window.`,
      "Draw pressure to one side. Switch through the holding player and attack the far side before the block shifts.",
      "A slow switch may let the defence reset.",
      "Check for a controlled entry after the next switch.",
    );
  if (us.entries >= 2)
    add(
      "Vary the final pass",
      `Your side made ${us.entries} box ${us.entries === 1 ? "entry" : "entries"} in this window.`,
      "Alternate the near-post run with a cutback. Leave one midfielder behind the attack to protect the return.",
      "A deeper midfielder gives you one fewer target.",
      "Compare shots and entries over the next five minutes.",
    );
  add(
    "Set the pressing trigger",
    "Watch how the opposition build before changing shape.",
    "Press together after a poor first touch or a pass back towards goal. Keep the holding midfielder goal-side.",
    "The opponent may build slowly without pressure.",
    "Track entries conceded and clean exits.",
  );
  add(
    "Hold the current shape",
    "Use the next few possessions to check the pattern.",
    "Keep the team compact and ask the bench to monitor the next two entries at each end.",
    "Delaying a change can let the same problem recur.",
    "Look for repeated entries from the same side.",
  );
  return ideas.slice(0, 3);
}
if (typeof module !== "undefined" && module.exports)
  module.exports = {
    passVector,
    shotLikelihood,
    completionLikelihood,
    expectedShotLikelihood,
    stateAt,
    brief,
    displayTime,
    mmss,
    intervention,
  };

// Split by log order as well as time. Two touches and a call can share a second.
// Once five minutes pass the comparison stays fixed, even as the clock advances.
function intervention(events, now) {
  const idx = events
    .map((e) => (e.available <= now ? e.action : null))
    .lastIndexOf("Instruction");
  if (idx < 0) return null;
  const call = events[idx],
    start = call.available;
  const before = events.slice(0, idx).filter((e) => e.available > start - 300);
  const after = events
    .slice(idx + 1)
    .filter((e) => e.available <= Math.min(now, start + 300));
  const count = (rows) => [
    rows.filter((e) => e.team === "BAR" && e.entry).length,
    rows.filter((e) => e.team === "BAR" && e.action === "Shot").length,
    rows.filter((e) => e.team === "RMA" && e.entry).length,
    rows.filter((e) => e.team === "RMA" && e.action === "Shot").length,
  ];
  return {
    call,
    before: count(before),
    after: count(after),
    elapsed: Math.min(300, now - start),
    prior: Math.min(300, start),
  };
}
