import index from "./dex-index.json" with { type: "json" };
import { allTypes, byPokemonId, defaultForm, pokedex, type Pokemon, type PokemonType } from "./catalog.ts";

export type LocalizedName = [text: string, lang: "en" | "pt-BR"];
export type FormDetails = {
  formName: string | null;
  height: number | null;
  weight: number | null;
  abilities: [name: string, lang: LocalizedName[1], hidden: boolean][];
  art: string | null;
};

export type EvolutionMethod = {
  trigger: string;
  version?: string;
  minimum_level?: number;
  minimum_happiness?: number;
  minimum_beauty?: number;
  minimum_affection?: number;
  minimum_move_count?: number;
  minimum_steps?: number;
  minimum_damage_taken?: number;
  relative_physical_stats?: number;
  percentage_chance?: number;
  gender_id?: number;
  time_of_day?: string;
  condition_expression?: string;
  needs_overworld_rain?: boolean;
  turn_upside_down?: boolean;
  needs_multiplayer?: boolean;
  near_special_rock?: boolean;
  nature_bitmask?: boolean;
  trigger_item_id?: LocalizedName;
  held_item_id?: LocalizedName;
  known_move_id?: LocalizedName;
  used_move_id?: LocalizedName;
  location_id?: LocalizedName;
  region_id?: LocalizedName;
  party_species_id?: LocalizedName;
  trade_species_id?: LocalizedName;
  known_move_type_id?: PokemonType;
  party_type_id?: PokemonType;
};

export type EvolutionEdge = { from: string; to: string; methods: EvolutionMethod[] };
export type DexDetails = {
  forms: Record<string, FormDetails>;
  species: Record<string, { category: LocalizedName | null; description: string }>;
  families: Record<string, EvolutionEdge[]>;
};

export const statNames = ["HP", "Ataque", "Defesa", "Ataque Especial", "Defesa Especial", "Velocidade"];
export const BASE_STAT_SCALE = 255;
export const getBaseStats = new Map(pokedex.map(({ id }, i) => [id, index.stats[i]]));
export const bst = (stats: readonly number[]) => stats.reduce((total, value) => total + value, 0);
export const getBST = (id: string) => bst(getBaseStats.get(id) ?? []);

export const dexNumber = ({ dex }: Pick<Pokemon, "dex">) => `#${String(dex).padStart(4, "0")}`;

const dexForms = new Map<number, Pokemon[]>();
for (const pokemon of pokedex) {
  const family = dexForms.get(pokemon.dex) ?? [];
  family.push(pokemon);
  dexForms.set(pokemon.dex, family);
}
export const formsOf = (pokemon: Pokemon) => dexForms.get(pokemon.dex) ?? [];
export const speciesOf = (pokemon: Pokemon) => defaultForm.get(pokemon.dex) ?? pokemon;

export const multiplierOrder = [4, 2, 1, 0.5, 0.25, 0] as const;
export type Multiplier = typeof multiplierOrder[number];
export const typeEffectiveness = (attack: PokemonType, defense: PokemonType) => index.efficacy[attack][defense] / 100;
export function defensiveProfile(defending: readonly PokemonType[]) {
  const buckets: Record<Multiplier, PokemonType[]> = { 4: [], 2: [], 1: [], 0.5: [], 0.25: [], 0: [] };
  for (const attack of allTypes) {
    const value = defending.reduce((multiplier, defense) => multiplier * typeEffectiveness(attack, defense), 1);
    buckets[value as Multiplier].push(attack);
  }
  return buckets;
}

export function evolutionOf(pokemon: Pokemon, details: DexDetails) {
  const edges = details.families[pokemon.line] ?? [];
  const hasPath = (id: string) => edges.some((edge) => edge.from === id || edge.to === id);
  const reference = pokemon.form === "alternative" && !hasPath(pokemon.id) ? speciesOf(pokemon) : pokemon;
  return {
    reference,
    edges: edges.map((edge) => ({ ...edge, source: byPokemonId.get(edge.from)!, target: byPokemonId.get(edge.to)! })),
    hasPath: hasPath(reference.id),
  };
}
