import { randomInt, randomUUID } from "node:crypto";
import { deck, defaults, names, valid } from "./rules.js";
import { alarm } from "../shared/alarm.js";
export default { start };
export function winner(alive, lovers) {
  const wolves = alive.filter((p) => p.role === "wolf").length;
  if (!alive.length) return "Aucun survivant";
  if (
    alive.length === 2 &&
    wolves === 1 &&
    alive.every((p) => lovers.includes(p.id))
  )
    return "Les amoureux";
  if (!wolves) return "Le village";
  if (wolves * 2 >= alive.length) return "Les loups";
}
function leaders(votes) {
  const counts = new Map();
  for (const id of votes.values()) counts.set(id, (counts.get(id) || 0) + 1);
  return [...counts.keys()].filter(
    (id) => counts.get(id) === Math.max(...counts.values()),
  );
}
function start(roster, notify, online = () => true, options = defaults) {
  const n = roster.length;
  if (n < 5 || n > 12 || !valid(options)) throw Error("Composition invalide");
  const roles = deck(n, options);
  if (roles.length !== n) throw Error("Trop de rôles");
  let players = roster.map(({ id, name, face, color }) => ({
    id,
    name,
    face,
    color,
    role: roles.splice(randomInt(roles.length), 1)[0],
    dead: false,
  }));
  const find = (id) => players.find((p) => p.id === id),
    living = () => players.filter((p) => !p.dead);
  let phase,
    step,
    until,
    line,
    night = 0,
    lovers = [],
    vision,
    victim,
    life = true,
    poison = true,
    saved = false,
    killed,
    hunter,
    afterDeath,
    camp;
  let votes = new Map(),
    targets = [],
    chat = [],
    fallen = [],
    history = [],
    runoff = false,
    acted = new Set();
  const steps = {
    dusk,
    nightfall,
    see,
    hunt,
    brew,
    dawn,
    resolve,
    shoot,
    finale,
    debate,
    vote,
    ballots,
    sentence,
  };
  const clock = alarm(steps, notify);
  const stop = clock.stop;
  function enter(key, text, seconds, next, ...args) {
    stop();
    phase = key;
    line = text;
    step = randomUUID();
    acted.clear();
    until = Date.now() + seconds * 1000;
    if (next) clock.set(seconds * 1000, next, ...args);
  }
  function dusk() {
    night++;
    vision = victim = killed = undefined;
    saved = false;
    fallen = [];
    votes.clear();
    chat = [];
    enter("dusk", "La nuit tombe sur le village…", 4, nightfall);
  }
  function nightfall() {
    if (night === 1) link();
    else see();
  }
  function link() {
    enter(
      "cupid",
      "Deux destins peuvent se lier cette nuit.",
      options.night,
      see,
    );
  }
  function see() {
    enter("seer", "Un regard traverse la brume…", options.night, hunt);
  }
  function hunt() {
    enter("wolf", "Les ombres rôdent entre les maisons.", options.night, brew);
  }
  function brew() {
    const top = leaders(votes);
    victim = top.length ? top[randomInt(top.length)] : undefined;
    votes.clear();
    enter("witch", "Une dernière lumière vacille…", options.night, dawn);
  }
  function kill(id, reason) {
    const p = find(id);
    if (!p || p.dead) return;
    p.dead = true;
    fallen.push({ id, reason });
    if (p.role === "hunter") hunter = id;
    if (lovers.includes(id))
      kill(
        lovers.find((x) => x !== id),
        "Chagrin",
      );
  }
  function dawn() {
    if (saved)
      history.push(
        "Nuit " + night + " · La sorcière a sauvé " + find(victim).name + ".",
      );
    else kill(victim, "Loups");
    kill(killed, "Poison");
    history.push(
      "Nuit " +
        night +
        " · " +
        (fallen
          .map((x) => find(x.id).name + " (" + x.reason + ")")
          .join(", ") || "Aucune victime"),
    );
    afterDeath = "debate";
    enter(
      "dawn",
      fallen.length
        ? "À l’aube, le village découvre ses morts."
        : "Le village se réveille... personne n’est mort cette nuit !",
      7,
      resolve,
    );
  }
  function resolve() {
    // Résoudre les effets en chaîne avant de vérifier la parité.
    if (hunter)
      return enter(
        "hunter",
        find(hunter).name + " prépare son dernier tir.",
        20,
        shoot,
      );
    camp = winner(living(), lovers);
    if (camp)
      return enter(
        "final",
        "Les masques tombent…",
        2 + players.length * 0.65,
        finale,
      );
    steps[afterDeath]();
  }
  function finale() {
    enter(
      "end",
      camp === "Aucun survivant"
        ? camp
        : camp +
            " remporte" +
            (camp.startsWith("Les") ? "nt" : "") +
            " la partie !",
      0,
    );
  }
  function shoot(target) {
    hunter = undefined;
    fallen = [];
    if (!target) return resolve();
    kill(target, "Chasseur");
    history.push(
      "Jour " + night + " · Le chasseur a visé " + find(target).name + ".",
    );
    enter("shot", "Le dernier tir résonne.", 5, resolve);
  }
  function debate() {
    fallen = [];
    enter("debate", "Débattez ! Qui cache son jeu ?", options.day * 60, vote);
  }
  function vote(ids) {
    fallen = [];
    votes.clear();
    runoff = !!ids;
    targets = ids || living().map((p) => p.id);
    enter(
      "vote",
      ids
        ? "Égalité ! Départagez les suspects."
        : "Le village vote. Qui doit partir ?",
      30,
      ballots,
    );
  }
  function ballots() {
    const top = leaders(votes);
    enter(
      "ballots",
      "Voici les votes du village.",
      5 + votes.size * 0.4,
      sentence,
      top,
    );
  }
  function sentence(top) {
    if (top.length > 1 && !runoff) return vote(top);
    if (top.length === 1) kill(top[0], "Vote");
    afterDeath = "dusk";
    enter(
      "verdict",
      fallen.length ? "Le village a tranché." : "Personne n’est éliminé.",
      6,
      resolve,
    );
  }
  function act(id, a, host) {
    const p = find(id),
      t = find(a.target);
    const invalid = "Action indisponible ou déjà effectuée.";
    if (!p || !online(id) || step !== a.step || Date.now() >= until)
      return invalid;
    if (phase === "debate" && host && a.type === "skip") {
      vote();
      return;
    }
    if (
      phase === "hunter" &&
      id === hunter &&
      t &&
      !t.dead &&
      a.type === "pick"
    ) {
      shoot(t.id);
      return;
    }
    if (p.dead) return invalid;
    if (phase === "wolf" && p.role === "wolf" && a.type === "chat") {
      const text = typeof a.text === "string" ? a.text.trim() : "";
      if (
        !text ||
        text.length > 100 ||
        chat.filter((m) => m.id === id).length >= 15
      )
        return "Message vide, trop long ou limite atteinte.";
      chat.push({ id, text });
      return;
    }
    if (acted.has(id)) return invalid;
    // Le sauvetage est acquis même si la connexion tombe avant le choix du poison.
    if (
      a.type === "save" &&
      phase === "witch" &&
      p.role === "witch" &&
      victim &&
      life
    ) {
      life = false;
      saved = true;
      return;
    }
    if (phase === "witch" && p.role === "witch" && a.type === "brew") {
      if (
        typeof a.save !== "boolean" ||
        (a.save && (!victim || !life)) ||
        (a.target !== null && (!t || t.dead || !poison || id === t.id))
      )
        return invalid;
      if (a.save) {
        saved = true;
        life = false;
      }
      if (t) {
        killed = t.id;
        poison = false;
      }
    } else {
      if (!t || t.dead || a.type !== "pick") return invalid;
      if (phase === "vote") {
        if (!targets.includes(t.id) || id === t.id) return invalid;
        votes.set(id, t.id);
      } else if (["cupid", "seer", "wolf", "witch"].includes(phase)) {
        // Une tâche de couverture ne modifie jamais les actions des rôles.
        if (p.role === phase) {
          if (phase === "cupid") {
            const other = find(a.other);
            if (!other || other.dead || other === t) return invalid;
            lovers = [t.id, other.id];
          } else if (phase === "seer") {
            if (t === p) return invalid;
            vision = { name: t.name, role: t.role };
          } else if (phase === "wolf") {
            if (t.role === "wolf") return invalid;
            votes.set(id, t.id);
          } else return invalid;
        }
      } else return invalid;
    }
    acted.add(id);
    settle();
  }
  // Tout le monde agit à chaque étape, rôle spécial ou non : avancer ne trahit personne.
  function settle() {
    const here = living().filter((p) => online(p.id));
    if (
      !["cupid", "seer", "wolf", "witch", "vote"].includes(phase) ||
      !here.length ||
      !here.every((p) => acted.has(p.id))
    )
      return;
    // La voyante garde le temps de lire sa vision.
    const ms = phase === "seer" ? 5000 : 1500;
    until = Math.min(until, Date.now() + ms);
    clock.hurry(ms);
  }
  function view(id) {
    const me = find(id),
      end = ["final", "end"].includes(phase);
    const state = {
      kind: "village",
      phase,
      step,
      line,
      night,
      remaining: Math.max(0, until - Date.now()),
      voice: options.voice,
      fallen,
      players: players.map(({ role, ...p }) => ({
        ...p,
        ...(end || p.dead || (me?.dead && options.ghosts) ? { role } : {}),
      })),
    };
    if (phase === "vote")
      Object.assign(state, { targets, voted: [...votes.keys()] });
    if (phase === "ballots") state.ballots = [...votes];
    if (phase === "end") Object.assign(state, { camp, history });
    if (!me) return state;
    // Liste blanche par destinataire, jamais le paquet ou la carte d'un autre vivant.
    state.role = me.role;
    state.done = acted.has(id);
    if (lovers.includes(id))
      state.partner = find(lovers.find((x) => x !== id)).name;
    if (me.role === "wolf") {
      state.pack = players.filter((p) => p.role === "wolf").map((p) => p.id);
      if (!me.dead && phase === "wolf") {
        state.chat = chat;
        state.choices = [...votes];
      }
    }
    if (!me.dead && me.role === "seer" && vision) state.vision = vision;
    if (!me.dead && me.role === "witch" && phase === "witch")
      state.potions = { victim, life, poison, saved };
    if (phase === "hunter" && id === hunter) state.shoot = true;
    return state;
  }
  enter("deal", "Découvrez vos rôles. Les morts ne parlent plus !", 15, dusk);
  return {
    view,
    act,
    disconnect: settle,
    stop,
    get due() {
      return clock.due;
    },
    tick: clock.fire,
    save: () => ({
      clock: clock.save(),
      players,
      phase,
      step,
      until,
      line,
      night,
      lovers,
      vision,
      victim,
      life,
      poison,
      saved,
      killed,
      hunter,
      afterDeath,
      camp,
      votes,
      targets,
      chat,
      fallen,
      history,
      runoff,
      acted,
    }),
    load(state) {
      clock.load(state.clock);
      ({
        players,
        phase,
        step,
        until,
        line,
        night,
        lovers,
        vision,
        victim,
        life,
        poison,
        saved,
        killed,
        hunter,
        afterDeath,
        camp,
        votes,
        targets,
        chat,
        fallen,
        history,
        runoff,
        acted,
      } = state);
    },
    get finished() {
      return phase === "end";
    },
  };
}
