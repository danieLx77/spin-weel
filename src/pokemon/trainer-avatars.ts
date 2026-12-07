import { avatarArt } from "./trainer-avatar-art.ts";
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

type Avatar = { id: string; name: string; region?: RegionId; game?: string };
export const avatarChoices = Object.entries(avatarArt).map(([id, { name }]) => ({ id, name }));
const [neutral] = avatarChoices;
const legacyAvatars: Avatar[] = references.flatMap(([region, game, ...names]) =>
  names.map((name) => ({ id: name.toLowerCase(), name, region, game })));
const lookup = new Map<string, Avatar>([...avatarChoices, ...legacyAvatars].map((avatar) => [avatar.id, avatar]));

// Keep the original IDs for restored profiles and snapshots, even without portrait art.
export const avatarFor = (id?: string): Avatar => lookup.get(id ?? "") ?? neutral;
