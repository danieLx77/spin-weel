import catalog from "./catalog.json" with { type: "json" };

export const generations = [
  "I — Kanto", "II — Johto", "III — Hoenn", "IV — Sinnoh", "V — Unova",
  "VI — Kalos", "VII — Alola", "VIII — Galar", "IX — Paldea",
].map((name, index) => ({ id: index + 1, name }));

export const types = {
  normal: { name: "Normal", color: "#a8a878" },
  fire: { name: "Fogo", color: "#ee8130" },
  water: { name: "Água", color: "#6390f0" },
  electric: { name: "Elétrico", color: "#f7d02c" },
  grass: { name: "Planta", color: "#7ac74c" },
  ice: { name: "Gelo", color: "#96d9d6" },
  fighting: { name: "Lutador", color: "#c22e28" },
  poison: { name: "Venenoso", color: "#a33ea1" },
  ground: { name: "Terra", color: "#e2bf65" },
  flying: { name: "Voador", color: "#a98ff3" },
  psychic: { name: "Psíquico", color: "#f95587" },
  bug: { name: "Inseto", color: "#a6b91a" },
  rock: { name: "Pedra", color: "#b6a136" },
  ghost: { name: "Fantasma", color: "#735797" },
  dragon: { name: "Dragão", color: "#6f35fc" },
  dark: { name: "Sombrio", color: "#705746" },
  steel: { name: "Aço", color: "#b7b7ce" },
  fairy: { name: "Fada", color: "#d685ad" },
};

export type PokemonType = keyof typeof types;
export type Pokemon = {
  id: string;
  dex: number;
  name: string;
  generation: number;
  speciesGeneration: number;
  types: PokemonType[];
  sprite: string | null;
  line: number;
  stage: number;
  final: boolean;
  starter: PokemonType | null;
  legendary: boolean;
  mythical: boolean;
  ultraBeast: boolean;
  paradox: boolean;
  form: "default" | "regional" | "alternative";
};

export const allTypes = Object.keys(types) as PokemonType[];
export const starterTypes: PokemonType[] = ["grass", "fire", "water"];
export const pokedex = catalog.pokemon as Pokemon[];
export const byPokemonId = new Map(pokedex.map((pokemon) => [pokemon.id, pokemon]));
export const defaultForm = new Map(pokedex.filter((p) => p.form === "default").map((p) => [p.dex, p]));
export const spriteRoot = `https://raw.githubusercontent.com/PokeAPI/sprites/${catalog.spritesRevision}/sprites/pokemon/`;
