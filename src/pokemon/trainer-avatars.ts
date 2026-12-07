import type { RegionId } from "./regions.ts";

const references = [
  ["kanto", "FireRed / LeafGreen", "Red", "Leaf"],
  ["johto", "HeartGold / SoulSilver", "Ethan", "Lyra"],
  ["hoenn", "Emerald", "Brendan", "May"],
  ["sinnoh", "Platinum", "Lucas", "Dawn"],
  ["unova", "Black / White", "Hilbert", "Hilda"],
  ["unova", "Black 2 / White 2", "Nate", "Rosa"],
  ["kalos", "X / Y", "Calem", "Serena"],
  ["alola", "Sun / Moon", "Elio", "Selene"],
  ["galar", "Sword / Shield", "Victor", "Gloria"],
  ["paldea", "Scarlet / Violet", "Florian", "Juliana"],
] as const;

type Avatar = { id: string; name: string; region?: RegionId; game?: string; motif: number };
export const avatars: readonly Avatar[] = [
  { id: "neutral", name: "Neutro", motif: -1 },
  ...references.flatMap(([region, game, ...names], pair) =>
    names.map((name, index) => ({ id: name.toLowerCase(), name, region, game, motif: pair * 2 + index }))),
];
const lookup = new Map(avatars.map((avatar) => [avatar.id, avatar]));
export const avatarFor = (id?: string) => lookup.get(id ?? "") ?? avatars[0];

// Original, symmetric geometric badges with distinct pixel motifs per reference.
export function avatarPixels(avatar: Avatar) {
  const center = [[3, 2], [4, 2], [2, 3], [5, 3], [2, 4], [5, 4], [3, 5], [4, 5]];
  if (avatar.motif < 0) return center;
  const corners = [[1, 1], [6, 1], [1, 6], [6, 6]];
  const bars = [[3, 0], [0, 3], [7, 4], [4, 7], [3, 3]];
  return [...center, ...corners, ...bars.filter((_, index) => ((avatar.motif + 1) & (1 << index)) !== 0)];
}
