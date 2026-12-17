import { randomInt, randomUUID } from "node:crypto";
import questions from "./questions.json" with { type: "json" };

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const clean = (s) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{M}\p{Cf}\s]/gu, "");
export default { start };
function start(roster, notify, online = () => true) {
  const deck = shuffle(questions).slice(0, 6);
  const players = roster.map(({ id, name, color, face }) => ({
    id,
    name,
    color,
    face,
    total: 0,
    gain: 0,
    fooled: 0,
    tricked: 0,
  }));
  const find = (id) => players.find((p) => p.id === id);
  let turn = 0,
    phase,
    until,
    timer,
    question,
    answers,
    votes,
    options,
    reveals,
    index,
    roundId;
  function stop() {
    clearTimeout(timer);
  }
  function enter(next, ms, callback) {
    stop();
    phase = next;
    until = ms ? Date.now() + ms : 0;
    if (ms)
      timer = setTimeout(() => {
        callback();
        notify();
      }, ms);
  }
  function round() {
    question = deck[turn++];
    roundId = randomUUID();
    answers = new Map();
    votes = new Map();
    options = [];
    reveals = [];
    index = -1;
    players.forEach((p) => (p.gain = 0));
    enter("question", 60000, vote);
  }
  function vote() {
    // Une proposition commune garde tous ses auteurs. Les identifiants sont opaques.
    const groups = new Map();
    for (const [id, text] of answers) {
      const key = clean(text);
      if (!groups.has(key)) groups.set(key, { text, authors: [] });
      groups.get(key).authors.push(id);
    }
    options = shuffle([
      ...groups.values(),
      { text: question.reponse, authors: [] },
    ]).map((o) => ({ ...o, id: randomUUID() }));
    if (!answers.size) return reveal();
    enter("vote", 30000, reveal);
  }
  function reveal() {
    // Révéler les leurres dans l'ordre du plateau, puis seulement la vérité.
    const o =
      options.filter((o) => o.authors.length)[++index] ||
      options.find((o) => !o.authors.length);
    const truth = !o.authors.length;
    const voters = [...votes].filter(([, v]) => v === o.id).map(([id]) => id);
    const factor = turn === 6 ? 2 : 1;
    for (const id of voters) {
      if (truth) find(id).gain += 1000 * factor;
      else find(id).tricked++;
    }
    for (const id of o.authors) {
      find(id).gain += 500 * factor * voters.length;
      find(id).fooled += voters.length;
    }
    reveals.push({ ...o, voters, truth });
    enter("reveal", truth ? 5500 : 3500, truth ? scores : reveal);
  }
  function scores() {
    players.forEach((p) => (p.total += p.gain));
    enter("scores", 6500, () => (turn === 6 ? enter("end", 0) : round()));
  }
  function advance() {
    const present = players.filter((p) => online(p.id));
    if (!present.length) return;
    if (["question"].includes(phase) && present.every((p) => answers.has(p.id)))
      return vote();
    if (
      ["vote"].includes(phase) &&
      present.every((p) => !answers.has(p.id) || votes.has(p.id))
    )
      return reveal();
  }
  function act(id, a) {
    if (!find(id)) return "Tu joueras à la prochaine partie.";
    if (a.roundId !== roundId || Date.now() >= until)
      return "Cette action est terminée.";
    if (phase === "question" && a.type === "answer" && !answers.has(id)) {
      const text =
        typeof a.text === "string"
          ? a.text.normalize().trim().replace(/\s+/gu, " ")
          : "";
      if (!clean(text) || [...text].length > 40)
        return "Écris une réponse de 1 à 40 caractères.";
      if (clean(text) === clean(question.reponse))
        return "C'est la vraie réponse ! Invente autre chose";
      answers.set(id, text);
      advance();
    } else if (
      phase === "vote" &&
      a.type === "vote" &&
      answers.has(id) &&
      !votes.has(id)
    ) {
      const o = options.find((o) => o.id === a.option);
      if (!o || o.authors.includes(id)) return "Choisis une autre réponse.";
      votes.set(id, o.id);
      advance();
    } else return "Action indisponible ou déjà validée.";
  }
  // Ne jamais envoyer la pioche, les votes privés ni la solution à l'avance.
  function view(id) {
    const current = reveals.at(-1);
    return {
      roundId,
      turn,
      phase,
      remaining: Math.max(0, until - Date.now()),
      question: question.question,
      category: question.categorie,
      players,
      answered: [...answers.keys()],
      votes: votes.size,
      options: options.map(({ id: key, text, authors }) => ({
        id: key,
        text,
        mine: authors.includes(id),
      })),
      voted: votes.get(id),
      reveal: current,
      source: current?.truth ? question.source : undefined,
    };
  }
  round();
  return {
    view,
    act,
    disconnect: advance,
    stop,
    get finished() {
      return phase === "end";
    },
  };
}
