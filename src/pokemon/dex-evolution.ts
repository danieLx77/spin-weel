import { types } from "./catalog.ts";
import type { EvolutionMethod, LocalizedName } from "./dex-data.ts";

const triggers: Record<string, string> = {
  "level-up": "Ao subir de nível",
  trade: "Troca",
  "use-item": "Usar item",
  shed: "Ao evoluir Nincada, com espaço na equipe",
  spin: "Girar o treinador",
  "tower-of-darkness": "Treinar na Torre das Trevas",
  "tower-of-waters": "Treinar na Torre das Águas",
  "three-critical-hits": "Acertar três golpes críticos na mesma batalha",
  "take-damage": "Receber dano",
  "in-battle-level-up": "Subir de nível em combate",
  "agile-style-move": "Usar um movimento no estilo ágil",
  "strong-style-move": "Usar um movimento no estilo forte",
  "recoil-damage": "Receber dano de recuo",
  "use-move": "Usar movimento",
  "three-defeated-bisharp": "Derrotar três Bisharp que lideram grupos",
  "gimmighoul-coins": "Juntar moedas de Gimmighoul",
  "meltan-candies": "Usar doces de Meltan",
};

const versionName: Record<string, string> = {
  "red-blue": "Red / Blue",
  "gold-silver": "Gold / Silver",
  "ruby-sapphire": "Ruby / Sapphire",
  "diamond-pearl": "Diamond / Pearl",
  "black-white": "Black / White",
  "sun-moon": "Sun / Moon",
  "ultra-sun-ultra-moon": "Ultra Sun / Ultra Moon",
  "sword-shield": "Sword / Shield",
  "scarlet-violet": "Scarlet / Violet",
  "legends-arceus": "Legends: Arceus",
  "legends-za": "Legends: Z-A",
};

export const formatVersion = (name: string) => versionName[name] ??
  name.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");

export function evolutionLabels(method: EvolutionMethod) {
  const labels: LocalizedName[] = [];
  const add = (text: string) => labels.push([text, "pt-BR"]);
  const named = (prefix: string, value: LocalizedName | undefined) => {
    if (value) labels.push([`${prefix}${value[0]}`, value[1]]);
  };
  add(triggers[method.trigger] ?? "Método especial");
  if (method.minimum_level !== undefined) add(`nível ${method.minimum_level} ou mais`);
  named("", method.trigger_item_id);
  named("segurando ", method.held_item_id);
  if (method.minimum_happiness !== undefined) add(`amizade ≥ ${method.minimum_happiness}`);
  if (method.minimum_beauty !== undefined) add(`beleza ≥ ${method.minimum_beauty}`);
  if (method.minimum_affection !== undefined) add(`afeição ≥ ${method.minimum_affection}`);
  if (method.time_of_day === "day") add("de dia");
  else if (method.time_of_day === "night") add("à noite");
  else if (method.time_of_day) {
    const periods: Record<string, string> = { dusk: "ao anoitecer", dawn: "ao amanhecer", morning: "de manhã", evening: "ao entardecer", fullmoon: "lua cheia", "full-moon": "lua cheia" };
    const period = periods[method.time_of_day];
    if (period) add(period);
    else labels.push([method.time_of_day, "en"]);
  }
  if (method.gender_id === 1) add("fêmea");
  if (method.gender_id === 2) add("macho");
  named("em ", method.location_id);
  named("região de ", method.region_id);
  named("conhecendo ", method.known_move_id);
  named("", method.used_move_id);
  if (method.minimum_move_count !== undefined) add(`${method.minimum_move_count} usos ou mais`);
  if (method.minimum_steps !== undefined) add(`${method.minimum_steps} passos ou mais`);
  if (method.minimum_damage_taken !== undefined) add(`${method.minimum_damage_taken} pontos de dano ou mais`);
  if (method.known_move_type_id) add(`movimento do tipo ${types[method.known_move_type_id].name}`);
  if (method.party_type_id) add(`tipo ${types[method.party_type_id].name} na equipe`);
  named("na equipe: ", method.party_species_id);
  named("troca por ", method.trade_species_id);
  if (method.relative_physical_stats !== undefined) {
    const comparison = method.relative_physical_stats === 0 ? "=" : method.relative_physical_stats > 0 ? ">" : "<";
    add(`Ataque ${comparison} Defesa`);
  }
  if (method.needs_overworld_rain) add("com chuva");
  if (method.turn_upside_down) add("com o console de cabeça para baixo");
  if (method.needs_multiplayer) add("em modo multiplayer");
  if (method.near_special_rock) add("próximo da rocha especial");
  if (method.percentage_chance !== undefined) add(`chance de ${method.percentage_chance}% no jogo`);
  if (method.condition_expression || method.nature_bitmask) add("há uma condição adicional específica do jogo");
  return labels;
}
