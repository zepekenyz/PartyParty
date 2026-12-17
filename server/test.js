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
    setup(server, "http://localhost");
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
    code = (await cmd(tv, "create")).code;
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
    assert.equal(r.host, r.players[1].id);
    assert.equal(r.players[0].online, false);
    assert.equal((await cmd(c, "resume", { token: first.token })).id, first.id);
    await cmd(b, "choice");
    await cmd(b, "select", { game: "le-menteur" });
    assert.ok((await cmd(b, "start")).error);
    await cmd(b, "ready");
    await cmd(c, "ready");
    let counts = [];
    const play = new Promise((resolve) =>
      tv.on("state", (s) => {
        if (s.phase === "count") counts.push(s.count);
        if (s.phase === "play") resolve();
      }),
    );
    assert.deepEqual(await cmd(b, "start"), {});

    await play;
    assert.deepEqual(counts, [3, 2, 1]);
    const late = client();
    assert.ok((await join(late, 2)).id);
    assert.ok((await cmd(late, "answer", { text: "test" })).error);
    await cmd(late, "leave");
    await cmd(b, "back");
    for (let i = 2; i < 8; i++) assert.ok((await join(client(), i)).id);
    assert.match((await join(client(), 0)).error, /pleine/);
  },
);
