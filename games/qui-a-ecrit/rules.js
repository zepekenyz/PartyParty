export const themes = {
  classique: "Classique",
  potes: "Entre potes",
  famille: "En famille",
  soiree: "Soirée",
};
export const defaults = { theme: "classique" };
export const valid = (o) =>
  !!o && typeof o.theme === "string" && Object.hasOwn(themes, o.theme);
