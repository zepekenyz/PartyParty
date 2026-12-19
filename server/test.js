import test from "node:test";
import assert from "node:assert/strict";
import { Server } from "socket.io";
import { io } from "socket.io-client";
import { setup } from "./rooms.js";
import { colors, faces } from "../games/catalog.js";
import { once } from "node:events";
test(
  "Parcours complet et gestion des places",
  { timeout: 15000 },
  async (t) => {
    const server = new Server(0, { host: "127.0.0.1" });
    setup(server, "http://localhost", { grace: 100, blip: 0 });
    const clients = [];
    t.after(() => {
      clients.forEach((c) => c.disconnect());
      server.close();
    });
    const client = () => {
      const c = io("http://127.0.0.1:" + server.httpServer.address().port, {
        transports: ["websocket"],
      });
      clients.push(c);
      return c;
    };
    const tv = client(),
      a = client(),
      b = client(),
      c = client();
    let code;
    const cmd = (s, type, data = {}) =>
      s.timeout(3000).emitWithAck("cmd", { type, code, ...data });
    const join = (s, i, name = "J" + i) =>
      cmd(s, "join", { name, color: colors[i], face: faces[i] });
    const made = await cmd(tv, "create");
    code = made.code;
    const { owner } = made;
    assert.match(code, /^[A-Z]{4}$/);
    assert.match((await cmd(c, "watch", { code: "1234" })).error, /invalide/);
    const first = await join(a, 0);
    assert.match((await join(b, 1, "j0")).error, /pris/);
    assert.match((await join(b, 0, "Autre")).error, /couleur/);
    assert.ok(
      (
        await cmd(b, "join", {
          name: "J1",
          face: faces[1],
          color: colors[0],
          autoColor: true,
        })
      ).id,
    );
    assert.ok((await cmd(b, "choice")).error);
    const change = once(b, "state");
    a.disconnect();
    const [r] = await change;
    assert.equal(r.host, first.id);
    const [after] = await once(b, "state");
    assert.equal(after.host, r.players[1].id);
    assert.equal(r.players[0].online, false);
    assert.equal((await cmd(c, "resume", { token: first.token })).id, first.id);
    await cmd(b, "choice");
    await cmd(b, "select", { game: "le-menteur" });
    // Chacun montre son envie, seul l'hôte choisit.
    assert.deepEqual(await cmd(c, "wish", { game: "imposteur" }), {});
    assert.ok((await cmd(c, "wish", { game: "inconnu" })).error);
    let counts = [];
    let state;
    b.on("state", (s) => (state = s));
    const play = new Promise((resolve) =>
      tv.on("state", (s) => {
        if (s.phase === "count") counts.push(s.count);
        if (s.phase === "play") resolve();
      }),
    );
    assert.deepEqual(await cmd(b, "start"), {});
    // Les règles s'affichent d'abord. Seul l'hôte peut les passer ou tout arrêter.
    assert.equal(state.phase, "rules");
    assert.ok(state.rulesMs > 15000);
    assert.ok((await cmd(c, "go")).error);
    assert.ok((await cmd(c, "back")).error);
    assert.deepEqual(await cmd(b, "back"), {});
    assert.equal(state.phase, "choice");
    assert.ok((await cmd(b, "start")).error);
    await cmd(b, "select", { game: "le-menteur" });
    assert.deepEqual(await cmd(b, "start"), {});
    assert.deepEqual(await cmd(b, "go"), {});

    await play;
    assert.deepEqual(counts, [3, 2, 1]);
    const late = client();
    assert.ok((await join(late, 2)).id);
    assert.ok((await cmd(late, "answer", { text: "test" })).error);
    await cmd(late, "leave");

    // Les deux joueurs ont écrit le même leurre et trouvent la vérité.
    const roundId = state.match.roundId;
    for (const x of [c, b])
      assert.deepEqual(
        await cmd(x, "answer", { roundId, text: "42 loutres violettes" }),
        {},
      );
    const option = state.match.options.find((x) => !x.mine).id;
    for (const x of [c, b])
      assert.deepEqual(await cmd(x, "vote", { roundId, option }), {});
    await once(b, "state");
    assert.equal(state.match.players[0].gain, 1000);
    const absent = once(b, "state");
    c.disconnect();
    await absent;
    const fresh = client();
    await cmd(fresh, "watch", { phone: true });
    const request = async () => {
      const update = once(b, "state");
      assert.deepEqual(await cmd(fresh, "recover", { id: first.id }), {});
      return (await update)[0].requests[0].id;
    };
    const id = await request();
    assert.ok((await cmd(tv, "approve", { id })).error);
    const denial = once(fresh, "recovery");
    await cmd(b, "deny", { id });
    assert.ok((await denial)[0].error);
    const next = await request();
    const result = once(fresh, "recovery");
    await cmd(b, "approve", { id: next });
    const [seat] = await result;
    assert.equal(seat.id, first.id);
    assert.notEqual(seat.token, first.token);
    assert.ok((await cmd(client(), "resume", { token: first.token })).error);
    assert.equal(state.match.players[0].gain, 1000);
    assert.equal(state.players[0].queued, false);
    assert.equal(state.players[0].face, faces[0]);
    assert.equal(state.players[0].color, colors[0]);
    await cmd(b, "back");
    for (let i = 2; i < 8; i++) assert.ok((await join(client(), i)).id);
    await cmd(b, "select", { game: "village" });
    for (let i = 8; i < 12; i++) assert.ok((await join(client(), i)).id);
    assert.match((await join(client(), 0)).error, /12 joueurs/);
    assert.ok((await cmd(b, "select", { game: "imposteur" })).error);
    assert.ok((await cmd(fresh, "settings", { options: {} })).error);
    for (const game of ["chrono-folie", "codes-secrets"]) {
      assert.deepEqual(await cmd(b, "select", { game }), {});
      assert.equal(state.capacity, 12);
      assert.deepEqual(
        state.group.teams.map((t) => t.ids.length),
        [6, 6],
      );
      assert.ok(
        (await cmd(fresh, "teams", { key: "balance", value: 2 })).error,
      );
      if (game === "chrono-folie") {
        await cmd(b, "teams", { key: "balance", value: 4 });
        assert.deepEqual(
          state.group.teams.map((t) => t.ids.length),
          [3, 3, 3, 3],
        );
      }
    }
    // Une réaction arrive sur la TV. Spectateurs, rafales et textes libres sont refusés.
    const reaction = once(tv, "emote");
    assert.deepEqual(await cmd(b, "emote", { emoji: "🔥" }), {});
    assert.equal((await reaction)[0].emoji, "🔥");
    assert.ok((await cmd(b, "emote", { emoji: "🔥" })).error);
    assert.ok((await cmd(tv, "emote", { emoji: "🔥" })).error);
    assert.ok((await cmd(fresh, "emote", { emoji: "<b>" })).error);
    // Suppression : ni un invité, ni un écran sans le secret.
    assert.equal(JSON.stringify(state).includes(owner), false);
    assert.ok((await cmd(fresh, "close")).error);
    assert.ok((await cmd(tv, "close", { owner: "faux" })).error);
    const ended = [tv, b, fresh].map((s) => once(s, "expired"));
    assert.deepEqual(await cmd(tv, "close", { owner }), {});
    for (const [why] of await Promise.all(ended))
      assert.equal(why.closed, true);
    assert.equal((await cmd(tv, "watch")).missing, true);
    // L'hôte peut aussi supprimer depuis son téléphone.
    code = (await cmd(tv, "create")).code;
    await join(b, 1);
    assert.deepEqual(await cmd(b, "close"), {});
    assert.equal((await cmd(tv, "watch")).missing, true);
  },
);
