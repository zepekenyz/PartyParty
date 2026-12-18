import test from "node:test";

test("Une sorcière éliminée ne reçoit plus la cible nocturne", (t) => {
  const { v, go, act, ids } = setup(t, 5, { ghosts: false });
  const [wolf] = ids("wolf");
  const [witch] = ids("witch");
  const [target] = ids("villager");
  go("wolf");
  act(wolf, witch);
  go("dawn");
  assert.ok(v(witch).players.find((p) => p.id === witch).dead);
  go("wolf");
  act(wolf, target);
  go("witch");
  assert.equal(v(witch).potions, undefined);
  assert.equal(v().potions, undefined);
  assert.ok(act(witch, null, { type: "save" }));
  go("dawn");
  assert.equal(v().fallen[0].id, target);
});
import assert from "node:assert/strict";
import village, { winner } from "./server.js";
import { deck, defaults } from "./rules.js";
function setup(t, n = 9, overrides = {}) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const players = Array.from({ length: n }, (_, i) => ({
    id: String(i),
    name: "J" + i,
  }));
  const offline = new Set();
  const s = village.start(
    players,
    () => {},
    (id) => !offline.has(id),
    { ...defaults, ...overrides },
  );
  const v = s.view;
  const ids = (role) =>
    players.filter((x) => v(x.id).role === role).map((x) => x.id);
  function go(phase) {
    for (let i = 0; i < 20 && v().phase !== phase; i++)
      t.mock.timers.tick(v().remaining);
    assert.equal(v().phase, phase);
  }
  function act(id, target, params = {}, host = false) {
    return s.act(id, { type: "pick", target, step: v().step, ...params }, host);
  }
  return { ids, v, act, go, offline };
}
test("Répartition et priorité des amoureux", () => {
  for (let n = 5; n <= 12; n++) {
    const d = deck(n);
    assert.equal(d.length, n);
    assert.equal(
      d.filter((x) => x === "wolf").length,
      n >= 9 ? 3 : n >= 7 ? 2 : 1,
    );
  }
  const pair = [
    { id: "1", role: "wolf" },
    { id: "2", role: "seer" },
  ];
  assert.equal(winner(pair, ["1", "2"]), "Les amoureux");
  assert.equal(winner(pair, []), "Les loups");
  assert.equal(winner(pair.slice(1), []), "Le village");
});
test("Confidentialité, tâches, potions, tir et chagrin", (t) => {
  const { ids, v, go, act } = setup(t);
  const [wolf, w2] = ids("wolf"),
    [seer] = ids("seer"),
    [hunter] = ids("hunter"),
    [witch] = ids("witch"),
    [a, b] = ids("villager");
  for (const p of v().players) {
    assert.equal(p.role, undefined);
    assert.ok(v(p.id).role);
    assert.ok(v(p.id).players.every((x) => !x.role));
  }
  go("cupid");
  assert.equal(act(ids("cupid")[0], hunter, { other: a }), undefined);
  assert.equal(v(a).partner, "J" + hunter);
  go("seer");
  assert.equal(act(seer, wolf), undefined);
  assert.equal(v(seer).vision.role, "wolf");
  assert.ok(!v(a).vision);
  go("wolf");
  assert.equal(act(a, b), undefined);
  assert.ok(act(wolf, w2));
  assert.ok(act(b, null, { type: "chat", text: "faux" }));
  assert.equal(act(wolf, null, { type: "chat", text: "salut" }), undefined);
  assert.equal(v(w2).chat.length, 1);
  assert.ok(!v().chat && !v(a).chat);
  assert.equal(act(wolf, b), undefined);
  go("witch");
  assert.equal(v(witch).potions.victim, b);
  assert.ok(!v().potions);
  assert.equal(act(witch, hunter, { type: "brew", save: true }), undefined);
  assert.ok(act(witch, b, { type: "brew", save: true }));
  go("dawn");
  assert.deepEqual(
    v().fallen.map((x) => x.id),
    [hunter, a],
  );
  assert.ok(v(a).players.every((x) => x.role));
  assert.ok(!v().players.find((x) => x.id === b).role);
  go("hunter");
  assert.ok(act(a, wolf));
  assert.equal(act(hunter, wolf), undefined);
  go("debate");
  assert.ok(act(a, b));
  assert.equal(act(a, b, { type: "skip" }, true), undefined);
  assert.equal(v().phase, "vote");
  assert.ok(act(wolf, b));
});
test("Aucune action forcée, durées fixes, deux égalités puis nuit suivante", (t) => {
  const { v, go, act, offline } = setup(t, 5, {
    custom: true,
    witch: false,
    seer: false,
    night: 15,
    day: 5,
  });
  for (const phase of ["cupid", "seer", "wolf", "witch"]) {
    go(phase);
    assert.equal(v().remaining, 15000);
  }
  go("debate");
  assert.equal(v().remaining, 300000);
  go("vote");
  offline.add("4");
  assert.ok(act("4", "1"));
  assert.equal(act("0", "1"), undefined);
  act("1", "0");
  assert.ok(!v().ballots);
  go("ballots");
  assert.equal(v().ballots.length, 2);
  go("vote");
  assert.equal(v().targets.length, 2);
  assert.ok(act("1", "2"));
  act("1", "0");
  act("0", "1");
  go("verdict");
  assert.equal(v().fallen.length, 0);
  go("dusk");
  assert.equal(v().night, 2);
});
test("Vote décisif, rôles des morts masqués et fin complète", (t) => {
  const { v, go, act, ids } = setup(t, 5, { ghosts: false });
  const [wolf] = ids("wolf");
  go("vote");
  act(ids("seer")[0], wolf);
  go("verdict");
  assert.equal(v(wolf).players.filter((x) => x.role).length, 1);
  go("end");
  assert.equal(v().camp, "Le village");
  assert.ok(v().players.every((x) => x.role));
  assert.ok(v().history.length);
});

test("La potion de vie est conservée après reconnexion et ne peut pas être réutilisée", (t) => {
  const { v, go, act, ids, offline } = setup(t, 5);
  const [wolf] = ids("wolf"),
    [witch] = ids("witch"),
    [a] = ids("villager");
  go("wolf");
  act(wolf, a);
  go("witch");
  assert.equal(act(witch, null, { type: "save" }), undefined);
  offline.add(witch);
  offline.delete(witch);
  assert.equal(v(witch).potions.saved, true);
  assert.ok(act(witch, null, { type: "save" }));
  go("dawn");
  assert.equal(v().fallen.length, 0);
  go("wolf");
  act(wolf, a);
  go("witch");
  assert.equal(v(witch).potions.life, false);
  assert.ok(act(witch, null, { type: "save" }));
  go("dawn");
  assert.equal(v().fallen[0].id, a);
});
