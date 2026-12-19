import test from "node:test";
import assert from "node:assert/strict";
import game, { sameWord } from "./server.js";
import bank from "./mots.json" with { type: "json" };
const ids = ["a", "b", "c"];
function setup(t, size = 3) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const offline = new Set();
  const session = game.start(
    Array.from({ length: size }, (_, i) => ({
      id: String.fromCharCode(97 + i),
    })),
    () => {},
    (id) => !offline.has(id),
  );
  const view = session.view;
  const act = (id, type, extra = {}, host = false) =>
    session.act(id, { type, step: view().step, ...extra }, host);
  const tick = (ms) => t.mock.timers.tick(ms);
  const next = () => tick(view().remaining);
  const roles = () => {
    const spy = ids.find(
      (i) => ids.filter((j) => view(i).word === view(j).word).length === 1,
    );
    const [x, y] = ids.filter((i) => i !== spy);
    return { spy, x, y, common: view(x).word, other: view(spy).word };
  };
  return { session, offline, view, act, tick, next, roles };
}
test("Banque de 60 paires et variantes", () => {
  assert.equal(bank.length, 60);
  assert.equal(
    new Set(bank.map((p) => [p.mot, p.motImposteur].sort().join("/"))).size,
    60,
  );
  assert.equal(new Set(bank.map((p) => p.categorie)).size, 6);
  for (const p of bank) assert.ok(!sameWord(p.mot, p.motImposteur));
  for (const [a, b] of [
    ["HÉLICOPTÈRES", "hélicoptère"],
    ["cheval", "chevaux"],
    ["châteaux", "CHATEAU"],
    ["BIJOUX", "bijou"],
  ])
    assert.ok(sameWord(a, b));
  assert.throws(() => game.start([{ id: "a" }, { id: "b" }], () => {}));
});
test("Cinq manches, confidentialité, rotation, points et départage", (t) => {
  const { session, view, act, next, roles } = setup(t);
  const spies = [],
    pairs = new Set();
  for (const outcome of ["tie", "miss", "caught", "steal", "timeout"]) {
    const { spy, x, y, common, other } = roles();
    spies.push(spy);
    pairs.add([common, other].sort().join());
    assert.ok(spy);
    assert.equal(view().remaining, 8000);
    assert.equal(view().word, undefined);
    assert.equal(view("late").word, undefined);
    assert.deepEqual(Object.keys(view(spy)), Object.keys(view(x)));
    assert.ok(!JSON.stringify(view(spy)).includes(common));
    assert.ok(!JSON.stringify(view(x)).includes(other));
    next();
    for (let n = 1; n <= 2; n++) {
      const seen = new Set();
      for (let i = 0; i < 3; i++) {
        const { lap, active, remaining } = view();
        assert.equal(lap, n);
        assert.equal(remaining, 20000);
        seen.add(active);
        assert.ok(act(active, "clue", { text: "deux mots" }));
        assert.ok(act(active, "clue", { text: "a".repeat(21) }));
        assert.ok(
          act(active, "clue", { text: "pre" + view(active).word + "fin" }),
        );
        assert.ok(act("late", "clue", { text: "petit" }));
        assert.equal(act(active, "clue", { text: "lumière" }), undefined);
      }
      assert.equal(seen.size, 3);
    }
    assert.equal(view().remaining, 60000);
    assert.ok(act(x, "skip"));
    assert.equal(act(x, "skip", {}, true), undefined);
    assert.equal(view().remaining, 30000);
    assert.ok(act(x, "vote", { target: x }));
    act(x, "vote", { target: spy });
    assert.ok(act(x, "vote", { target: y }));
    assert.equal(view().ballots, undefined);
    act(spy, "vote", { target: outcome === "tie" ? y : x });
    act(y, "vote", { target: ["tie", "miss"].includes(outcome) ? x : spy });
    assert.equal(view().ballots.length, 3);
    assert.equal(view(x).ballots, undefined);
    next();
    assert.equal(view().phase, "verdict");
    next();
    if (view().phase === "guess") {
      assert.equal(view().remaining, 20000);
      assert.ok(view(spy).prompt);
      assert.ok(!view(x).prompt);
      assert.ok(act(x, "guess", { text: common }));
      if (outcome === "timeout") next();
      else
        act(spy, "guess", {
          text: outcome === "steal" ? common.toUpperCase() : "Faux",
        });
    }
    const r = view().result;
    assert.ok(r);
    assert.equal(r.spy, spy);
    assert.equal(r.common, common);
    assert.equal(r.tie, outcome === "tie");
    assert.equal(r.stolen, outcome === "steal");
    assert.equal(view(spy).result, undefined);
    assert.equal(view(spy).traitor, true);
    assert.equal(view(x).traitor, false);
    const gain = (id) => view().players.find((p) => p.id === id).gain;
    assert.deepEqual(
      [gain(spy), gain(x), gain(y)],
      outcome === "steal"
        ? [1000, 500, 500]
        : r.caught
          ? [0, 1000, 1000]
          : [1500, 500, 0],
    );
    next();
    next();
  }
  assert.equal(pairs.size, 5);
  assert.equal(new Set(spies.slice(0, 3)).size, 3);
  assert.ok(spies.every((id, i) => id !== spies[i - 1]));
  assert.ok(session.finished);
});
test("Huit joueurs, reconnexion, délais et abstention générale", (t) => {
  const { session, view, act, offline, next, tick } = setup(t, 8);
  const original = view("a").word;
  next();
  const { active, step } = view();
  offline.add(active);
  session.disconnect(active);
  assert.notEqual(view().active, active);
  offline.delete(active);
  assert.equal(view("a").word, original);
  assert.ok(act(view().active, "clue", { step, text: "ancien" }));
  tick(19999);
  assert.equal(view().phase, "clue");
  tick(1);
  for (let i = 0; i < 14; i++) next();
  assert.equal(view().phase, "debate");
  next();
  assert.equal(view().phase, "vote");
  next();
  next();
  next();
  assert.ok(view().result.tie);
  assert.equal(
    view().players.reduce((s, p) => s + p.gain, 0),
    1500,
  );
  session.stop();
});
