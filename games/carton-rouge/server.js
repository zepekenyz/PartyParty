import { randomInt, randomUUID } from "node:crypto";
import { defaults, suits, valid } from "./rules.js";
import { alarm } from "../shared/alarm.js";
export const values = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "Passe",
  "Retour",
  "+2",
];
export function deck() {
  const cards = [];
  for (const suit of suits)
    for (const value of values)
      for (let i = 0; i < (value === "0" ? 1 : 2); i++)
        cards.push({ suit, value });
  for (let i = 0; i < 4; i++) cards.push({ value: "Joker" }, { value: "+4" });
  return cards.map((c) => ({ ...c, key: randomUUID() }));
}
function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
export const points = (c) =>
  !c.suit ? 50 : /^[0-9]$/.test(c.value) ? +c.value : 20;
export default { start };
function start(
  roster,
  notify,
  online = () => true,
  o = defaults,
  makeDeck = () => shuffle(deck()),
) {
  if (!valid(o) || roster.length < 2 || roster.length > 8)
    throw Error("Configuration invalide");
  let players = roster.map(({ id, name, color, face }) => ({
    id,
    name,
    color,
    face,
    hand: [],
    score: 0,
    draws: 0,
    misses: 0,
    plus: 0,
    penalties: 0,
  }));
  const n = players.length,
    at = (i) => players[(i + n) % n],
    find = (id) => players.find((p) => p.id === id);
  let pile,
    discard,
    suit,
    dir,
    current,
    phase,
    step,
    until,
    drawn,
    debt,
    round = 0,
    caller,
    last,
    notice,
    win,
    gain;
  const top = () => discard.at(-1),
    active = () => players[current],
    next = () => at(current + dir);
  const clock = alarm({ timeout, returning, deal, missed, advance }, notify);
  const stop = clock.stop;
  function enter(label, ms, callback, ...args) {
    stop();
    phase = label;
    step = randomUUID();
    until = Date.now() + ms;
    if (callback) clock.set(ms, callback, ...args);
  }
  function deal() {
    pile = makeDeck();
    dir = 1;
    current = round++ % n;
    debt = 0;
    last = notice = win = caller = drawn = undefined;
    gain = 0;
    for (const p of players) p.hand = pile.splice(0, 7);
    // Une ouverture numérique évite de déclencher un effet avant le premier tour.
    discard = pile.splice(
      pile.findIndex((c) => points(c) < 10),
      1,
    );
    suit = top().suit;
    turn();
  }
  function take(p, count, penalty = false) {
    let card,
      amount = 0;
    while (amount < count) {
      if (!pile.length) {
        const visible = discard.pop();
        pile = shuffle(discard.map((card) => ({ ...card, key: randomUUID() })));
        discard = [visible];
      }
      if (!pile.length) break;
      card = pile.pop();
      p.hand.push(card);
      amount++;
      p.draws++;
    }
    if (penalty && amount) {
      p.penalties++;
      last = { ...last, to: p.id, amount, event: randomUUID() };
    }
    return card;
  }
  const legal = (c) =>
    debt
      ? o.stack && c.value === top().value
      : drawn
        ? drawn === c.key
        : !c.suit || c.suit === suit || c.value === top().value;
  function turn() {
    drawn = caller = undefined;
    if (debt && (!o.stack || !active().hand.some(legal))) collect();
    else enter("turn", online(active().id) ? o.seconds * 1000 : 1300, timeout);
  }
  function advance() {
    current = (current + dir + n) % n;
    turn();
  }
  function collect() {
    take(active(), debt, true);
    debt = 0;
    advance();
  }
  function timeout() {
    notice = undefined;
    if (debt) return collect();
    if (!drawn) take(active(), 1);
    advance();
  }
  function disconnect(id) {
    if (phase === "turn" && active().id === id && until > Date.now() + 1300) {
      enter("turn", 1300, returning, id, until);
    }
  }
  function returning(id, deadline) {
    if (online(id) && deadline > Date.now())
      enter("turn", deadline - Date.now(), timeout);
    else timeout();
  }
  function draw() {
    notice = undefined;
    if (debt) return collect();
    if (drawn) return advance();
    let card;
    do {
      card = take(active(), 1);
    } while (o.until && card && !legal(card));
    if (!card || !legal(card)) return advance();
    drawn = card.key;
    step = randomUUID();
  }
  function finish(p) {
    if (debt) {
      take(next(), debt, true);
      debt = 0;
    }
    win = p.id;
    gain = players.flatMap((x) => x.hand).reduce((a, c) => a + points(c), 0);
    p.score += gain;
    if (!o.goal || p.score >= o.goal) enter("end", 0);
    else enter("scores", 6500, deal);
  }
  function play(p, c, a) {
    const target = find(a.target);
    if (!c.suit && !suits.includes(a.suit)) return "Choisis une couleur.";
    if (
      o.swap &&
      c.value === "7" &&
      p.hand.length > 1 &&
      a.target != null &&
      (!target || target === p)
    )
      return "Choisis un autre joueur.";
    const before = p.hand.length;
    p.hand.splice(p.hand.indexOf(c), 1);
    discard.push(c);
    suit = c.suit || a.suit;
    last = { from: p.id, event: randomUUID() };
    notice = undefined;
    if (c.value === "Retour") dir *= -1;
    if (c.value === "Passe" || (c.value === "Retour" && n === 2))
      last.skip = next().id;
    if (["+2", "+4"].includes(c.value)) {
      debt += Number(c.value);
      if (c.value === "+4") p.plus = Math.max(p.plus, debt);
    }
    if (!p.hand.length) return finish(p);
    if (c.value === "7" && o.swap && target) {
      [p.hand, target.hand] = [target.hand, p.hand];
      last.exchange = target.id;
    }
    if (c.value === "0" && o.rotate) {
      const hands = players.map((x) => x.hand);
      players.forEach((x, i) => (x.hand = hands[(i - dir + n) % n]));
      last.rotation = true;
    }
    if (last.skip) current = (current + dir + n) % n;
    // Les deux fenêtres sont exclusives. Aucun tour ne consomme du temps pendant le cri.
    if (before === 2) {
      caller = p.id;
      enter("call", 3000, missed);
    } else advance();
  }
  function missed() {
    find(caller).misses++;
    enter("report", 4000, advance);
  }
  function act(id, a) {
    const p = find(id),
      bad = "Ce coup n’est plus disponible.";
    if (!p || !online(id) || a.step !== step || Date.now() >= until) return bad;
    if (phase === "call" && id === caller && a.type === "carton") {
      notice = p.name + " : CARTON !";
      advance();
      return;
    }
    if (phase === "report" && id !== caller && a.type === "report") {
      const victim = find(caller);
      take(victim, 2, true);
      notice = p.name + " a balancé " + victim.name + " ! +2";
      advance();
      return;
    }
    if (phase !== "turn" || active() !== p) return bad;
    if (a.type === "draw") {
      draw();
      return;
    }
    const c = p.hand.find((x) => x.key === a.key);
    if (a.type !== "playCard" || !c || !legal(c)) return bad;
    return play(p, c, a);
  }
  function view(id) {
    const p = find(id);
    const { value, suit: printed, key } = top();
    const state = {
      kind: "carton-rouge",
      phase,
      step,
      round,
      remaining: Math.max(0, until - Date.now()),
      goal: o.goal,
      dir,
      suit,
      top: { value, suit: printed, key },
      active: active().id,
      caller,
      debt,
      last,
      notice,
      win,
      gain,
      players: players.map(({ hand, ...pub }) => ({
        ...pub,
        count: hand.length,
      })),
    };
    // Seul le propriétaire reçoit les cartes et leurs identifiants opaques.
    if (p) {
      state.hand = p.hand
        .map((c) => ({
          ...c,
          ok: phase === "turn" && p === active() && legal(c),
        }))
        .sort(
          (a, b) =>
            (suits.indexOf(a.suit ?? "") < 0 ? 4 : suits.indexOf(a.suit)) -
              (suits.indexOf(b.suit ?? "") < 0 ? 4 : suits.indexOf(b.suit)) ||
            [...values, "Joker", "+4"].indexOf(a.value) -
              [...values, "Joker", "+4"].indexOf(b.value),
        );
      state.swap = o.swap && p.hand.length > 1;
      state.drawn = !!drawn && active() === p;
    }
    return state;
  }
  deal();
  return {
    act,
    view,
    stop,
    disconnect,
    get due() {
      return clock.due;
    },
    tick: clock.fire,
    save: () => ({
      clock: clock.save(),
      players,
      pile,
      discard,
      suit,
      dir,
      current,
      phase,
      step,
      until,
      drawn,
      debt,
      round,
      caller,
      last,
      notice,
      win,
      gain,
    }),
    load(saved) {
      clock.load(saved.clock);
      ({
        players,
        pile,
        discard,
        suit,
        dir,
        current,
        phase,
        step,
        until,
        drawn,
        debt,
        round,
        caller,
        last,
        notice,
        win,
        gain,
      } = saved);
    },
    get finished() {
      return phase === "end";
    },
  };
}
