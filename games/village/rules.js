export const names = {
  wolf: "Loup-Garou",
  seer: "Voyante",
  witch: "Sorcière",
  hunter: "Chasseur",
  cupid: "Cupidon",
  villager: "Villageois",
};
export const defaults = {
  night: 30,
  day: 2,
  ghosts: true,
  voice: false,
  custom: false,
  wolves: 1,
  seer: true,
  witch: true,
  hunter: false,
  cupid: false,
};
export function composition(n, v = defaults) {
  const o = v.custom
    ? v
    : {
        ...v,
        wolves: n >= 9 ? 3 : n >= 7 ? 2 : 1,
        hunter: n >= 7,
        cupid: n >= 9,
        seer: true,
        witch: true,
      };
  return o;
}
export function deck(n, v) {
  const o = composition(n, v);
  const cards = Array(o.wolves).fill("wolf");
  for (const key of ["seer", "witch", "hunter", "cupid"])
    if (o[key]) cards.push(key);
  while (cards.length < n) cards.push("villager");
  return cards;
}
export function valid(v) {
  return (
    v &&
    Object.keys(defaults).every((k) => typeof v[k] === typeof defaults[k]) &&
    [15, 20, 30, 45, 60].includes(v.night) &&
    [1, 2, 3, 4, 5].includes(v.day) &&
    Number.isInteger(v.wolves) &&
    v.wolves >= 1 &&
    v.wolves <= 6
  );
}
