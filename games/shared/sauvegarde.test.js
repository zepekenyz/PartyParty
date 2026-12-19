import test from "node:test";
import assert from "node:assert/strict";
import { modules, pack, unpack } from "../../server/state.js";
import * as groups from "../equipes/server.js";
import { defaults as village } from "../village/rules.js";
import { defaults as carton } from "../carton-rouge/rules.js";

// Jouer un coup quand la partie n'avance pas d'elle-même.
function move(live) {
  const v = live.view();
  const { step } = v;
  if (v.kind === "carton-rouge" && v.phase === "turn") {
    const hand = live.view(v.active).hand;
    const card = hand.find((c) => c.ok);
    live.act(
      v.active,
      card
        ? { type: "playCard", key: card.key, suit: "Rose", step }
        : { type: "draw", step },
    );
    return true;
  }
  if (v.kind === "codes-secrets" && v.phase === "clue") {
    live.act(v.spies[v.team], { type: "hint", text: "zzyzx", number: 2, step });
    return true;
  }
  if (v.kind === "codes-secrets" && v.phase === "guess") {
    const i = v.grid.findIndex((c) => !c.shown);
    for (const id of v.agents)
      live.act(id, { type: "propose", i, step: live.view().step });
    return true;
  }
}
// Faire avancer deux parties identiques, dont une rechargée avant chaque étape.
const games = Object.keys(modules).filter((g) => g !== "exemple");
for (const game of games)
  test("Sauvegarde à chaque étape · " + game, (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    const roster = Array.from({ length: 6 }, (_, i) => ({
      id: "j" + i,
      name: "J" + i,
      face: "🐸",
      color: "#fff",
    }));
    const ids = roster.map((p) => p.id);
    const group = ["chrono-folie", "codes-secrets"].includes(game)
      ? groups.create(game, ids)
      : null;
    if (group && !group.chrono) group.timer = true;
    const options = group ?? (game === "carton-rouge" ? carton : village);
    let r = {
      code: "TEST",
      game,
      group,
      options,
      roster,
      players: roster.map((p) => ({ ...p, conn: { sid: p.id } })),
    };
    r.live = modules[game].start(roster, null, () => true, options);
    const reload = () => unpack({ v: 1, data: pack(r), drafts: {} });
    const views = (x) => [undefined, null, ...ids].map((id) => x.live.view(id));
    const seen = new Set();
    let steps = 0;
    while (r.live.due && steps++ < 400) {
      const copy = reload();
      assert.deepEqual(views(copy), views(r));
      assert.equal(copy.live.due, r.live.due);
      assert.equal(copy.live.finished, r.live.finished);
      if (group) assert.equal(copy.group.teams.length, group.teams.length);
      r = copy;
      seen.add(r.live.view().phase);
      if (move(r.live)) continue;
      t.mock.timers.setTime(r.live.due);
      r.live.tick();
    }
    assert.deepEqual(views(reload()), views(r));
    assert.ok(seen.size >= 2, [...seen].join());
    r.live.disconnect?.("j0");
    assert.deepEqual(views(reload()), views(r));
  });
