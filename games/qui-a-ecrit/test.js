import test from "node:test";
import assert from "node:assert/strict";
import game from "./server.js";
import { themes } from "./rules.js";
import bank from "./questions.json" with { type: "json" };
function setup(t, size = 3) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const ids = Array.from({ length: size }, (_, i) =>
    String.fromCharCode(97 + i),
  );
  const session = game.start(
    ids.map((id) => ({ id, name: id })),
    () => {},
  );
  const view = session.view;
  const act = (id, type, extra = {}) =>
    session.act(id, { type, step: view().step, ...extra });
  const answer = (id, text) => act(id, "answer", { text });
  const vote = (id, target) => act(id, "vote", { target });
  const next = () => t.mock.timers.tick(view().remaining);
  return { ids, session, view, act, answer, vote, next };
}
test("120 questions distinctes en quatre thèmes et seuil de joueurs", () => {
  assert.equal(bank.length, 120);
  assert.equal(new Set(bank.map((q) => q.question)).size, 120);
  for (const theme of Object.keys(themes))
    assert.ok(bank.filter((q) => q.categorie === theme).length >= 20);
  assert.ok(bank.every((q) => themes[q.categorie] && q.question.trim()));
  assert.throws(() => game.start([{}, {}], () => {}));
  assert.throws(() => game.start(Array(9).fill({}), () => {}));
});
test("Quatre manches anonymes, doublons, coups montés, finale et prix du public", (t) => {
  const { ids, view, act, answer, vote, next, session } = setup(t);
  const questions = new Set();
  const allKeys = new Set();
  for (let n = 1; n <= 4; n++) {
    const start = view();
    questions.add(start.question);
    assert.equal(start.remaining, 60000);
    assert.ok(answer("a", "  "));
    assert.ok(answer("a", "x".repeat(61)));
    assert.ok(answer("late", "Interdit"));
    for (const id of ids) {
      assert.equal(answer(id, "Même texte"), undefined);
      assert.ok(answer(id, "Autre"));
    }
    const seen = new Set();
    for (let i = 0; i < 3; i++) {
      const m = view();
      assert.equal(m.remaining, 20000);
      assert.equal(m.phase, "guess");
      assert.equal(m.receipt, undefined);
      assert.equal(m.answered, undefined);
      assert.equal(m.entry.text, "Même texte");
      assert.ok(!allKeys.has(m.entry.key));
      allKeys.add(m.entry.key);
      const owners = ids.filter((id) => view(id).receipt === m.entry.key);
      assert.equal(owners.length, 1);
      const [author] = owners;
      seen.add(author);
      const [x, y] = ids.filter((id) => id !== author);
      for (const id of [undefined, null, "late", ...ids]) {
        assert.ok(!JSON.stringify(view(id)).includes('"author"'));
        assert.equal(view(id).ballots, undefined);
      }
      assert.equal(view(author).receipt, view(author).receipt);
      assert.ok(vote(author, author));
      assert.ok(vote("late", x));
      assert.ok(act(x, "vote", { step: start.step, target: y }));
      assert.equal(vote(author, x), undefined);
      assert.ok(vote(author, y));
      assert.equal(vote(x, author), undefined);
      assert.equal(vote(y, x), undefined);
      assert.equal(view().phase, "ballots");
      assert.equal(view().author, undefined);
      assert.deepEqual(view().players, m.players);
      next();
      const r = view();
      assert.equal(r.author, author);
      assert.equal(r.frame, true);
      for (const p of r.players) {
        const gain = p.gain - m.players.find((old) => old.id === p.id).gain;
        assert.equal(
          gain,
          (p.id === author ? 800 : p.id === x ? 500 : 0) * (n === 4 ? 2 : 1),
        );
      }
      next();
    }
    assert.equal(seen.size, 3);
    assert.equal(view().phase, "scores");
    assert.equal(
      view().players.reduce((total, p) => total + p.gain, 0),
      3900 * (n === 4 ? 2 : 1),
    );
    next();
  }
  assert.equal(questions.size, 4);
  assert.equal(view().phase, "favorite");
  const total = view().players.reduce((s, p) => s + p.total, 0);
  assert.equal(total, 19500);
  const choice = view("a").choices.find((x) => x.author === "b");
  assert.equal(view("a").choices.length, 8);
  assert.equal(view("late").choices, undefined);
  assert.ok(act("b", "favorite", { key: choice.key }));
  assert.equal(act("a", "favorite", { key: choice.key }), undefined);
  assert.ok(act("a", "favorite", { key: choice.key }));
  act("c", "favorite", { key: choice.key });
  act("b", "favorite", { key: view("b").choices[0].key });
  assert.equal(view().winner.key, choice.key);
  next();
  assert.ok(session.finished);
  assert.equal(
    view().players.reduce((s, p) => s + p.total, 0),
    total,
  );
});
test("Les absents à la rédaction votent, égalité sans bonus, abstentions sans points", (t) => {
  const { view, answer, vote, next } = setup(t, 8);
  answer("a", "Réponse unique");
  next();
  assert.equal(view().phase, "guess");
  assert.equal(view("b").receipt, undefined);
  vote("a", "b");
  vote("b", "a");
  vote("c", "d");
  next();
  next();
  assert.equal(view().frame, false);
  assert.deepEqual(
    view().players.map((p) => p.gain),
    [300, 500, 0, 0, 0, 0, 0, 0],
  );
  next();
  next();
  for (let n = 2; n <= 4; n++) {
    next();
    next();
  }
  assert.equal(view().phase, "favorite");
  assert.deepEqual(view("a").choices, []);
  next();
  assert.equal(view().phase, "end");
});
test("Aucune saisie, fin sans blocage", (t) => {
  const { next, session } = setup(t);
  for (let n = 0; n < 4; n++) {
    next();
    next();
  }
  assert.ok(session.finished);
});
