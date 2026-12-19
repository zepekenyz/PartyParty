import test from "node:test";
import assert from "node:assert/strict";
import { Server } from "socket.io";
import { io } from "socket.io-client";
import RedisMock from "ioredis-mock";
import { setup } from "./rooms.js";
import { hub, memoryStore, redisStore } from "./store.js";
import { colors, faces } from "../games/catalog.js";

let port = 7000;
const backends = {
  mémoire: () => {
    const shared = hub();
    return {
      store: () => memoryStore(shared),
      crash: () => shared.beats.clear(),
    };
  },
  redis: () => {
    const address = { host: "test", port: port++ };
    const admin = new RedisMock(address);
    return {
      store: () => redisStore(new RedisMock(address)),
      crash: async () => {
        const keys = await admin.keys("partyparty:instance:*");
        if (keys.length) await admin.del(...keys);
      },
    };
  },
};
for (const [name, backend] of Object.entries(backends)) {
  function lab(t, options = {}) {
    const clients = [],
      servers = [],
      { store, crash } = backend();
    t.after(() => {
      clients.forEach((c) => c.disconnect());
      servers.forEach((s) => s.close());
    });
    return {
      crash,
      server() {
        const s = new Server(0, { host: "127.0.0.1" });
        setup(s, "", {
          grace: 2000,
          blip: 700,
          heartbeat: 200,
          ...options,
          store: store(),
        });
        servers.push(s);
        return s;
      },
      client(server) {
        const c = io("http://127.0.0.1:" + server.httpServer.address().port, {
          transports: ["websocket"],
          forceNew: true,
          reconnection: false,
        });
        c.history = [];
        c.on("state", (s) => {
          c.room = s;
          c.history.push(s);
        });
        clients.push(c);
        return c;
      },
    };
  }
  const cmd = (c, type, data = {}) =>
    c.timeout(4000).emitWithAck("cmd", { type, ...data });
  async function ok(c, type, data) {
    const res = await cmd(c, type, data);
    assert.equal(res.error, undefined, type + " : " + res.error);
    return res;
  }
  async function until(check, label) {
    const limit = Date.now() + 8000;
    while (!check()) {
      if (Date.now() > limit) throw Error("Attente dépassée : " + label);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
  // Plateau et manettes répartis sur les instances données.
  async function party(x, servers, n, game) {
    const tv = x.client(servers[0]);
    const { code } = await ok(tv, "create");
    const phones = [];
    for (let i = 0; i < n; i++) {
      const c = x.client(servers[i % servers.length]);
      c.seat = await ok(c, "join", {
        code,
        name: "J" + i,
        face: faces[i],
        color: colors[i],
      });
      phones.push(c);
    }
    await ok(phones[0], "choice");
    await ok(phones[0], "select", { game });
    await ok(phones[0], "start");
    await ok(phones[0], "go");
    await until(
      () => [tv, ...phones].every((c) => c.room?.match),
      "début de partie",
    );
    return { tv, code, phones };
  }

  test(name + " · une salle partagée entre deux instances", async (t) => {
    const x = lab(t);
    const servers = [x.server(), x.server()];
    const { tv, phones } = await party(x, servers, 4, "le-menteur");
    // Chaque seconde du compte à rebours n'est jouée qu'une fois.
    const counts = tv.history
      .filter((s) => s.phase === "count")
      .map((s) => s.count)
      .filter((v, i, a) => v !== a[i - 1]);
    assert.deepEqual(counts, [3, 2, 1]);
    const { roundId } = tv.room.match;
    // Quatre validations simultanées depuis deux instances, aucune perdue.
    await Promise.all(
      phones.map((c, i) => ok(c, "answer", { roundId, text: "loutre " + i })),
    );
    await until(
      () => [tv, ...phones].every((c) => c.room.match.phase === "vote"),
      "vote partout",
    );
    assert.equal(tv.room.match.options.length, 5);
    const mine = phones.map(
      (c) => c.room.match.options.filter((o) => o.mine).length,
    );
    assert.deepEqual(mine, [1, 1, 1, 1]);
  });

  test(
    name + " · coupure générale puis retour sur une autre instance",
    async (t) => {
      const x = lab(t, { blip: 3000 });
      const first = x.server();
      const { tv, code, phones } = await party(x, [first], 3, "imposteur");
      const words = phones.map((c) => c.room.match.word);
      const players = phones[0].room.match.players;
      assert.ok(words.every(Boolean));
      first.close();
      const second = x.server();
      const tv2 = x.client(second);
      await ok(tv2, "watch", { code });
      const back = [];
      for (const c of phones) {
        const n = x.client(second);
        assert.equal(
          (await ok(n, "resume", { code, token: c.seat.token })).id,
          c.seat.id,
        );
        back.push(n);
      }
      assert.deepEqual(
        back.map((c) => c.room.match.word),
        words,
      );
      assert.equal(back[0].room.host, phones[0].seat.id);
      assert.deepEqual(
        tv2.room.match.players.map((p) => p.id),
        players.map((p) => p.id),
      );
      // La coupure est restée invisible : personne n'a été déclaré absent.
      assert.ok(tv2.history.every((s) => s.players.every((p) => p.online)));
      // La minuterie continue toute seule sur la nouvelle instance.
      await until(() => tv2.room.match.phase === "clue", "tour d'indice");
      assert.equal(tv.connected, false);
    },
  );

  test(name + " · instance arrêtée sans prévenir", async (t) => {
    const x = lab(t);
    const servers = [x.server(), x.server()];
    const { phones } = await party(x, servers, 4, "le-menteur");
    // L'instance 2 se fige : ni déconnexion, ni signe de vie.
    const frozen = servers[1];
    frozen.httpServer.emit("close");
    await x.crash();
    const gone = [phones[1].seat.id, phones[3].seat.id];
    await until(
      () =>
        phones[0].room.players.every((p) => p.online === !gone.includes(p.id)),
      "absents détectés",
    );
    const n = x.client(servers[0]);
    const { code } = phones[0].room;
    await ok(n, "resume", { code, token: phones[1].seat.token });
    await until(
      () => phones[0].room.players.find((p) => p.id === gone[0]).online,
      "retour",
    );
  });

  test(name + " · reprise acceptée entre deux instances", async (t) => {
    const x = lab(t, { blip: 50 });
    const [a, b] = [x.server(), x.server()];
    const { code, phones } = await party(x, [a, b], 3, "le-menteur");
    const lost = phones[2].seat;
    phones[2].disconnect();
    await until(
      () => !phones[0].room.players.find((p) => p.id === lost.id).online,
      "absence",
    );
    const fresh = x.client(b);
    await ok(fresh, "watch", { code, phone: true });
    const result = new Promise((r) => fresh.once("recovery", r));
    await ok(fresh, "recover", { id: lost.id });
    await until(() => phones[0].room.requests.length, "demande");
    await ok(phones[0], "approve", { id: phones[0].room.requests[0].id });
    const seat = await result;
    assert.equal(seat.id, lost.id);
    assert.notEqual(seat.token, lost.token);
    const { roundId } = phones[0].room.match;
    await ok(fresh, "answer", { roundId, text: "de retour" });
    assert.ok(
      (await cmd(x.client(a), "resume", { code, token: lost.token })).error,
    );
    // Ouvrir la même place ailleurs libère l'ancien téléphone.
    const replaced = new Promise((r) => fresh.once("replaced", r));
    await ok(x.client(a), "resume", { code, token: seat.token });
    await replaced;
  });

  test(name + " · brouillons partagés et inconnus refusés", async (t) => {
    const x = lab(t);
    const [a, b] = [x.server(), x.server()];
    const { code, phones } = await party(x, [a, b], 3, "telephone-casse");
    const { step } = phones[1].room.match;
    await ok(phones[1], "draft", { step, value: "un brouillon" });
    const again = x.client(a);
    await ok(again, "resume", { code, token: phones[1].seat.token });
    assert.equal(again.room.match.draft, "un brouillon");
    assert.equal(phones[0].room.match.draft, undefined);
    const other = await cmd(again, "watch", { code: "ZZZZ" });
    assert.equal(other.missing, true);
  });
}

test("Base en panne : erreur passagère, puis la commande suivante passe", async (t) => {
  const store = memoryStore();
  const load = store.load;
  const server = new Server(0, { host: "127.0.0.1" });
  setup(server, "", { store });
  const c = io("http://127.0.0.1:" + server.httpServer.address().port, {
    transports: ["websocket"],
  });
  t.after(() => {
    c.disconnect();
    server.close();
  });
  const send = (type, data) =>
    c.timeout(3000).emitWithAck("cmd", { type, ...data });
  const { code } = await send("create");
  const seat = { code, name: "Luna", face: faces[0], color: colors[0] };
  store.load = async () => {
    throw Error("panne simulée");
  };
  assert.equal((await send("join", seat)).retry, true);
  store.load = load;
  assert.ok((await send("join", seat)).token);
});
