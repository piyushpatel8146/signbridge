// Tiny word list for type-ahead suggestions while fingerspelling.
export const WORDS = ("hello help thanks thank you yes no please sorry good bad name my your what where when why how who " +
  "water food home school work friend family mother father sister brother doctor hospital emergency call stop go come " +
  "love like need want more again finish later today tomorrow yesterday morning night happy sad tired sick hungry " +
  "bathroom phone money time meet nice see you understand learn sign language deaf hearing india delhi mumbai").split(" ");

export function suggest(prefix, n = 4) {
  const p = prefix.toLowerCase();
  if (p.length < 2) return [];
  return [...new Set(WORDS)].filter((w) => w.startsWith(p) && w !== p).slice(0, n);
}
