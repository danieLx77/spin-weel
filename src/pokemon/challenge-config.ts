import { allTypes, generations, type PokemonType } from "./catalog.ts";

import { validPowerConfig, type PowerConfig } from "./power-state.ts";

export const challenges = {
  classic: { name: "Clássico", icon: "◉", description: "Sorteie iniciais e Pokémon pelas regras habituais." },
  draft: { name: "Draft", icon: "▦", description: "Sorteie candidatos diferentes e escolha um nas rodadas normais." },
  monotype: { name: "Monotype", icon: "◈", description: "Cada equipe compartilha um tipo, primário ou secundário." },
  rainbow: { name: "Rainbow", icon: "◒", description: "Os tipos usados na equipe deixam de estar disponíveis." },
  regional: { name: "Regional", icon: "◎", description: "Cada equipe joga com uma geração de introdução fixa." },
  little: { name: "Little Cup", icon: "↟", description: "Somente Pokémon no primeiro estágio que ainda evoluem." },
  legendary: { name: "Legendary", icon: "✦", description: "Forme equipes de lendários, míticos ou ambos." },
  mirror: { name: "Mirror", icon: "◫", description: "Compartilhe geração e tipo e sorteie Pokémon individualmente." },
  rival: { name: "Rival", icon: "⇄", description: "Gire as roletas para a equipe de outro jogador." },
  nuzlocke: { name: "Nuzlocke", icon: "◆", description: "Aceite o primeiro resultado válido de cada rodada." },
  custom: { name: "Personalizado", icon: "⚙", description: "Combine regras compatíveis e salve sua configuração." },
} as const;

export type ChallengeId = keyof typeof challenges;
type AssignmentMethod = "random" | "manual";
export type ChallengeSettings = {
  draft: number;
  monotype: boolean;
  typeMethod: AssignmentMethod;
  sameType: boolean;
  typeChoices: Record<string, PokemonType>;
  rainbow: "off" | "primary" | "all";
  regional: boolean;
  generationMethod: AssignmentMethod;
  sameGeneration: boolean;
  uniqueGenerations: boolean;
  generationChoices: Record<string, number>;
  little: boolean;
  category: "any" | "legendary" | "mythical" | "both";
  mirror: boolean;
  mirrorUnique: boolean;
  rival: "off" | "circle" | "manual";
  forced: boolean;
  useRepeatFilters: boolean;
};

export function challengeDefaults(id: ChallengeId): ChallengeSettings {
  return {
    draft: id === "draft" ? 3 : 0,
    monotype: id === "monotype", typeMethod: "random", sameType: false, typeChoices: {},
    rainbow: id === "rainbow" ? "all" : "off",
    regional: id === "regional", generationMethod: "random", sameGeneration: false, uniqueGenerations: false,
    generationChoices: {}, little: id === "little", category: id === "legendary" ? "both" : "any",
    mirror: id === "mirror", mirrorUnique: false, rival: id === "rival" ? "circle" : "off",
    forced: id === "nuzlocke", useRepeatFilters: true,
  };
}

export const isChallengeId = (value: unknown): value is ChallengeId =>
  typeof value === "string" && Object.hasOwn(challenges, value);

function isMap(value: unknown, valid: (entry: unknown) => boolean): boolean {
  return !!value && typeof value === "object" && !Array.isArray(value) && Object.values(value).every(valid);
}

export function isChallengeSettings(value: unknown): value is ChallengeSettings {
  if (!value || typeof value !== "object") return false;
  const v = value as ChallengeSettings;
  return Number.isInteger(v.draft) && (v.draft === 0 || v.draft >= 2 && v.draft <= 5) &&
    [v.monotype, v.sameType, v.regional, v.sameGeneration, v.uniqueGenerations, v.little, v.mirror,
      v.mirrorUnique, v.forced, v.useRepeatFilters].every((entry) => typeof entry === "boolean") &&
    ["random", "manual"].includes(v.typeMethod) && ["random", "manual"].includes(v.generationMethod) &&
    ["off", "primary", "all"].includes(v.rainbow) && ["any", "legendary", "mythical", "both"].includes(v.category) &&
    ["off", "circle", "manual"].includes(v.rival) &&
    isMap(v.typeChoices, (entry) => allTypes.includes(entry as PokemonType)) &&
    isMap(v.generationChoices, (entry) => generations.some(({ id }) => id === entry));
}

export type ChallengePreset = { id: string; name: string; settings: ChallengeSettings; powers?: PowerConfig };
export const PRESET_KEY = "volta:pokemon:challenge-presets:v1";

export function readPresets(raw: string | null): ChallengePreset[] {
  const presets: unknown = JSON.parse(raw ?? "[]");
  if (!Array.isArray(presets) || !presets.every((preset) => preset && typeof preset.id === "string" &&
      typeof preset.name === "string" && !!preset.name.trim() && preset.name.length <= 60 &&
      isChallengeSettings(preset.settings) && (preset.powers === undefined || validPowerConfig(preset.powers))) || new Set(presets.map(({ id }) => id)).size !== presets.length) {
    throw new Error("Os presets salvos não puderam ser lidos.");
  }
  return presets;
}

export function savePreset(presets: ChallengePreset[], preset: ChallengePreset) {
  const name = preset.name.trim();
  if (!name || name.length > 60) return presets;
  const next = { ...preset, name };
  return presets.some(({ id }) => id === preset.id)
    ? presets.map((entry) => entry.id === preset.id ? next : entry)
    : [...presets, next];
}
