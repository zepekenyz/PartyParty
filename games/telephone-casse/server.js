import { randomUUID, randomInt } from "node:crypto";
import { alarm } from "../shared/alarm.js";
import { validDrawing } from "../shared/strokes.js";

// Chaque ligne est une permutation circulaire. Des écarts successifs distincts
// changent le voisin de tous les joueurs en même temps.
export function rotation(n) {
  if (!Number.isInteger(n) || n < 3 || n > 8)
    throw Error("3 à 8 joueurs requis");
  const offsets = [0];
  function fill() {
    if (offsets.length === n) return true;
    const last = offsets.at(-1),
      delta = (last - offsets.at(-2) + n) % n;
    for (let k = 1; k < n; k++) {
      if (offsets.includes(k) || (n > 3 && (k - last + n) % n === delta))
        continue;
      offsets.push(k);
      if (fill()) return true;
      offsets.pop();
    }
    return false;
  }
  if (!fill()) throw Error("Rotation impossible");
  return offsets.map((s) => Array.from({ length: n }, (_, c) => (c + s) % n));
}
function distance(a, b) {
  const words = (s) =>
    new Set(
      s
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .split(/[^\p{L}\d]+/u)
        .filter((w) => w.length > 2),
    );
  const x = words(a),
    y = words(b);
  return (
    1 -
    [...x].filter((w) => y.has(w)).length /
      Math.max(1, new Set([...x, ...y]).size)
  );
}
export default { start };
function start(roster, notify, online = () => true) {
  const n = roster.length,
    rows = rotation(n);
  let players = roster.map(({ id, name, color, face }) => ({
    id,
    name,
    color,
    face,
  }));
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [players[j], players[i]] = [players[i], players[j]];
  }
  let chains = players.map(() => []);
  let drafts = new Map(),
    done = new Set(),
    reacted = new Set();
  let phase,
    step,
    until,
    round = 0,
    chain = 0,
    cursor = 0,
    reaction;
  const index = (id) => players.findIndex((p) => p.id === id);
  const assigned = (id) => rows[round].indexOf(index(id));
  const clock = alarm({ finish }, notify);
  const stop = clock.stop;
  function change(next) {
    phase = next;
    step = randomUUID();
    reaction = undefined;
    reacted.clear();
  }
  function begin() {
    change(round === 0 ? "write" : round % 2 ? "draw" : "describe");
    const ms = round === 0 ? 45000 : round % 2 ? 75000 : 40000;
    until = Date.now() + ms;
    clock.set(ms, finish);
  }
  function finish() {
    stop();
    for (const { id, name } of players) {
      const value = done.has(id) || online(id) ? drafts.get(id) : undefined;
      const content = value?.length ? value : null;
      chains[assigned(id)].push({
        id,
        content,
        missing: content ? undefined : "🤷 " + name + " n'a rien fait",
        laughs: 0,
        fire: 0,
      });
    }
    drafts.clear();
    done.clear();
    if (++round === n) {
      until = 0;
      change("show");
    } else begin();
  }
  function revealNext() {
    if (phase === "compare") {
      if (++chain === n) {
        change("end");
        return;
      }
      cursor = 0;
      change("show");
    } else if (cursor === n - 1) change("compare");
    else {
      cursor++;
      change("show");
    }
  }
  function advance() {
    const present = players.filter((p) => online(p.id));
    if (!present.length) return;
    if (
      ["write", "draw", "describe"].includes(phase) &&
      present.every((p) => done.has(p.id))
    )
      return finish();
  }
  function act(id, a, host) {
    if ((index(id) < 0 && !(host && a.type === "next")) || a.step !== step)
      return "Cette étape est terminée.";
    if (["show", "compare"].includes(phase)) {
      if (host && a.type === "next") {
        revealNext();
        return;
      }
      if (
        !host &&
        phase === "show" &&
        a.type === "react" &&
        ["😂", "🔥"].includes(a.emoji) &&
        !reacted.has(id + a.emoji)
      ) {
        reacted.add(id + a.emoji);
        const item = chains[chain][cursor];
        if (a.emoji === "😂") item.laughs++;
        else item.fire++;
        reaction = { key: randomUUID(), emoji: a.emoji };
        return;
      }
      return "Réaction ou action indisponible.";
    }
    if (
      !["draft", "submit"].includes(a.type) ||
      done.has(id) ||
      Date.now() >= until
    )
      return "Action indisponible.";
    let v = a.value;
    if (phase === "draw") {
      if (!validDrawing(v)) return "Dessin invalide ou trop chargé.";
    } else {
      if (typeof v !== "string" || [...v].length > 60)
        return "60 caractères maximum.";
      v = v.replace(/\s+/gu, " ").trim();
    }
    drafts.set(id, v);
    if (a.type === "submit") {
      done.add(id);
      advance();
    }
  }
  function awards() {
    const drawings = [],
      descriptions = [],
      groups = [];
    chains.forEach((list, i) => {
      let amount = 0;
      list.forEach((item, j) => {
        amount += item.laughs + item.fire;
        if (!item.laughs || !item.content) return;
        const choice = { id: item.id, chain: i, amount: item.laughs, delta: 0 };
        if (Array.isArray(item.content)) drawings.push(choice);
        else if (j > 0 && list[0].content)
          descriptions.push({
            ...choice,
            delta: distance(list[0].content, item.content),
          });
      });
      if (amount) groups.push({ chain: i, amount, delta: 0 });
    });
    const best = (items) =>
      items.sort((a, b) => b.amount - a.amount || b.delta - a.delta)[0] ?? null;
    return [best(drawings), best(descriptions), best(groups)];
  }
  function view(id) {
    const state = {
      kind: "telephone-casse",
      phase,
      step,
      players,
      number: Math.min(round + 1, n),
      remaining: Math.max(0, until - Date.now()),
      done: [...done],
    };
    if (round < n) {
      // Ne transmettre que le contenu utile, sans l’identité du maillon précédent.
      if (index(id) >= 0 && !done.has(id)) {
        state.previous = chains[assigned(id)].findLast(
          (item) => item.content,
        )?.content;
        state.draft = drafts.get(id);
      }
      return state;
    }
    if (phase === "end") {
      state.awards = awards();
      if (id === undefined) state.chains = chains;
      return state;
    }
    state.chain = chain;
    state.cursor = cursor;
    if (id === undefined) {
      state.messages = chains[chain].slice(0, cursor + 1);
      state.reaction = reaction;
    } else
      state.reacted = ["😂", "🔥"].filter((emoji) => reacted.has(id + emoji));
    return state;
  }
  begin();
  return {
    view,
    act,
    disconnect: advance,
    stop,
    // Les brouillons voyagent à part pour ne pas réécrire toute la salle à chaque trait.
    draft: (id) => ({ step, value: drafts.get(id) }),
    get drafting() {
      return round < n;
    },
    mergeDrafts(saved) {
      for (const [id, d] of Object.entries(saved))
        if (d.step === step && index(id) >= 0 && !done.has(id))
          drafts.set(id, d.value);
    },
    get due() {
      return clock.due;
    },
    tick: clock.fire,
    save: () => ({
      clock: clock.save(),
      players,
      chains,
      drafts,
      done,
      reacted,
      phase,
      step,
      until,
      round,
      chain,
      cursor,
      reaction,
    }),
    load(saved) {
      clock.load(saved.clock);
      ({
        players,
        chains,
        drafts,
        done,
        reacted,
        phase,
        step,
        until,
        round,
        chain,
        cursor,
        reaction,
      } = saved);
    },
    get finished() {
      return phase === "end";
    },
  };
}
