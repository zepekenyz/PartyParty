import test from "node:test";
import assert from "node:assert/strict";
import game, { points, deck } from "./server.js";
import { defaults, suits, valid } from "./rules.js";
test("108 cartes, valeurs et distribution privée", () => {
  const cards = deck();
  assert.equal(new Set(cards.map((x) => x.key)).size, 108);
  for (const suit of suits) {
    const set = cards.filter((x) => x.suit === suit);
    assert.equal(set.length, 25);
    assert.equal(set.filter((x) => x.value === "0").length, 1);
    assert.equal(
      set.reduce((n, c) => n + points(c), 0),
      210,
    );
  }
  assert.equal(cards.filter((c) => points(c) === 50).length, 8);
  assert.ok(!valid({ ...defaults, seconds: 1 }));
  const s = game.start(
    Array.from({ length: 8 }, (_, i) => ({ id: String(i) })),
    () => {},
  );
  try {
    const v = s.view;
    assert.ok(!v().hand && !v("late").hand);
    assert.ok(points(v().top) < 10);
    assert.equal(v("0").hand.length, 7);
    assert.ok(v("0").players.every((p) => !p.hand));
    assert.ok(!JSON.stringify(v("0")).includes(v("1").hand[0].key));
  } finally {
    s.stop();
  }
});
function setup(t, hands, opts = {}, extra = Array(40).fill("C9")) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const away = new Set();
  const cards = () =>
    [
      ...hands.flatMap((hand) => [
        ...hand,
        ...Array(7 - hand.length).fill("R5"),
      ]),
      "R1",
      ...extra,
    ].map((x, i) => ({
      key: String(i),
      suit: { R: "Rose", C: "Cyan", V: "Vert" }[x[0]],
      value: x.slice(1),
    }));
  const s = game.start(
    hands.map((_, i) => ({ id: String(i), name: "J" + i })),
    () => {},
    (id) => !away.has(id),
    { ...defaults, ...opts },
    cards,
  );
  const v = s.view,
    act = (id, type, other = {}) =>
      s.act(String(id), { step: v().step, type, ...other });
  const play = (i, key, more = {}) =>
    act(i, "playCard", { key: String(key), ...more });
  const tick = (n) => t.mock.timers.tick(n);
  return { s, v, act, play, tick, away };
}
test("Cumul homogène, pénalité et rejet des coups étrangers", (t) => {
  const { v, play } = setup(t, [["R+2"], ["C+2", "*+4"], []]);
  assert.ok(play(1, 7));
  assert.ok(play(0, 7));
  assert.equal(play(0, 0), undefined);
  assert.equal(v().debt, 2);
  assert.ok(play(1, 8, { suit: "Vert" }));
  play(1, 7);
  assert.equal(v("2").hand.length, 11);
  assert.equal(v().active, "0");
});
test("Joker +4, couleur obligatoire et cumul", (t) => {
  const { v, play } = setup(t, [["*+4"], ["*+4"], []]);
  assert.ok(play(0, 0));
  play(0, 0, { suit: "Rose" });
  play(1, 7, { suit: "Vert" });
  assert.equal(v().suit, "Vert");
  assert.equal(v().players[1].plus, 8);
  assert.equal(v("2").hand.length, 15);
});
test("Retour à deux, CARTON, première dénonciation en 4 secondes puis cri", (t) => {
  const { play, v, tick, act } = setup(t, [Array(7).fill("RRetour"), []], {}, [
    "RRetour",
    "RRetour",
  ]);
  for (let i = 0; i < 6; i++) assert.equal(play(0, i), undefined);
  assert.equal(v().phase, "call");
  assert.ok(act(1, "carton"));
  tick(2999);
  assert.equal(v().phase, "call");
  tick(1);
  assert.equal(v().remaining, 4000);
  assert.ok(act(0, "report"));
  assert.equal(act(1, "report"), undefined);
  assert.ok(act(1, "report"));
  assert.equal(v("0").hand.length, 3);
  play(0, 6);
  play(0, 15);
  act(0, "carton");
  assert.match(v().notice, /CARTON/);
  assert.equal(v().players[0].misses, 1);
});
test("Pioche multiple, seule la nouvelle carte peut partir, recyclage", (t) => {
  const { play, v, act } = setup(t, [[], []], { until: true }, ["R3", "C4"]);
  act(0, "draw");
  assert.equal(v("0").hand.length, 9);
  assert.ok(play(0, 0));
  assert.equal(play(0, 15), undefined);
  act(1, "draw");
  assert.ok(v("1").hand.some((x) => x.value === "1" && x.key !== "14"));
  assert.equal(v().top.key, "15");
});
test("Temps écoulé et absence conservent la main", (t) => {
  const { s, v, away, tick } = setup(t, [[], []]);
  tick(30000);
  assert.equal(v("0").hand.length, 8);
  away.add("1");
  s.disconnect("1");
  tick(1300);
  away.clear();
  assert.equal(v("1").hand.length, 8);
  assert.equal(v().active, "0");
});
test("Échange et transmission au suivant", (t) => {
  const { v, play } = setup(t, [["R7"], ["R0"], []], {
    swap: true,
    rotate: true,
  });
  assert.ok(play(0, 0, { target: "0" }));
  play(0, 0, { target: "2" });
  assert.equal(v("2").hand.length, 6);
  play(1, 7);
  assert.equal(v("0").hand.length, 6);
  assert.ok(v("1").hand.some((c) => c.key === "14"));
});
test("Points des adversaires, manche unique et fin", (t) => {
  const { play, v, act, s } = setup(
    t,
    [Array(7).fill("RPasse"), ["*Joker", "C+2"]],
    { goal: 0 },
  );
  for (let i = 0; i < 6; i++) play(0, i);
  act(0, "carton");
  play(0, 6);
  assert.equal(v().gain, 95);
  assert.equal(v().win, "0");
  assert.ok(s.finished);
});
test("Le score reste acquis entre les manches", (t) => {
  const { play, v, tick } = setup(t, [Array(7).fill("RPasse"), []]);
  for (let i = 0; i < 6; i++) play(0, i);
  tick(3000);
  tick(4000);
  play(0, 6);
  assert.equal(v().phase, "scores");
  tick(6500);
  assert.equal(v().players[0].score, 35);
  assert.equal(v().round, 2);
});

test("Sans cumul, +2 s’applique même si le suivant peut répondre", (t) => {
  const { play, v } = setup(t, [["R+2"], ["C+2"], []], { stack: false });
  play(0, 0);
  assert.equal(v("1").hand.length, 9);
  assert.equal(v().active, "2");
});
test("Une pioche normale n’autorise pas de deuxième pioche et le délai ne double pas la première", (t) => {
  const { act, v, tick } = setup(t, [[], []], {}, ["R9", "R8"]);
  act(0, "draw");
  assert.ok(v("0").drawn);
  tick(30000);
  assert.equal(v("0").hand.length, 8);
  assert.equal(v().active, "1");
  act(1, "draw");
  act(1, "draw");
  assert.equal(v("1").hand.length, 8);
  assert.equal(v().active, "0");
});
