// No client bundler or external test packages required.
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { Script } = require("node:vm");
const {
  stateAt,
  brief,
  displayTime,
  passVector,
  shotLikelihood,
  completionLikelihood,
  expectedShotLikelihood,
  intervention,
} = require("../src/engine.js");
const feed = require("../data/match.json");
const model = require("../data/model.json");
const fixtures = require("../data/cohort.json");
const refs = require("./parity.json");
const unpack = ({ columns, data }) =>
  data.map((row) => Object.fromEntries(columns.map((k, i) => [k, row[i]])));
const events = unpack(feed.events);
const at = (second, side = "RMA", w = 600) =>
  stateAt(events, second, side, model, w);

test("Fixture joins, shot samples and player totals match the report", () => {
  assert.equal(events.length, 3667);
  assert.equal(new Set(events.map((e) => e.idx)).size, 3667);
  assert.equal(feed.players.data.length, 26);
  assert.equal(feed.snap.data.length, 438);
  assert.equal(events.filter((e) => e.action === "Shot").length, 38);
  assert.equal(events.filter((e) => e.completed).length, 871);
  assert.equal(events.filter((e) => e.action === "Pass").length, 1025);
  assert.deepEqual(
    events.filter((e) => e.goal).map((e) => e.name),
    ["Casemiro", "Messi", "Rakitić", "James", "Messi"],
  );
  for (const p of unpack(feed.players)) {
    const own = events.filter((e) => e.team === p.team && e.name === p.name);
    assert.equal(p.shots, own.filter((e) => e.action === "Shot").length);
    assert.equal(p.goals, own.filter((e) => e.goal).length);
  }
});
test("Train and test contain disjoint earlier fixtures", () => {
  const ids = [...model.trainGames, ...model.testGames];
  assert.deepEqual(
    ids,
    fixtures.map((f) => f.id),
  );
  assert.equal(new Set(ids).size, 120);
  assert.ok(!ids.includes(267569));
  assert.ok(
    fixtures.every(
      (f, i) => f.date < "2017-04-23" && (!i || f.date >= fixtures[i - 1].date),
    ),
  );
  assert.equal(model.trainGames.length, 80);
  assert.equal(model.testGames.length, 40);
  assert.equal(model.trainN, 58003);
  assert.equal(model.test.n, 33079);
  assert.equal(model.completion.trainN, 76420);
  assert.equal(model.completion.test.n, 40697);
  assert.equal(
    model.calibration.reduce((sum, b) => sum + b.count, 0),
    model.test.n,
  );
  assert.equal(
    model.completion.calibration.reduce((sum, b) => sum + b.count, 0),
    model.completion.test.n,
  );
  assert.equal(
    model.alert.count,
    model.calibration
      .filter((b) => b.lo >= model.alert.threshold)
      .reduce((s, b) => s + b.count, 0),
  );
  assert.equal(model.alert.precision, model.alert.hits / model.alert.count);
});
test("JavaScript probabilities reproduce eight scikit-learn references for both models", () => {
  assert.equal(refs.length, 8);
  for (const [[x, y, u, v], expectedShot, expectedComp] of refs) {
    assert.equal(passVector(x, y, u, v).length, model.features.length);
    const shot = shotLikelihood(model, { x, y, u, v });
    const comp = completionLikelihood(model, { x, y, u, v });
    assert.ok(Math.abs(shot - expectedShot) < 1e-10);
    assert.ok(Math.abs(comp - expectedComp) < 1e-10);
    assert.ok(
      Math.abs(expectedShotLikelihood(model, { x, y, u, v }) - shot * comp) <
        1e-12,
    );
  }
});
test("All fixture passes produce finite probabilities invariant to a left-right flank mirror", () => {
  for (const pass of events.filter((e) => e.completed)) {
    const mirror = { ...pass, y: 80 - pass.y, v: 80 - pass.v };
    for (const fn of [shotLikelihood, completionLikelihood]) {
      const a = fn(model, pass);
      const b = fn(model, mirror);
      assert.ok(a > 0 && a < 1);
      assert.ok(Math.abs(a - b) < 1e-10);
    }
  }
});
test("Goals and dismissal appear only after the action completes", () => {
  for (const event of events.filter((e) => e.goal || e.card === "Red Card")) {
    const key = event.goal ? "score" : "reds";
    const justBefore = at(event.available - 0.0001, event.team).us[key];
    assert.equal(at(event.available, event.team).us[key], justBefore + 1);
  }
  assert.equal(at(5247).us.score, 1);
  assert.equal(at(5248).us.score, 2);
  assert.equal(at(5654).them.score, 2);
  assert.equal(at(5655).them.score, 3);
});
test("Half boundaries are distinct even when the football clock repeats", () => {
  assert.equal(displayTime(2847).trim(), "1H  47:27");
  assert.equal(displayTime(2848).trim(), "2H  45:01");
  assert.equal(displayTime(5248).trim(), "2H  85:01");
  assert.equal(at(2847).home.score, 1);
  assert.equal(at(2847).away.score, 1);
});
test("Appending or removing later events cannot affect the current coaching brief", () => {
  for (const now of [0, 1820, 2848, 4755, 5248, 5654]) {
    const history = events.filter((e) => e.available <= now);
    const injected = [
      ...history,
      {
        team: "BAR",
        goal: 1,
        card: "Red Card",
        entry: 1,
        available: now + 0.1,
      },
    ];
    const state = at(now);
    assert.deepEqual(state, stateAt(history, now, "RMA", model));
    assert.deepEqual(state, stateAt(injected, now, "RMA", model));
    assert.ok(
      state.us.ranked.every((p) => !("key_pass" in p) && p.available <= now),
    );
  }
});
test("Switching perspective preserves the scoreboard and flips the brief", () => {
  const a = at(5248),
    b = at(5248, "BAR");
  assert.deepEqual(a.us, b.them);
  assert.deepEqual(a.home, b.home);
  assert.deepEqual(
    [a.us.shots, a.them.shots, a.us.entries, a.them.entries],
    [3, 2, 3, 2],
  );
  assert.deepEqual([a.us.high, a.them.high], [2, 4]);
  assert.equal(brief(a, true)[0].title, "Keep cover behind the press");
  assert.notEqual(brief(b, true)[0].title, brief(a, true)[0].title);
  assert.equal(a.us.ranked[0].receiver, "James");
});
test("Lookback trims local events but retains score and cards", () => {
  const s = at(5719, "RMA", 15);
  assert.deepEqual([s.us.score, s.them.score, s.us.reds], [2, 3, 1]);
  assert.equal(s.us.shots + s.them.shots, 0);
  assert.equal(at(0).us.ranked.length, 0);
});
test("Repeated attacks on their left trigger cover on our right", () => {
  const entries = [1, 2].map((available) => ({
    team: "BAR",
    available,
    entry: 1,
    v: 24,
  }));
  assert.equal(
    brief(stateAt(entries, 12, "RMA", model), false)[0].title,
    "Cover your right side",
  );
  const press = entries.map((e) => ({ ...e, entry: 0, action: "Bypass" }));
  assert.equal(
    brief(stateAt(press, 15, "RMA", model), false)[0].title,
    "Stagger the first two defenders",
  );
});
test("Instruction review handles same-second actions and freezes after five minutes", () => {
  const tags = [
    [0, "BAR", "Shot"],
    [60, "BAR", "Shot"],
    [360, "BAR", "Entry"],
    [360, "RMA", "Instruction"],
    [360, "RMA", "Shot"],
    [660, "BAR", "Shot"],
    [661, "RMA", "Shot"],
    [800, "RMA", "Instruction"],
  ].map(([available, team, action]) => ({
    team,
    available,
    action,
    entry: +(action === "Entry"),
  }));
  assert.equal(intervention(tags, 350), null);
  assert.deepEqual(intervention(tags, 360).before, [1, 0, 0, 0]);
  assert.deepEqual(intervention(tags, 360).after, [0, 0, 0, 1]);
  assert.deepEqual(intervention(tags, 690).after, [0, 1, 0, 1]);
  assert.equal(intervention(tags, 690).elapsed, 300);
  assert.equal(intervention(tags, 803).elapsed, 3);
});
test("Built HTML is self-contained, parses, and includes the original PDF", () => {
  const root = join(__dirname, "..");
  const html = readFileSync(join(root, "dist/index.html"), "utf8");
  assert.ok(!html.includes("/*APP*/") && !html.includes("@@PDF@@"));
  assert.ok(html.includes('"contextHgbt"') && html.includes('"framesOver22Candidates"'));
  assert.doesNotMatch(html, /<(?:script|img)[^>]*src="https?:/i);
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new Script(script));
  const pdf = Buffer.from(script.match(/const pdf="([^"]+)";/)[1], "base64");
  assert.deepEqual(
    pdf,
    readFileSync(join(root, "assets/Post_Match_Report.pdf")),
  );
});
