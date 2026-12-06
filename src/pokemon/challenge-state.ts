import type { PokemonType } from "./catalog.ts";
import type { ChallengeId, ChallengeSettings } from "./challenge-config.ts";
import type { Round } from "./rules.ts";

export type Combination = { generation: number; type: PokemonType };
export type SharedRound = Combination & {
  id: number;
  participants: string[];
  confirmed: string[];
  mode: "starter" | "normal";
};
export type ChallengeProgress = {
  id: Exclude<ChallengeId, "classic">;
  settings: ChallengeSettings;
  types: Record<string, PokemonType>;
  generations: Record<string, number>;
  mirror: SharedRound | null;
  target: string | null;
};
export type ChallengeHistory = Combination & {
  mode: ChallengeProgress["id"];
  actorId: string;
  actorName: string;
  roundId: number;
  draft?: string[];
  before: { round: Round; mirror: SharedRound | null; target: string | null };
};
