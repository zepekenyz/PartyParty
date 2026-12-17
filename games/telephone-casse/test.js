import test from "node:test";
import assert from "node:assert/strict";
import game, { rotation } from "./server.js";
import { palette, validDrawing } from "../shared/strokes.js";
const art = [[palette[0], 4, [0, 0, 600, 450]]];
function setup(t, n = 3) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const roster = Array.from({ length: n }, (_, i) => ({
    id: String(i),
    name: "J" + i,
  }));
  const offline = new Set();
  const session = game.start(
    roster,
    () => {},
    (id) => !offline.has(id),
  );
  const view = session.view;
  const act = (id, type, extra = {}) =>
    session.act(id, { type, step: view().step, ...extra }, id === "0");
  return {
    session,
    ids: roster.map((p) => p.id),
    view,
    act,
    offline,
    tick: (ms) => t.mock.timers.tick(ms),
  };
}
test("Rotation complète sans voisin consécutif quand possible", () => {
  for (let n = 3; n <= 8; n++) {
    const rows = rotation(n);
    for (let i = 0; i < n; i++) {
      assert.equal(new Set(rows[i]).size, n);
      assert.equal(new Set(rows.map((r) => r[i])).size, n);
      const prev = rows.slice(1).map((r, j) => rows[j][r.indexOf(i)]);
      if (n > 3) assert.ok(prev.every((x, j) => j === 0 || prev[j - 1] !== x));
    }
  }
});
test("Aucun contenu avant révélation, huit contributions distinctes et prix", (t) => {
  const { session, ids, view, act } = setup(t, 8);
  assert.equal(view().remaining, 45000);
  assert.ok(act("late", "submit", { value: "intrus" }));
  assert.ok(act("0", "submit", { value: "x".repeat(61) }));
  for (let i = 0; i < 8; i++) {
    const before = view();
    assert.equal(before.remaining, i === 0 ? 45000 : i % 2 ? 75000 : 40000);
    assert.equal(before.messages, undefined);
    assert.equal(before.previous, undefined);
    assert.equal(view("late").previous, undefined);
    const received = [];
    for (const id of ids) {
      const v = view(id);
      assert.equal(v.chains, undefined);
      assert.equal(v.messages, undefined);
      if (i) received.push(JSON.stringify(v.previous));
      else assert.equal(v.draft, undefined);
      const value =
        i % 2 ? [[palette[0], 4, [Number(id), i]]] : "secret-" + id + "-" + i;
      assert.equal(act(id, "submit", { value }), undefined);
      assert.ok(
        !JSON.stringify(view()).includes("secret-") || (i === 7 && id === "7"),
      );
    }
    if (i) assert.equal(new Set(received).size, 8);
    assert.ok(act("0", "submit", { step: before.step, value: "ancien" }));
  }
  assert.ok(act("1", "next"));
  for (let c = 0; c < 8; c++) {
    for (let j = 0; j < 8; j++) {
      assert.equal(view().messages.length, j + 1);
      assert.equal(view("0").messages, undefined);
      assert.equal(view("1").chains, undefined);
      assert.equal(act("1", "react", { emoji: "😂" }), undefined);
      assert.ok(act("1", "react", { emoji: "😂" }));
      assert.equal(act("0", "next"), undefined);
    }
    assert.equal(view().phase, "compare");
    act("0", "next");
  }
  assert.ok(session.finished);
  assert.equal(view().chains.length, 8);
  for (const chain of view().chains)
    assert.equal(new Set(chain.map((x) => x.id)).size, 8);
  assert.deepEqual(
    view().awards.map((x) => x.amount),
    [1, 1, 8],
  );
  assert.equal(view("1").chains, undefined);
});
test("Sauvegarde privée, délai, déconnexion, repli et étapes vides", (t) => {
  const { ids, view, act, tick, offline } = setup(t);
  for (const id of ids) act(id, "draft", { value: "phrase " + id });
  assert.equal(view("0").draft, "phrase 0");
  assert.equal(view().draft, undefined);
  tick(45000);
  for (const id of ids) act(id, "draft", { value: art });
  offline.add("0");
  offline.add("1");
  offline.delete("1");
  assert.deepEqual(view("1").draft, art);
  act("2", "submit", { value: art });
  offline.add("2");
  tick(75000);
  assert.equal(
    ids.filter((id) => typeof view(id).previous === "string").length,
    1,
  );
  assert.equal(ids.filter((id) => Array.isArray(view(id).previous)).length, 2);
  tick(40000);
  for (let j = 0; j < 12; j++) act("0", "next");
  assert.equal(
    view()
      .chains.flat()
      .filter((x) => x.missing).length,
    4,
  );
  assert.ok(
    view()
      .chains.flat()
      .some((x) => x.missing === "🤷 J0 n'a rien fait"),
  );
});
test("Contrôle des traits et limites", () => {
  assert.ok(validDrawing(art));
  for (const v of [
    null,
    [[palette[0], 4, [1]]],
    [[palette[1], 20, [1, 451]]],
    [["red", 4, [1, 1]]],
    Array(451).fill(art[0]),
  ])
    assert.equal(validDrawing(v), false);
});
