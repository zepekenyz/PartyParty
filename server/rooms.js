import * as groups from "../games/equipes/server.js";
import { defaults as cartDefaults } from "../games/carton-rouge/rules.js";
import { defaults } from "../games/village/rules.js";
import { defaults as themeDefaults } from "../games/qui-a-ecrit/rules.js";
import { randomInt, randomUUID } from "node:crypto";
import { EMOTES, faces, colors, maximum } from "../games/catalog.js";
import { memoryStore } from "./store.js";
import { command } from "./commands.js";
import {
  attachTeam,
  begin,
  connected,
  countdown,
  find,
  leaveGame,
  online,
  pack,
  unpack,
} from "./state.js";
const lateGames = [
  "imposteur",
  "le-menteur",
  "qui-a-ecrit",
  "chrono-folie",
  "codes-secrets",
  "carton-rouge",
  "village",
  "telephone-casse",
];
const EMPTY = 900000,
  REQUEST = 60000;
// Avant la partie, la salle reste ouverte au plus grand groupe, quel que soit le jeu montré.
const capacity = (r) =>
  maximum(["lobby", "choice"].includes(r.phase) ? null : r.game);
const GONE = { error: "Code invalide ou salle expirée.", missing: true };

function dismiss(r, q, out, error) {
  r.requests = r.requests.filter((x) => x !== q);
  if (error)
    out.directs.push({
      instance: q.instance,
      sid: q.sid,
      event: "recovery",
      payload: { error },
    });
}
function seat(r, p, sid, instance) {
  p.conn = { sid, instance };
  p.lost = null;
  attachTeam(r, p);
}
function bind(r, p, sid, instance, out) {
  for (const q of [...r.requests])
    if (q.target === p.id)
      dismiss(
        r,
        q,
        out,
        q.sid === sid ? null : "Cette place a déjà été reprise.",
      );
  seat(r, p, sid, instance);
  return { code: r.code, id: p.id, token: p.token };
}

export function setup(
  io,
  url,
  { grace = 30000, blip = 6000, heartbeat = 10000, store = memoryStore() } = {},
) {
  const me = randomUUID(),
    locals = new Map();
  const socketsOf = (code) =>
    [...(io.sockets.adapter.rooms.get(code) ?? [])]
      .map((sid) => io.sockets.sockets.get(sid))
      .filter(Boolean);
  function local(code) {
    if (!locals.has(code))
      locals.set(code, { seen: 0, instances: [], tail: Promise.resolve() });
    return locals.get(code);
  }
  function forget(code) {
    clearTimeout(locals.get(code)?.timer);
    locals.delete(code);
  }

  // Une absence courte, comme la coupure périodique de l'hébergeur, reste invisible.
  function drop(r, p) {
    p.conn = null;
    p.lost = Date.now();
    if (!blip) leaveGame(r, p);
  }
  function settle(r) {
    if (!r.players.some(online)) r.empty ??= Date.now();
    else r.empty = null;
    // Un retour pendant le délai annule la succession, même après plusieurs coupures.
    const host = find(r, r.host);
    if (!online(host) && (!host || host.away + grace <= Date.now()))
      r.host =
        r.players.find((p) => online(p) && !p.queued)?.id ??
        r.players.find(online)?.id ??
        host?.id;
    if (r.phase === "choice" && r.group) groups.sync(r.group, connected(r));
  }
  function nextDue(r) {
    const host = find(r, r.host);
    const times = [
      r.countDue,
      r.live?.due,
      r.empty && r.empty + EMPTY,
      ...r.players.map((p) => p.lost && p.lost + blip),
      ...r.requests.map((q) => q.time + REQUEST),
    ];
    if (host && !online(host) && r.players.some(online))
      times.push(host.away + grace);
    return Math.min(...times.filter(Boolean));
  }
  // Chaque instance surveille les échéances. La version en base garantit un seul passage.
  function tick(r, out) {
    const now = Date.now();
    if (nextDue(r) > now) {
      out.idle = true;
      return;
    }
    if (r.empty && now - r.empty >= EMPTY) {
      out.remove = true;
      return;
    }
    for (const p of r.players)
      if (p.lost && now - p.lost >= blip) leaveGame(r, p);
    for (const q of [...r.requests])
      if (now - q.time >= REQUEST) dismiss(r, q, out, "Demande expirée.");
    if (r.countDue && r.countDue <= now) {
      r.countDue = now + 1000;
      if (r.phase === "rules") countdown(r);
      else if (--r.count === 0) begin(r);
    } else if (r.live?.due && r.live.due <= now) r.live.tick();
  }

  function emit(r, only) {
    const room = local(r.code);
    if (room.seen > r.v) return;
    // Une version manquée impose une diffusion complète.
    if (room.seen < r.v - 1) only = null;
    room.seen = r.v;
    room.r = r;
    room.instances = [
      ...new Set(r.players.map((p) => p.conn?.instance).filter(Boolean)),
    ].filter((x) => x !== me);
    // Les secrets de reprise restent sur le serveur et le téléphone concerné.
    const players = r.players.map(({ token, conn, lost, away, ...p }) => ({
      ...p,
      online: !!(conn || lost),
    }));
    const state = {
      code: r.code,
      capacity: Math.max(capacity(r), r.players.length),
      cartOptions:
        r.phase === "choice" && r.game === "carton-rouge"
          ? (r.cartOptions ?? cartDefaults)
          : undefined,
      themeOptions:
        r.phase === "choice" && r.game === "qui-a-ecrit"
          ? (r.themeOptions ?? themeDefaults)
          : undefined,
      settings:
        r.game === "village" && r.phase === "choice"
          ? (r.settings ?? defaults)
          : undefined,
      players,
      host: r.host,
      phase: r.phase,
      game: r.game,
      count: r.count,
      rulesMs:
        r.phase === "rules" ? Math.max(0, r.countDue - Date.now()) : undefined,
      url,
    };
    for (const socket of socketsOf(r.code)) {
      const { id, phone } = socket.data;
      if (only && !only.includes(id)) continue;
      socket.emit("state", {
        ...state,
        group:
          r.phase === "choice" && r.group
            ? groups.settings(r.group, id)
            : undefined,
        requests:
          (!phone && !id) || (id && id === r.host)
            ? r.requests.map((q) => ({
                id: q.id,
                name: find(r, q.target)?.name,
              }))
            : [],
        match: r.live?.view?.(id ?? (phone ? null : undefined)),
      });
    }
  }
  function schedule(r) {
    if (!socketsOf(r.code).length) return forget(r.code);
    const room = local(r.code);
    clearTimeout(room.timer);
    const due = nextDue(r);
    if (Number.isFinite(due))
      room.timer = setTimeout(
        () =>
          change(r.code, tick).catch((e) => {
            // Base injoignable : réessayer sans perdre l'échéance.
            console.error("Échéance :", e.message);
            const current = locals.get(r.code);
            if (current)
              current.timer = setTimeout(() => schedule(r), 1000).unref();
          }),
        Math.max(5, due - Date.now()),
      ).unref();
  }
  function queue(code, job) {
    const room = local(code);
    const result = room.tail.then(job);
    room.tail = result.catch(() => {});
    return result;
  }
  // Seul point d'écriture. En cas de conflit, l'action est rejouée sur l'état frais.
  function change(code, edit) {
    return queue(code, async () => {
      for (let attempt = 0; attempt < 30; attempt++) {
        const saved = await store.load(code);
        if (!saved) return { missing: true };
        const r = unpack(saved),
          out = { directs: [] };
        edit(r, out);
        if (out.error) return out;
        if (out.idle) {
          if (local(code).seen < r.v) emit(r);
          schedule(r);
          return out;
        }
        const message = { code, from: me, directs: out.directs };
        if (out.remove) {
          message.expired = true;
          message.closed = out.closed;
          if (!(await store.remove(code, r.v, message))) continue;
          expire(code, out.closed);
          return out;
        }
        settle(r);
        message.v = r.v + 1;
        message.only = out.only;
        if (
          await store.commit(code, r.v, pack(r), message, !r.live?.drafting)
        ) {
          r.v++;
          out.directs.forEach(direct);
          emit(r, out.only);
          schedule(r);
          return out;
        }
        await new Promise((done) => setTimeout(done, randomInt(5, 25)));
      }
      throw Error("Salle trop sollicitée");
    });
  }
  function expire(code, closed = false) {
    io.to(code).emit("expired", { closed });
    for (const s of socketsOf(code)) {
      s.leave(code);
      s.data = {};
    }
    forget(code);
  }
  // Message destiné à un seul téléphone, peut-être relié à une autre instance.
  function direct({ instance, sid, event, payload, seat: target }) {
    if (instance !== me) return;
    const s = io.sockets.sockets.get(sid);
    if (!s) {
      if (target)
        change(target.code, (r, out) => {
          const p = r.players.find((x) => x.conn?.sid === sid);
          if (p) drop(r, p);
          else out.idle = true;
        }).catch(() => {});
      return;
    }
    if (target) s.data = { code: target.code, id: target.id };
    if (event === "replaced") {
      s.leave(s.data.code);
      s.data = {};
    }
    s.emit(event, payload);
  }
  function receive(m) {
    if (m.from === me) return;
    if (m.emote) return io.to(m.code).emit("emote", m.emote);
    m.directs.forEach(direct);
    if (!socketsOf(m.code).length) return;
    if (m.expired) return expire(m.code, m.closed);
    queue(m.code, async () => {
      if (local(m.code).seen >= m.v) return;
      const saved = await store.load(m.code);
      if (!saved) return;
      const r = unpack(saved);
      emit(r, m.only);
      schedule(r);
    }).catch((e) => console.error("Synchronisation :", e.message));
  }

  async function beat() {
    const codes = [...locals.keys()].filter((c) => socketsOf(c).length);
    await store.beat(me, codes);
    await Promise.all(
      codes.map(async (code) => {
        const { instances } = local(code);
        const alive = await store.alive(instances);
        const result = await change(code, (r, out) => {
          out.idle = true;
          for (const p of r.players) {
            // Instance arrêtée sans prévenir : ses joueurs doivent se reconnecter.
            if (
              p.conn &&
              instances.includes(p.conn.instance) &&
              !alive.has(p.conn.instance)
            ) {
              drop(r, p);
              out.idle = false;
            }
            const s =
              !p.conn && socketsOf(code).find((x) => x.data.id === p.id);
            if (s) {
              seat(r, p, s.id, me);
              out.idle = false;
            }
          }
        });
        if (result.missing) expire(code);
      }),
    );
  }
  // Un échec au démarrage ne condamne pas l'instance : la commande suivante réessaie.
  let started;
  function start() {
    started ??= Promise.all([store.beat(me, []), store.listen(receive)]).catch(
      (e) => {
        started = null;
        throw e;
      },
    );
    return started;
  }
  start().catch((e) => console.error("Démarrage :", e.message));
  const pulse = setInterval(
    () => beat().catch((e) => console.error("Présence :", e.message)),
    heartbeat,
  );
  io.httpServer.once("close", () => {
    clearInterval(pulse);
    for (const code of [...locals.keys()]) forget(code);
    store.close();
  });

  async function detach(s, leave = false) {
    const { code, id, asked } = s.data;
    if (!code) return;
    s.leave(code);
    s.data = {};
    if (id || asked)
      await change(code, (r, out) => {
        const before = r.requests.length;
        r.requests = r.requests.filter((x) => x.sid !== s.id);
        const p = find(r, id);
        if (p?.conn?.sid === s.id) {
          if (
            leave &&
            (p.queued || !["rules", "count", "play"].includes(r.phase))
          ) {
            r.players = r.players.filter((x) => x !== p);
            r.live?.disconnect?.(p.id);
          } else if (leave) {
            leaveGame(r, p);
          } else drop(r, p);
        } else if (before === r.requests.length) out.idle = true;
      });
    if (!socketsOf(code).length) forget(code);
  }
  async function create(s) {
    await detach(s);
    for (;;) {
      const code = Array.from({ length: 4 }, () =>
        String.fromCharCode(65 + randomInt(26)),
      ).join("");
      const r = {
        code,
        requests: [],
        players: [],
        phase: "lobby",
        empty: Date.now(),
        // Secret de l'écran créateur : lui et l'hôte peuvent supprimer la salle.
        owner: randomUUID(),
      };
      const message = { code, from: me, directs: [], v: 1 };
      if (!(await store.commit(code, 0, pack(r), message, true))) continue;
      s.join(code);
      s.data = { code };
      r.v = 1;
      emit(r);
      schedule(r);
      return { code, owner: r.owner };
    }
  }
  async function watch(s, { code, phone }) {
    await detach(s);
    s.join(code);
    s.data = { code, phone: !!phone };
    local(code).seen = 0;
    const { missing } = await change(code, (r, out) => {
      out.idle = true;
    });
    if (!missing) return {};
    s.leave(code);
    s.data = {};
    forget(code);
    return GONE;
  }
  function newcomer(r, a, out) {
    const queued = !["lobby", "choice"].includes(r.phase);
    const name = typeof a.name === "string" ? a.name.trim().normalize() : "";
    if (queued && !lateGames.includes(r.game))
      out.error = "Partie déjà commencée.";
    else if (r.players.length >= capacity(r))
      out.error = "Salle pleine (" + capacity(r) + " joueurs).";
    else if (!name || name.length > 12)
      out.error = "Pseudo requis, 12 caractères maximum.";
    else if (r.players.some((x) => x.name.toLowerCase() === name.toLowerCase()))
      out.error = "Pseudo déjà pris.";
    else if (
      !faces.includes(a.face) ||
      !colors.includes(a.color) ||
      (!a.autoColor && r.players.some((x) => x.color === a.color))
    )
      out.error = "Choisis une couleur libre et un avatar.";
    if (out.error) return;
    const p = {
      name,
      color: a.autoColor
        ? colors.find((c) => !r.players.some((x) => x.color === c))
        : a.color,
      face: a.face,
      id: randomUUID(),
      token: randomUUID(),
      queued,
    };
    r.players.push(p);
    return p;
  }
  async function enter(s, a) {
    const { code } = a;
    if (a.type === "join" && s.data.id)
      return { error: "Tu es déjà dans une salle." };
    if (s.data.code !== code || s.data.id) await detach(s);
    const before = s.data;
    function undo() {
      if (!before.code) s.leave(code);
      s.data = before;
      if (!socketsOf(code).length) forget(code);
    }
    let result, out;
    try {
      out = await change(code, (r, out) => {
        let p;
        if (a.type === "resume") {
          p = r.players.find((x) => x.token === a.token);
          if (!p) out.error = "Place expirée. Rejoins à nouveau la salle.";
          else if (p.conn && p.conn.sid !== s.id)
            out.directs.push({ ...p.conn, event: "replaced" });
        } else p = newcomer(r, a, out);
        if (out.error) return;
        // Cette connexion peut avoir une demande de reprise en attente.
        r.requests = r.requests.filter((q) => q.sid !== s.id);
        result = bind(r, p, s.id, me, out);
        // L'état diffusé juste après l'écriture doit déjà être celui de ce joueur.
        s.join(code);
        s.data = { code, id: p.id };
      });
    } catch (e) {
      undo();
      throw e;
    }
    if (out.missing || out.error) {
      undo();
      return out.missing ? GONE : { error: out.error };
    }
    return result;
  }
  async function draft(s, a) {
    // Un brouillon est privé. Il s'enregistre à part et ne déclenche aucune diffusion.
    const { code, id } = s.data;
    const r = locals.get(code)?.r,
      p = r && find(r, id);
    if (!p || p.queued || !r.live?.draft)
      return { error: "Tu ne participes pas à cette manche." };
    const error = r.live.act(id, a, false);
    if (error) return { error };
    await store.draft(code, id, r.live.draft(id));
    return {};
  }
  async function close(s, a) {
    const { code, id } = s.data;
    const out = await change(code, (r, out) => {
      if ((id && id === r.host) || (a.owner && a.owner === r.owner))
        out.remove = out.closed = true;
      else
        out.error = "Seul l’hôte ou l’écran créateur peut supprimer la salle.";
    });
    return out.error ? { error: out.error } : {};
  }
  async function emote(s, { emoji }) {
    const { code, id } = s.data,
      now = Date.now();
    if (!id || !EMOTES.includes(emoji) || now - (s.data.emoted ?? 0) < 350)
      return { error: "Réaction refusée." };
    s.data.emoted = now;
    const message = { code, from: me, directs: [], emote: { id, emoji } };
    io.to(code).emit("emote", message.emote);
    await store.send(message);
    return {};
  }
  async function handle(s, a) {
    await start();
    if (a.type === "create") return create(s);
    if (["watch", "resume", "join"].includes(a.type)) {
      if (typeof a.code !== "string" || !/^[A-Z]{4}$/.test(a.code)) return GONE;
      return a.type === "watch" ? watch(s, a) : enter(s, a);
    }
    const { code } = s.data;
    if (!code) return { error: "Salle expirée." };
    if (a.type === "leave") {
      await detach(s, true);
      return {};
    }
    if (a.type === "close") return close(s, a);
    if (a.type === "emote") return emote(s, a);
    if (a.type === "draft") return draft(s, a);
    if (a.type === "sync") local(code).seen = 0;
    const out = await change(code, (r, out) => {
      if (a.type === "sync") out.idle = true;
      else
        command(r, { sid: s.id, instance: me, ...s.data }, a, out, {
          bind,
          dismiss,
        });
    });
    if (out.missing) return { error: "Salle expirée.", missing: true };
    if (out.error) return { error: out.error };
    if (a.type === "recover") s.data.asked = true;
    return {};
  }
  io.on("connection", (s) => {
    // Les commandes d'une même connexion s'exécutent dans l'ordre d'arrivée.
    let tail = Promise.resolve();
    s.on("disconnect", () => {
      tail = tail.then(() =>
        detach(s).catch((e) => console.error("Départ :", e.message)),
      );
    });
    s.on("cmd", (a, reply) => {
      if (typeof reply !== "function" || !a) return;
      tail = tail.then(async () => {
        try {
          reply(await handle(s, a));
        } catch (e) {
          console.error("Commande :", e.message);
          reply({
            error: "Serveur momentanément indisponible. Réessaie.",
            retry: true,
          });
        }
      });
    });
  });
}
