import { pokedex, type Pokemon, type PokemonType } from "./catalog.ts";
import { getBST } from "./dex-data.ts";

export const dexOrders = {
  "number-asc": "Número crescente",
  "number-desc": "Número decrescente",
  "name-asc": "Nome A–Z",
  "name-desc": "Nome Z–A",
  "bst-desc": "Maior BST",
  "bst-asc": "Menor BST",
} as const;
export type DexOrder = keyof typeof dexOrders;
export type DexFilters = {
  search: string;
  generation: number;
  type: "" | PokemonType;
  category: "" | "legendary" | "mythical" | "ultraBeast" | "paradox";
  stage: "" | "first" | "middle" | "last" | "single";
  form: "" | Pokemon["form"];
  order: DexOrder;
};
export const defaultDexFilters: DexFilters = {
  search: "", generation: 0, type: "", category: "", stage: "", form: "", order: "number-asc",
};

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });
const searchNames = new Map(pokedex.map((pokemon) => [pokemon.id, fold(`${pokemon.name} ${pokemon.id}`)]));
const stages = {
  first: (p: Pokemon) => p.stage === 1 && !p.final,
  middle: (p: Pokemon) => p.stage > 1 && !p.final,
  last: (p: Pokemon) => p.stage > 1 && p.final,
  single: (p: Pokemon) => p.stage === 1 && p.final,
};

export function queryDex(filters: DexFilters, scope?: readonly Pokemon[]) {
  const term = fold(filters.search);
  const number = term.match(/^#?(\d+)$/);
  const direction = filters.order.endsWith("desc") ? -1 : 1;
  const sortBy = filters.order.split("-")[0];
  return (scope ?? pokedex).filter((pokemon) =>
    (!term || (number ? pokemon.dex === Number(number[1]) : searchNames.get(pokemon.id)?.includes(term))) &&
    (!filters.generation || pokemon.generation === filters.generation) &&
    (!filters.type || pokemon.types.includes(filters.type)) &&
    (!filters.category || pokemon[filters.category]) &&
    (!filters.form || pokemon.form === filters.form) &&
    (!filters.stage || stages[filters.stage](pokemon)),
  ).sort((a, b) => {
    const comparison = sortBy === "name" ? collator.compare(a.name, b.name)
      : sortBy === "bst" ? getBST(a.id) - getBST(b.id)
        : a.dex - b.dex;
    return direction * comparison || a.dex - b.dex || Number(a.form !== "default") - Number(b.form !== "default")
      || collator.compare(a.id, b.id);
  });
}
