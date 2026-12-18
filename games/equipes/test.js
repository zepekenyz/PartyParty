import test from "node:test";
import assert from "node:assert/strict";
import chrono from "../chrono-folie/server.js";
import codes from "../codes-secrets/server.js";
import cards from "../chrono-folie/cartes.json" with { type: "json" };
import bank from "../codes-secrets/mots.json" with { type: "json" };
import {
  categories,
  create,
  configuration,
  prepare,
  settings,
  member,
  clean,
} from "./server.js";
test("Deux banques françaises complètes et distinctes", () => {
  assert.equal(new Set(bank.map((x) => clean(x.mot))).size, 400);
  assert.ok(
    bank.every(
      (x) => x.categorie === "famille" && x.mot.split(" ").length <= 2,
    ),
  );
  for (const cat of categories)
    assert.ok(
      new Set(cards.filter((x) => x.categorie === cat).map((x) => clean(x.mot)))
        .size >= 80,
    );
});
function setup(t, mod, n = 6, opts = {}) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const roster = Array.from({ length: n }, (_, i) => ({
    id: "j" + i,
    name: "J" + i,
  }));
  const ids = roster.map((x) => x.id),
    absent = new Set();
  const cfg = Object.assign(
    create(mod === chrono ? "chrono-folie" : "codes-secrets", ids),
    opts,
  );
  const start = () =>
    mod.start(
      roster,
      () => {},
      (id) => !absent.has(id),
      cfg,
    );
  const s = start(),
    v = s.view;
  const act = (id, type, extra = {}, host = false) =>
    s.act(id, { type, step: v().step, ...extra }, host);
  const tick = (ms = v().remaining) => t.mock.timers.tick(ms);
  const leave = (id) => {
    absent.add(id);
    s.disconnect(id);
  };
  const join = (id) => {
    absent.delete(id);
    s.connect({ id, name: id });
  };
  return { act, v, tick, s, leave, join, ids, cfg, start };
}
test("Équipes, contrôle hôte et protection des contributions", () => {
  const ids = Array.from({ length: 12 }, (_, i) => String(i));
  const s = create("chrono-folie", ids);
  const change = (key, value, host = true, index = 0) =>
    configuration(s, { key, value, index }, "0", host, ids);
  assert.ok(change("balance", 4, false));
  change("balance", 4);
  assert.ok(s.teams.every((x) => x.ids.length === 3));
  change("personal", true);
  change("custom", ["Secrets"], false);
  assert.deepEqual(settings(s, "1").mine, []);
  assert.ok(!JSON.stringify(settings(s, "1")).includes("Secrets"));
  for (const x of [...s.teams[0].ids]) change("move", x, true, 1);
  assert.ok(!prepare(s, ids, false, false));
});
test("Chrono · trois manches, cartes communes, score, arrivées et secrets", (t) => {
  const { v, tick, act, cfg, join } = setup(t, chrono, 6, {
    size: 30,
    personal: true,
    custom: { j0: ["Carte privée"] },
  });
  tick();
  join("nouveau");
  assert.equal(v("nouveau").word, undefined);
  const decks = [];
  for (let round = 1; round <= 3; round++) {
    const words = [];
    const { team, speaker } = v();
    if (round > 1) assert.notEqual(member(cfg.teams, "nouveau"), -1);
    const mate = cfg.teams[team].ids.find((x) => x !== speaker);
    const other = cfg.teams[1 - team].ids[0];
    assert.equal(v(mate).word, undefined);
    assert.equal(v().word, undefined);
    assert.equal(v(other).word, v(speaker).word);
    assert.ok(act(mate, "found"));
    if (round === 1) assert.ok(act(speaker, "passWord"));
    else assert.equal(act(speaker, "passWord"), undefined);
    for (let i = 0; i < 30; i++) {
      tick(50);
      words.push(v(speaker).word);
      assert.equal(act(speaker, "found"), undefined);
    }
    assert.equal(v().recap.length, 30);
    decks.push(words.sort());
    tick();
    tick();
    if (round < 3) tick();
  }
  assert.deepEqual(decks[0], decks[1]);
  assert.deepEqual(decks[0], decks[2]);
  assert.ok(decks[0].includes("Carte privée"));
  assert.equal(v().phase, "end");
  assert.equal(
    v().teams.reduce((s, x) => s + x.score, 0),
    90,
  );
});
test("Chrono · pause, arbitrage et rotation après absence", (t) => {
  const { v, tick, act, leave, join } = setup(t, chrono);
  tick();
  const { team, speaker } = v(),
    opponent = v().teams[1 - team].ids[0];
  tick(3000);
  leave(speaker);
  assert.equal(v().remaining, 10000);
  tick(1000);
  join(speaker);
  assert.equal(v().remaining, 27000);
  act(opponent, "fault");
  act(speaker, "contest");
  assert.ok(act(opponent, "judge", { credit: true }));
  act(opponent, "judge", { credit: true }, true);
  assert.equal(v().count, 1);
  leave(speaker);
  tick();
  tick();
  assert.equal(v().team, team);
  assert.notEqual(v().speaker, speaker);
  tick();
  tick();
  assert.notEqual(v().team, team);
});
function spyGame(t, n, opts) {
  const g = setup(t, codes, n, opts);
  const { act, v } = g;
  const spy = () => v().spies[v().team];
  const index = (type) =>
    v(spy()).grid.findIndex((x) => x.type === type && !x.shown);
  const hint = (number = 1) =>
    act(spy(), "hint", { text: "Xylophoniste", number });
  const reveal = (i) => {
    for (const id of v().agents.slice(0, Math.floor(v().agents.length / 2) + 1))
      assert.equal(act(id, "propose", { i }), undefined);
  };
  return { ...g, spy, index, hint, reveal };
}
test("Codes · grille privée, indices, majorité dynamique et bombe", (t) => {
  const { v, act, spy, hint, index, leave, join, reveal } = spyGame(t, 6);
  const { agents, team } = v();
  assert.ok(v().grid.every((x) => x.type === undefined));
  assert.ok(v(agents[0]).grid.every((x) => x.type === undefined));
  for (const [i, n] of [
    [team, 9],
    [1 - team, 8],
    [2, 7],
    [3, 1],
  ])
    assert.equal(v(spy()).grid.filter((x) => x.type === i).length, n);
  for (const text of ["deux mots", "a" + clean(v().grid[0].word)])
    assert.ok(act(spy(), "hint", { text, number: 1 }));
  assert.equal(hint(0), undefined);
  const i = index(team);
  act(agents[0], "propose", { i });
  assert.ok(!v().grid[i].shown);
  leave(agents[1]);
  assert.ok(v().grid[i].shown);
  join(agents[1]);
  join("nouveau");
  assert.ok(v("nouveau").grid.some((x) => x.type === undefined));
  reveal(index(3));
  assert.equal(v().win, 1 - team);
  assert.ok(v().grid.every((x) => x.type !== undefined));
});
test("Codes · fin de tour, limite, neutre, adversaire et victoire", (t) => {
  const { v, hint, index, reveal, act } = spyGame(t, 6);
  hint();
  const team = v().team;
  reveal(index(team));
  assert.equal(v().allowed, 1);
  reveal(index(team));
  assert.equal(v().team, 1 - team);
  hint();
  reveal(index(2));
  assert.equal(v().team, team);
  hint();
  reveal(index(1 - team));
  assert.equal(v().teams[1 - team].score, 7);
  hint();
  for (const id of v().agents) act(id, "endTurn");
  assert.equal(v().team, team);
  hint("∞");
  while (v().phase === "guess") reveal(index(team));
  assert.equal(v().win, team);
});
test("Codes · maintien, minuterie, pause et remplacement", (t) => {
  const { v, hint, index, act, tick, leave, join, spy, start, s } = spyGame(
    t,
    8,
    { timer: true, manual: true },
  );
  assert.equal(v().remaining, 90000);
  tick();
  hint();
  const agent = v().agents[0],
    i = index(v().team);
  act(agent, "propose", { i });
  act(agent, "hold");
  assert.ok(act(agent, "confirm"));
  act(agent, "hold");
  tick(800);
  act(agent, "confirm");
  assert.ok(v().grid[i].shown);
  const id = spy();
  leave(id);
  tick(4000);
  join(id);
  assert.equal(v().remaining, 119200);
  leave(id);
  tick();
  assert.equal(v().phase, "replace");
  act(agent, "replaceSpy", { target: agent }, true);
  join(id);
  assert.equal(spy(), agent);
  assert.ok(v(id).grid.some((x) => x.type === undefined));
  assert.ok(!v().agents.includes(id));
  const old = v().spies;
  s.stop();
  assert.ok(
    start()
      .view()
      .spies.every((x) => !old.includes(x)),
  );
});
