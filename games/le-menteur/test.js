import test from "node:test";
import assert from "node:assert/strict";
import game from "./server.js";
import bank from "./questions.json" with { type: "json" };
function setup(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const s = game.start(
    ["a", "b", "c"].map((id) => ({ id, name: id })),
    () => {},
  );
  const view = (id) => s.view(id);
  const act = (id, type, extra) =>
    s.act(id, { type, roundId: view().roundId, ...extra });
  return {
    s,
    view,
    answer: (id, text) => act(id, "answer", { text }),
    vote: (id, option) => act(id, "vote", { option }),
    tick: (ms) => t.mock.timers.tick(ms),
  };
}
test("101 fiches sourcées", () => {
  assert.equal(new Set(bank.map((x) => x.question)).size, 101);
  for (const x of bank) {
    assert.equal(x.question.split("___").length, 2);
    assert.ok(
      x.reponse.split(" ").length <= 4 &&
        x.categorie &&
        new URL(x.source).hostname,
    );
  }
});
test("Six manches, auteurs multiples, secrets et finale double", (t) => {
  const { s, view, answer, vote, tick } = setup(t);
  const questions = new Set();
  for (let n = 1; n <= 6; n++) {
    const m = view();
    assert.equal(m.turn, n);
    const truth = bank.find((x) => x.question === m.question).reponse;
    questions.add(m.question);
    assert.equal(m.source, undefined);
    assert.deepEqual(m.options, []);
    assert.match(
      answer(
        "a",
        truth
          .normalize("NFD")
          .replace(/\p{M}/gu, "")
          .toUpperCase()
          .split("")
          .join(" "),
      ),
      /vraie réponse/,
    );
    assert.ok(answer("a", "x".repeat(41)));
    assert.ok(answer("absent", "faux"));
    assert.equal(answer("a", "Étage"), undefined);
    assert.ok(answer("a", "Autre"));
    answer("b", "et age");
    answer("c", "Piscine");
    const opts = view("a").options;
    assert.equal(opts.length, 3);
    const mine = opts.find((o) => o.mine);
    assert.equal(view("b").options.find((o) => o.mine).id, mine.id);
    assert.ok(vote("a", mine.id));
    assert.ok(vote("a", "bidon"));
    const good = opts.find((o) => o.text === truth);
    assert.equal(vote("a", good.id), undefined);
    assert.ok(vote("a", good.id));
    vote("b", good.id);
    vote("c", mine.id);
    assert.equal(view().phase, "reveal");
    assert.equal(view().reveal.truth, false);
    tick(3500);
    tick(3500);
    assert.equal(view().reveal.text, truth);
    assert.ok(view().source);
    tick(5500);
    assert.equal(view().phase, "scores");
    assert.deepEqual(
      view().players.map((x) => x.gain),
      n === 6 ? [3000, 3000, 0] : [1500, 1500, 0],
    );
    tick(6500);
  }
  assert.equal(questions.size, 6);
  assert.ok(s.finished);
  assert.deepEqual(
    view().players.map((x) => x.total),
    [10500, 10500, 0],
  );
  assert.equal(view().players[2].tricked, 6);
  assert.equal(view().players[0].fooled, 6);
});
test("Délais, absence de réponse, annulation", (t) => {
  const { s, view, answer, vote, tick } = setup(t);
  answer("b", "b");
  tick(59999);
  assert.equal(view().phase, "question");
  tick(1);
  assert.equal(view().phase, "vote");
  assert.ok(vote("a", view().options[0].id));
  tick(29999);
  assert.equal(view().phase, "vote");
  tick(1);
  assert.equal(view().phase, "reveal");
  tick(3500);
  tick(5500);
  tick(6500);
  tick(60000);
  assert.ok(view().reveal.truth);
  s.stop();
  tick(100000);
  assert.equal(view().phase, "reveal");
});
