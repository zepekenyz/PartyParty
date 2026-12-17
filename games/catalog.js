export const colors = [
  "#ff789d",
  "#ffac54",
  "#ffe44c",
  "#adf769",
  "#54edd9",
  "#75caff",
  "#b99aff",
  "#fa91ff",
];
export const faces = Array.from("🐸🐙🦊🐼🐵🐯🐥🐨👽🤖");
export const games = [
  { id: "imposteur", name: "L’Imposteur", icon: "🕵", time: 25, min: 3 },
  { id: "le-menteur", name: "Le Menteur", icon: "🤥", time: 15 },
  { id: "qui-a-ecrit", name: "Qui a écrit ça ?", icon: "✍️", time: 15, min: 3 },
  {
    id: "telephone-casse",
    name: "Téléphone Cassé",
    icon: "☎",
    time: 15,
    min: 3,
  },
];
export const minimum = (id) => games.find((g) => g.id === id)?.min ?? 2;
