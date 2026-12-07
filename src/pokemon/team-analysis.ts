import { allTypes, byPokemonId, generations, type Pokemon, type PokemonType } from "./catalog.ts";
import { bst, defensiveProfile, getBaseStats, multiplierOrder, statNames, typeEffectiveness, type Multiplier } from "./dex-data.ts";
import type { Player } from "./rules.ts";

type Member = { drawId: string; pokemon: Pokemon; stats: readonly number[]; bst: number };
const percentage = (count: number, size: number) => size ? count / size : 0;

function measure(members: Member[], value: (member: Member) => number) {
  const total = members.reduce((sum, member) => sum + value(member), 0);
  const values = members.map(value);
  const max = values.length ? Math.max(...values) : null;
  const min = values.length ? Math.min(...values) : null;
  return {
    total, average: values.length ? total / values.length : null, max, min,
    highest: members.filter((member) => value(member) === max),
    lowest: members.filter((member) => value(member) === min),
  };
}

export function summarizeRoster(team: Player["team"]) {
  const members: Member[] = team.map(({ drawId, pokemonId }) => {
    // Team members are validated by the Pokémon state reader, including their forms.
    const pokemon = byPokemonId.get(pokemonId)!;
    const stats = getBaseStats.get(pokemonId)!;
    return { drawId, pokemon, stats, bst: bst(stats) };
  });
  return { members, bst: measure(members, (member) => member.bst) };
}

export function analyzeTeam(team: Player["team"]) {
  const roster = summarizeRoster(team);
  const { members } = roster;
  const size = members.length;
  const stats = statNames.map((name, index) => ({
    name, ...measure(members, (member) => member.stats[index]),
  }));
  const distribution = allTypes.map((type) => {
    const matches = members.filter(({ pokemon }) => pokemon.types.includes(type));
    return { type, members: matches, count: matches.length, share: percentage(matches.length, size) };
  }).sort((left, right) => right.count - left.count || allTypes.indexOf(left.type) - allTypes.indexOf(right.type));
  const generationDistribution = generations.map(({ id, name }) => {
    const matches = members.filter(({ pokemon }) => pokemon.generation === id);
    return { id, name, members: matches, count: matches.length, share: percentage(matches.length, size) };
  });

  const profiles = members.map(({ pokemon }) => defensiveProfile(pokemon.types));
  const defense = allTypes.map((attack) => {
    const buckets: Record<Multiplier, Member[]> = { 4: [], 2: [], 1: [], 0.5: [], 0.25: [], 0: [] };
    const cells = profiles.map((profile, index) => {
      const multiplier = multiplierOrder.find((value) => profile[value].includes(attack))!;
      buckets[multiplier].push(members[index]);
      return multiplier;
    });
    return {
      attack, cells, buckets, weak: buckets[4].length + buckets[2].length,
      resistant: buckets[0.5].length + buckets[0.25].length,
    };
  });

  const coverage = allTypes.map((defending) => {
    const matching = members.flatMap((member) => {
      const attacks = [...new Set(member.pokemon.types)].filter((attack) => typeEffectiveness(attack, defending) > 1);
      return attacks.length ? [{ member, attacks }] : [];
    });
    return { defending, matching };
  });
  return {
    ...roster, size, stats, distribution, generationDistribution, defense, coverage,
    typeCount: distribution.filter(({ count }) => count > 0).length,
    generationCount: generationDistribution.filter(({ count }) => count > 0).length,
    sharedWeaknesses: defense.filter(({ weak }) => weak > 1).sort((left, right) => right.weak - left.weak),
    resisted: defense.filter(({ resistant }) => resistant > 0),
    immune: defense.filter(({ buckets }) => buckets[0].length > 0),
    covered: coverage.filter(({ matching }) => matching.length > 0).map(({ defending }) => defending),
    uncovered: size ? coverage.filter(({ matching }) => !matching.length).map(({ defending }) => defending) : [],
  };
}

export type TeamAnalysis = ReturnType<typeof analyzeTeam>;
export type AnalyzedMember = TeamAnalysis["members"][number];

export function comparisonPlayers(players: readonly Player[], firstId: string, secondId: string) {
  const first = players.find(({ id }) => id === firstId) ?? players[0];
  const second = players.find(({ id }) => id === secondId && id !== first?.id) ??
    players.find(({ id }) => id !== first?.id);
  return { first, second };
}
