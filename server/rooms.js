import chrono from "../games/chrono-folie/server.js";
import codes from "../games/codes-secrets/server.js";
import * as groups from "../games/equipes/server.js";
const connected = (r) => r.players.filter((p) => p.socket).map((p) => p.id);
function attachTeam(r, p) {
  if (!r.session?.connect) return;
  p.queued = false;
  const { id, face, color, name } = p;
  r.session.connect({ id, face, color, name });
}
import carton from "../games/carton-rouge/server.js";
import {
  defaults as cartDefaults,
  valid as cartValid,
} from "../games/carton-rouge/rules.js";
import village from "../games/village/server.js";
import { defaults, valid, deck } from "../games/village/rules.js";
import { randomInt, randomUUID } from "node:crypto";
import { games, faces, colors, maximum, minimum } from "../games/catalog.js";
import exemple from "../games/exemple/server.js";
import menteur from "../games/le-menteur/server.js";
import imposteur from "../games/imposteur/server.js";
import ecrit from "../games/qui-a-ecrit/server.js";
import telephone from "../games/telephone-casse/server.js";
const modules = {
  "chrono-folie": chrono,
  "codes-secrets": codes,
  "carton-rouge": carton,
  village,
  "telephone-casse": telephone,
  "qui-a-ecrit": ecrit,
  exemple,
  imposteur,
  "le-menteur": menteur,
};
export function setup(io, url, grace = 30000) {
  const rooms = new Map();
  function publish(r, only) {
    // Les secrets de reprise restent sur le serveur et le téléphone concerné.
    const players = r.players.map(({ token, socket, away, ...p }) => ({
      ...p,
      online: !!socket,
    }));
    if (!players.some((p) => p.online)) r.empty ??= Date.now();
    else r.empty = null;
    // Un retour pendant le délai annule la succession, même après plusieurs coupures.
    const host = r.players.find((x) => x.id === r.host);
    clearTimeout(r.transfer);
    if (!host?.socket) {
      const remaining = host ? host.away + grace - Date.now() : 0;
      if (remaining > 0)
        r.transfer = setTimeout(() => publish(r), remaining).unref();
      else
        r.host =
          players.find((p) => p.online && !p.queued)?.id ??
          players.find((p) => p.online)?.id ??
          host?.id;
    }
    if (r.phase === "choice" && r.group) groups.sync(r.group, connected(r));
    const state = {
      code: r.code,
      capacity: Math.max(maximum(r.game), r.players.length),
      cartOptions:
        r.phase === "choice" && r.game === "carton-rouge"
          ? (r.cartOptions ?? cartDefaults)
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
      url,
    };
    for (const sid of io.sockets.adapter.rooms.get(r.code) ?? []) {
      const socket = io.sockets.sockets.get(sid);
      if (only && !only.includes(socket?.data.p?.id)) continue;
      socket?.emit("state", {
        ...state,
        group:
          r.phase === "choice" && r.group
            ? groups.settings(r.group, socket.data.p?.id)
            : undefined,
        requests:
          (!socket.data.phone && !socket.data.p) ||
          (socket.data.p && socket.data.p.id === r.host)
            ? r.requests.map(({ id, target }) => ({ id, name: target.name }))
            : [],
        match: r.session?.view?.(
          socket.data.p?.id ?? (socket.data.phone ? null : undefined),
        ),
      });
    }
  }
  function detach(s, leave = false) {
    const { r, p } = s.data;
    if (!r) return;
    const asked = r.requests.some((x) => x.client === s);
    r.requests = r.requests.filter((x) => x.client !== s);
    s.leave(r.code);
    s.data = {};
    if (asked) publish(r);
    if (p && p.socket === s) {
      if (leave && (p.queued || !["play", "count"].includes(r.phase)))
        r.players = r.players.filter((x) => x !== p);
      else {
        p.socket = null;
        p.away = Date.now();
        if (leave) p.ready = false;
      }
      r.session?.disconnect?.(p.id);
      publish(r);
    }
  }
  function dismiss(r, q, error) {
    r.requests = r.requests.filter((x) => x !== q);
    if (error) q.client.emit("recovery", { error });
  }
  function bind(r, p, s) {
    for (const q of [...r.requests])
      if (q.target === p) dismiss(r, q, "Cette place a déjà été reprise.");
    if (s.data.p !== p) detach(s);
    s.join(r.code);
    s.data = { r, p };
    p.socket = s;
    attachTeam(r, p);
    publish(r);
    return { code: r.code, id: p.id, token: p.token };
  }
  const cleanup = setInterval(() => {
    for (const r of rooms.values()) {
      if (r.empty && Date.now() - r.empty >= 900000) {
        io.to(r.code).emit("expired");
        io.in(r.code).socketsLeave(r.code);
        r.session?.stop?.();
        clearTimeout(r.transfer);
        rooms.delete(r.code);
        continue;
      }
      for (const q of [...r.requests])
        if (Date.now() - q.time >= 60000) {
          dismiss(r, q, "Demande expirée.");
          publish(r);
        }
    }
  }, 5000);
  io.httpServer.once("close", () => clearInterval(cleanup));
  io.on("connection", (s) => {
    s.on("disconnect", () => detach(s));
    s.on("cmd", (a, reply) => {
      if (typeof reply !== "function" || !a) return;
      const fail = (error) => reply({ error });
      let { r, p } = s.data;
      if (a.type === "create") {
        let code;
        do {
          code = Array.from({ length: 4 }, () =>
            String.fromCharCode(65 + randomInt(26)),
          ).join("");
        } while (rooms.has(code));
        r = {
          code,
          requests: [],
          players: [],
          phase: "lobby",
          empty: Date.now(),
        };
        rooms.set(code, r);
        detach(s);
        s.join(code);
        s.data = { r };
        publish(r);
        return reply({ code });
      }
      if (["watch", "resume", "join"].includes(a.type)) {
        r = rooms.get(a.code);
        if (!r) return fail("Code invalide ou salle expirée.");
        if (a.type === "watch") {
          detach(s);
          s.join(r.code);
          s.data = { r, phone: !!a.phone };
          publish(r);
          return reply({});
        }
        if (a.type === "resume") {
          p = r.players.find((x) => x.token === a.token);
          if (!p) return fail("Place expirée. Rejoins à nouveau la salle.");
          if (p.socket && p.socket !== s) {
            p.socket.emit("replaced");
            p.socket.leave(r.code);
            p.socket.data = {};
          }
        } else {
          const queued = !["lobby", "choice"].includes(r.phase);
          if (
            queued &&
            ![
              "imposteur",
              "le-menteur",
              "qui-a-ecrit",
              "chrono-folie",
              "codes-secrets",
              "carton-rouge",
              "village",
              "telephone-casse",
            ].includes(r.game)
          )
            return fail("Partie déjà commencée.");
          if (r.players.length >= maximum(r.game))
            return fail("Salle pleine (" + maximum(r.game) + " joueurs).");
          const name =
            typeof a.name === "string" ? a.name.trim().normalize() : "";
          if (!name || name.length > 12)
            return fail("Pseudo requis, 12 caractères maximum.");
          if (
            r.players.some((x) => x.name.toLowerCase() === name.toLowerCase())
          )
            return fail("Pseudo déjà pris.");
          if (
            !faces.includes(a.face) ||
            !colors.includes(a.color) ||
            (!a.autoColor && r.players.some((x) => x.color === a.color))
          )
            return fail("Choisis une couleur libre et un avatar.");
          if (s.data.p) return fail("Tu es déjà dans une salle.");
          p = {
            name,
            color: a.autoColor
              ? colors.find((c) => !r.players.some((x) => x.color === c))
              : a.color,
            face: a.face,
            id: randomUUID(),
            token: randomUUID(),
            queued,
            ready: false,
          };
          r.players.push(p);
        }
        return reply(bind(r, p, s));
      }
      if (!r || rooms.get(r.code) !== r) return fail("Salle expirée.");
      if (a.type === "teams" && r.group && r.phase === "choice" && p) {
        const error = groups.configuration(
          r.group,
          a,
          p.id,
          p.id === r.host,
          connected(r),
        );
        if (error) return fail(error);
        publish(r);
        return reply({});
      }
      if (a.type === "sync") {
        publish(r);
        return reply({});
      }
      if (a.type === "recover") {
        const target = r.players.find((x) => x.id === a.id);
        if (
          p ||
          !s.data.phone ||
          !target ||
          target.socket ||
          r.requests.some((x) => x.client === s || x.target === target)
        )
          return fail("Place indisponible ou demande déjà en cours.");
        r.requests.push({
          id: randomUUID(),
          client: s,
          target,
          time: Date.now(),
        });
        publish(r);
        return reply({});
      }
      if (a.type === "approve" || a.type === "deny") {
        const q = r.requests.find((x) => x.id === a.id);
        if (
          !p ||
          p.id !== r.host ||
          !q ||
          q.target.socket ||
          !q.client.connected ||
          q.client.data.r !== r ||
          q.client.data.p
        )
          return fail("Demande non autorisée ou expirée.");
        dismiss(r, q, a.type === "deny" ? "Reprise refusée par l’hôte." : null);
        if (a.type === "approve") {
          // Invalider le secret de l'ancien navigateur avant toute diffusion.
          q.target.token = randomUUID();
          q.client.emit("recovery", bind(r, q.target, q.client));
        } else publish(r);
        return reply({});
      }
      if (a.type === "leave") {
        detach(s, true);
        return reply({});
      }
      if (
        [
          "found",
          "passWord",
          "fault",
          "contest",
          "judge",
          "hint",
          "propose",
          "endTurn",
          "hold",
          "confirm",
          "replaceSpy",
          "playCard",
          "draw",
          "carton",
          "report",
          "pick",
          "save",
          "brew",
          "chat",
          "draft",
          "submit",
          "next",
          "react",
          "vote",
          "favorite",
          "answer",
          "clue",
          "guess",
          "skip",
        ].includes(a.type)
      ) {
        if (
          !p ||
          !r.session?.act ||
          (p.queued &&
            !(
              r.game === "telephone-casse" &&
              a.type === "next" &&
              p.id === r.host
            ))
        )
          return fail("Tu ne participes pas à cette manche.");
        const error = r.session.act(p.id, a, p.id === r.host);
        if (error) return fail(error);
        // Un brouillon est privé et ne déclenche aucune diffusion.
        if (a.type === "draft") return reply({});
        const privateView = r.game === "village" ? r.session.view(p.id) : null;
        if (
          privateView &&
          ["wolf", "witch", "seer", "cupid"].includes(privateView.phase)
        )
          publish(
            r,
            privateView.phase === "wolf" && privateView.pack
              ? privateView.pack
              : [p.id],
          );
        else publish(r);
        return reply({});
      }
      if (
        ["start", "replay"].includes(a.type) &&
        r.players.filter((x) => x.socket).length < minimum(r.game)
      )
        return fail(
          "Il faut au moins " + minimum(r.game) + " joueurs connectés.",
        );
      const waiting = ["choice", "lobby"].includes(r.phase);
      if (a.type === "ready" && p && waiting) p.ready = !p.ready;
      else {
        // L’autorité et les conditions de départ sont vérifiées à chaque commande.
        if (!p || p.id !== r.host) return fail("Seul l’hôte peut faire ça.");
        if (
          a.type === "settings" &&
          r.phase === "choice" &&
          r.game === "carton-rouge"
        ) {
          if (!cartValid(a.options)) return fail("Réglages invalides.");
          r.cartOptions = Object.fromEntries(
            Object.keys(cartDefaults).map((k) => [k, a.options[k]]),
          );
        } else if (
          a.type === "settings" &&
          r.phase === "choice" &&
          r.game === "village"
        ) {
          if (!valid(a.options)) return fail("Réglages invalides.");
          r.settings = Object.fromEntries(
            Object.keys(defaults).map((k) => [k, a.options[k]]),
          );
        } else if (a.type === "choice" && waiting) r.phase = "choice";
        else if (
          a.type === "select" &&
          r.phase === "choice" &&
          games.some((g) => g.id === a.game)
        ) {
          if (r.players.filter((x) => x.socket).length > maximum(a.game))
            return fail(
              "Ce jeu accepte au maximum " +
                maximum(a.game) +
                " joueurs connectés.",
            );
          if (a.game !== r.game)
            r.group = ["chrono-folie", "codes-secrets"].includes(a.game)
              ? groups.create(a.game, connected(r))
              : null;
          r.game = a.game;
        } else if (a.type === "back" && ["choice", "play"].includes(r.phase)) {
          r.session?.stop?.();
          if (!waiting)
            r.players.forEach((x) => {
              x.ready = false;
              x.queued = false;
            });
          r.phase = "lobby";
          r.group = null;
          r.game = null;
          r.session = null;
        } else if (
          (a.type === "replay" &&
            r.session?.finished &&
            r.players.filter((x) => x.socket).length >= minimum(r.game)) ||
          (a.type === "start" &&
            r.phase === "choice" &&
            r.game &&
            r.players.length >= minimum(r.game) &&
            r.players.every((x) => !x.socket || x.ready))
        ) {
          if (
            r.group &&
            !groups.prepare(
              r.group,
              connected(r),
              a.type === "replay",
              a.mix === true,
            )
          )
            return fail(
              "Il faut au moins deux joueurs connectés dans chaque équipe.",
            );
          const n = r.players.filter((x) => x.socket).length;
          if (n > maximum(r.game)) return fail("Trop de joueurs pour ce jeu.");
          if (r.game === "village" && deck(n, r.settings).length > n)
            return fail(
              "Retire des rôles ou reviens au lobby pour modifier la composition.",
            );
          r.session?.stop?.();
          r.session = null;
          for (const x of r.players) x.queued = !x.socket;
          r.phase = "count";
          r.count = 3;
          const timer = setInterval(() => {
            if (--r.count === 0) {
              clearInterval(timer);
              // Un départ explicite pendant le compte à rebours peut invalider le minimum.
              if (r.players.filter((x) => !x.queued).length < minimum(r.game)) {
                r.phase = "choice";
                for (const x of r.players) x.queued = false;
                publish(r);
                return;
              }
              r.phase = "play";
              r.session = (modules[r.game] || exemple).start(
                r.players
                  .filter((x) => !x.queued)
                  .map(({ id, face, name, color }) => ({
                    id,
                    face,
                    name,
                    color,
                  })),
                () => publish(r),
                (id) => r.players.some((x) => x.id === id && x.socket),
                r.group ??
                  (r.game === "carton-rouge" ? r.cartOptions : r.settings),
              );
              if (r.group)
                for (const p of r.players)
                  if (p.queued && p.socket) attachTeam(r, p);
            }
            publish(r);
          }, 1000);
        } else
          return fail(
            "Action impossible. Vérifie le jeu et les joueurs prêts.",
          );
      }
      publish(r);
      reply({});
    });
  });
}
