import type { Pokemon, PokemonType } from "./catalog.ts";
import type { Game } from "./rules.ts";

export const items = {
  great: { name: "Great Ball", quantity: 2, effect: "Na revelação, sorteie uma segunda opção. No Draft, substitua um dos candidatos." },
  master: { name: "Master Ball", quantity: 1, effect: "Antes de confirmar o Pokémon, escolha diretamente entre os elegíveis." },
  repel: { name: "Repel", quantity: 1, effect: "Antes do sorteio final, vete um Pokémon elegível até o fim da rodada." },
  flute: { name: "Poké Flute", quantity: 1, effect: "Depois da geração e antes da roleta de tipos, escolha um tipo permitido." },
  map: { name: "Town Map", quantity: 1, effect: "Antes da roleta de gerações, escolha uma geração com candidatos." },
  cable: { name: "Link Cable", quantity: 1, effect: "Entre rodadas, proponha uma troca. O destinatário decide neste dispositivo." },
} as const;

export type Item = keyof typeof items;
export const itemIds = Object.keys(items) as Item[];
export const MAX_ITEM_COUNT = 10;
export type PowerConfig = { enabled: boolean; allowances: Record<Item, { enabled: boolean; quantity: number }> };
export function defaultPowers(): PowerConfig {
  return { enabled: false, allowances: Object.fromEntries(itemIds.map((id) =>
    [id, { enabled: true, quantity: items[id].quantity }])) as PowerConfig["allowances"] };
}
export function validPowerConfig(value: unknown): value is PowerConfig {
  const config = value as PowerConfig | null;
  return !!config && typeof config.enabled === "boolean" && !!config.allowances && itemIds.every((id) => {
    const allowance = config.allowances[id];
    return !!allowance && typeof allowance.enabled === "boolean" && Number.isInteger(allowance.quantity) &&
      allowance.quantity >= 0 && allowance.quantity <= MAX_ITEM_COUNT;
  });
}

export type Trade = { target?: string; offer?: string; request?: string; proposed?: boolean };
export type PowerOperation = {
  id: string;
  item: Item;
  owner: string;
  actor: string;
  authorized: boolean;
  selection?: string;
  alternative?: string;
  trade?: Trade;
};
export type PowerValue = { pokemon?: string[]; generation?: number; type?: PokemonType };
export type PowerUse = {
  id: string;
  item: Item;
  owner: string;
  actor: string;
  beneficiary: string;
  names: { owner: string; actor: string; beneficiary: string };
  phase: "generation" | "type" | "selection" | "revealed" | "between";
  date: string;
  confirmationCount: number;
  before?: PowerValue;
  after?: PowerValue;
  trade?: { offer: string; request: string };
};
export type PowerState = { config: PowerConfig; operation?: PowerOperation; uses: PowerUse[] };
export type RoundPowers = { uses: string[]; veto?: string; master?: true };

export function powerIdentity(game: Game, pokemon: Pokemon) {
  const repeats = game.challenge?.settings.useRepeatFilters ?? true;
  return (repeats && (game.filters.uniqueTeam || game.filters.uniqueAcrossTeams)) ||
    game.challenge?.settings.mirrorUnique ? String(pokemon.dex) : pokemon.id;
}
