import Redis from "ioredis";
// Une salle est un bloc opaque avec un numéro de version. Une écriture n'est acceptée
// que si personne n'a écrit entre-temps, quelle que soit l'instance.
export const ROOM_TTL = 1200000;
export const BEAT_TTL = 30000;
const CHANNEL = "partyparty:rooms";
const COMMIT = `
local v = redis.call('HGET', KEYS[1], 'v') or '0'
if v ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'v', ARGV[2], 'data', ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[4])
if ARGV[5] == '1' then redis.call('DEL', KEYS[2]) end
redis.call('PUBLISH', ARGV[6], ARGV[7])
return 1`;
const REMOVE = `
if redis.call('HGET', KEYS[1], 'v') ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1], KEYS[2])
redis.call('PUBLISH', ARGV[2], ARGV[3])
return 1`;

export function redisStore(client) {
  const subscriber = client.duplicate();
  for (const c of [client, subscriber])
    c.on("error", (e) => console.error("Redis :", e.message));
  const room = (code) => "partyparty:{" + code + "}",
    drafts = (code) => room(code) + ":drafts",
    beat = (id) => "partyparty:instance:" + id;
  // Un pipeline rapporte les erreurs commande par commande.
  const values = (results) =>
    results.map(([error, value]) => {
      if (error) throw error;
      return value;
    });
  return {
    async load(code) {
      const [[v, data], saved] = values(
        await client
          .pipeline()
          .hmget(room(code), "v", "data")
          .hgetall(drafts(code))
          .exec(),
      );
      if (!v) return null;
      return {
        v: Number(v),
        data,
        drafts: Object.fromEntries(
          Object.entries(saved).map(([id, d]) => [id, JSON.parse(d)]),
        ),
      };
    },
    async commit(code, v, data, message, clear) {
      return !!(await client.eval(
        COMMIT,
        2,
        room(code),
        drafts(code),
        String(v),
        String(v + 1),
        data,
        String(ROOM_TTL),
        clear ? "1" : "0",
        CHANNEL,
        JSON.stringify(message),
      ));
    },
    async remove(code, v, message) {
      return !!(await client.eval(
        REMOVE,
        2,
        room(code),
        drafts(code),
        String(v),
        CHANNEL,
        JSON.stringify(message),
      ));
    },
    async draft(code, id, value) {
      values(
        await client
          .pipeline()
          .hset(drafts(code), id, JSON.stringify(value))
          .pexpire(drafts(code), ROOM_TTL)
          .exec(),
      );
    },
    async send(message) {
      await client.publish(CHANNEL, JSON.stringify(message));
    },
    async beat(instance, codes) {
      const p = client.pipeline().set(beat(instance), "1", "PX", BEAT_TTL);
      for (const code of codes) p.pexpire(room(code), ROOM_TTL);
      values(await p.exec());
    },
    async alive(instances) {
      if (!instances.length) return new Set();
      const found = await client.mget(instances.map(beat));
      return new Set(instances.filter((_, i) => found[i]));
    },
    listen(receive) {
      subscriber.removeAllListeners("message");
      subscriber.on("message", (_, text) => receive(JSON.parse(text)));
      return subscriber.subscribe(CHANNEL);
    },
    close() {
      client.disconnect();
      subscriber.disconnect();
    },
  };
}

// Même contrat en mémoire. Passer le même hub à deux magasins simule deux instances.
export const hub = () => ({
  rooms: new Map(),
  beats: new Map(),
  listeners: new Set(),
});
export function memoryStore(shared = hub()) {
  let receiver;
  const publish = (message) => {
    const text = JSON.stringify(message);
    for (const f of shared.listeners) setImmediate(() => f(JSON.parse(text)));
  };
  return {
    async load(code) {
      const r = shared.rooms.get(code);
      return r ? { ...r, drafts: structuredClone(r.drafts) } : null;
    },
    async commit(code, v, data, message, clear) {
      const old = shared.rooms.get(code);
      if ((old?.v ?? 0) !== v) return false;
      shared.rooms.set(code, {
        v: v + 1,
        data,
        drafts: clear ? {} : (old?.drafts ?? {}),
      });
      publish(message);
      return true;
    },
    async remove(code, v, message) {
      if (shared.rooms.get(code)?.v !== v) return false;
      shared.rooms.delete(code);
      publish(message);
      return true;
    },
    async draft(code, id, value) {
      const r = shared.rooms.get(code);
      if (r) r.drafts[id] = structuredClone(value);
    },
    async send(message) {
      publish(message);
    },
    async beat(instance) {
      shared.beats.set(instance, Date.now());
    },
    async alive(instances) {
      return new Set(
        instances.filter(
          (id) => Date.now() - (shared.beats.get(id) ?? 0) < BEAT_TTL,
        ),
      );
    },
    async listen(receive) {
      receiver = receive;
      shared.listeners.add(receive);
    },
    close() {
      shared.listeners.delete(receiver);
    },
  };
}
export function environmentStore(env = process.env) {
  const url = env.REDIS_URL || env.KV_URL;
  if (url) return redisStore(new Redis(url, { maxRetriesPerRequest: 3 }));
  if (env.VERCEL)
    console.warn(
      "REDIS_URL absente : les salles restent dans une seule instance et peuvent être perdues.",
    );
  return memoryStore();
}
