import { randomInt, randomUUID } from "node:crypto";
import { games, faces, colors, minimum } from "../games/catalog.js";
import exemple from "../games/exemple/server.js";
import menteur from "../games/le-menteur/server.js";
import imposteur from "../games/imposteur/server.js";
import ecrit from "../games/qui-a-ecrit/server.js";
import telephone from "../games/telephone-casse/server.js";
const modules = {
  "telephone-casse": telephone,
  "qui-a-ecrit": ecrit,
  exemple,
  imposteur,
  "le-menteur": menteur,
};
export function setup(io, url) {
  const rooms = new Map();
  function publish(r) {
    // Les secrets de reprise restent sur le serveur et le téléphone concerné.
    const players = r.players.map(({ token, socket, away, ...p }) => ({
      ...p,
      online: !!socket,
    }));
    if (!players.some((p) => p.online)) r.empty ??= Date.now();
    else r.empty = null;
    if (!players.some((p) => p.online && p.id === r.host))
      r.host = players.find((p) => p.online)?.id;
    const state = {
      code: r.code,
      players,
      host: r.host,
      phase: r.phase,
      game: r.game,
      count: r.count,
      url,
    };
    for (const sid of io.sockets.adapter.rooms.get(r.code) ?? []) {
      const socket = io.sockets.sockets.get(sid);
      socket?.emit("state", {
        ...state,
        match: r.session?.view?.(
          socket.data.p?.id ?? (socket.data.phone ? null : undefined),
        ),
      });
    }
  }
  function detach(s, leave = false) {
    const { r, p } = s.data;
    if (!r) return;
    s.leave(r.code);
    s.data = {};
    if (p && p.socket === s) {
      if (leave) r.players = r.players.filter((x) => x !== p);
      else {
        p.socket = null;
        p.away = Date.now();
        p.ready = false;
      }
      r.session?.disconnect?.(p.id);
      publish(r);
    }
  }
  const cleanup = setInterval(() => {
    for (const r of rooms.values()) {
      if (r.empty && Date.now() - r.empty >= 300000) {
        io.to(r.code).emit("expired");
        io.in(r.code).socketsLeave(r.code);
        r.session?.stop?.();
        rooms.delete(r.code);
        continue;
      }
      const before = r.players.length;
      r.players = r.players.filter(
        (p) =>
          p.socket ||
          (r.session?.view && !r.session.finished && !p.queued) ||
          Date.now() - p.away < 120000,
      );
      if (before !== r.players.length) publish(r);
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
        r = { code, players: [], phase: "lobby", empty: Date.now() };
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
              "telephone-casse",
            ].includes(r.game)
          )
            return fail("Partie déjà commencée.");
          if (r.players.length >= 8) return fail("Salle pleine (8 joueurs).");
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
        detach(s);
        s.join(r.code);
        s.data = { r, p };
        p.socket = s;
        publish(r);
        return reply({ id: p.id, token: p.token });
      }
      if (!r || rooms.get(r.code) !== r) return fail("Salle expirée.");
      if (a.type === "leave") {
        detach(s, true);
        return reply({});
      }
      if (
        [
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
        publish(r);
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
        if (a.type === "choice" && waiting) r.phase = "choice";
        else if (
          a.type === "select" &&
          r.phase === "choice" &&
          games.some((g) => g.id === a.game)
        )
          r.game = a.game;
        else if (a.type === "back" && ["choice", "play"].includes(r.phase)) {
          r.session?.stop?.();
          if (!waiting)
            r.players.forEach((x) => {
              x.ready = false;
              x.queued = false;
            });
          r.phase = "lobby";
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
            r.players.every((x) => x.socket && x.ready))
        ) {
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
              );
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
