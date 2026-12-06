import assert from "node:assert/strict";
import { test } from "node:test";
import { allTypes, byPokemonId, defaultForm, pokedex } from "../src/pokemon/catalog.ts";
import {
  bst, defensiveProfile, evolutionOf, formsOf, getBaseStats, getBST, multiplierOrder, speciesOf,
} from "../src/pokemon/dex-data.ts";
import { evolutionLabels } from "../src/pokemon/dex-evolution.ts";
import { defaultDexFilters, queryDex } from "../src/pokemon/dex-query.ts";
import { eligiblePokemon, newGame, resolveRound, restoreGame } from "../src/pokemon/rules.ts";
import details from "../src/pokemon/dex-details.json" with { type: "json" };

const byId = (id) => byPokemonId.get(id);
const query = (filters, scope) => queryDex({ ...defaultDexFilters, ...filters }, scope);

test("as 1.025 espécies e 1.578 entradas têm associação, atributos, categorias e imagens consistentes", () => {
  assert.equal(pokedex.length, 1578);
  assert.equal(defaultForm.size, 1025);
  assert.equal(Object.keys(details.forms).length, byPokemonId.size);
  assert.equal(Object.keys(details.species).length, defaultForm.size);
  assert.equal(new Set(pokedex.map(({ id }) => id)).size, pokedex.length);
  for (const pokemon of pokedex) {
    const data = details.forms[pokemon.id];
    assert.ok(data, pokemon.id);
    assert.equal(speciesOf(pokemon).form, "default");
    assert.equal(speciesOf(pokemon).generation, pokemon.speciesGeneration);
    assert.ok(formsOf(pokemon).includes(pokemon));
    const stats = getBaseStats.get(pokemon.id);
    assert.equal(stats.length, 6);
    assert.ok(stats.every((value) => Number.isInteger(value) && value >= 1 && value <= 255));
    assert.equal(getBST(pokemon.id), bst(stats));
    assert.ok(!Object.hasOwn(data, "bst"));
    assert.ok(data.height === null || data.height > 0);
    assert.ok(data.weight === null || data.weight > 0);
    assert.ok(data.abilities.every(([name, lang, hidden]) =>
      name.length > 0 && ["en", "pt-BR"].includes(lang) && typeof hidden === "boolean"));
    assert.ok(data.art === null || /^other\/official-artwork\/\d+\.png$/.test(data.art));
    assert.ok(pokemon.sprite === null || /^(?:(?:forms|other\/home)\/)?\d+\.png$/.test(pokemon.sprite));
    const species = details.species[pokemon.dex];
    assert.ok(species.description);
    assert.ok(species.category?.[0]);
    assert.equal(data.formName === null, pokemon.form === "default");
  }
});

test("atributos, habilidades ocultas e dados físicos usam a forma certa", () => {
  assert.deepEqual(getBaseStats.get("bulbasaur"), [45, 49, 49, 65, 65, 45]);
  assert.equal(getBST("bulbasaur"), 318);
  assert.equal(getBST("charizard"), 534);
  assert.equal(getBST("charizard-mega-x"), 634);
  assert.equal(getBST("mewtwo"), 680);
  assert.equal(details.forms.bulbasaur.height, 7);
  assert.equal(details.forms.bulbasaur.weight, 69);
  assert.deepEqual(details.forms.bulbasaur.abilities, [["Overgrow", "en", false], ["Chlorophyll", "en", true]]);
  assert.equal(details.forms.bulbasaur.art, "other/official-artwork/1.png");
  assert.ok(details.forms["vulpix-alola"].abilities.some(([name]) => name === "Snow Cloak"));
  assert.equal(details.forms["vulpix-alola"].formName, "Alolan Form");
  assert.deepEqual(details.forms["darkrai-mega"].abilities, []);
});

test("pesquisa por nome, acento, número com zeros e identificador de forma", () => {
  assert.equal(query({ search: "  ÉeVeE " })[0].id, "eevee");
  assert.ok(query({ search: "#0025" }).length > 1);
  assert.ok(query({ search: "#0025" }).every(({ dex }) => dex === 25));
  assert.deepEqual(query({ search: "vulpix-alola" }).map(({ id }) => id), ["vulpix-alola"]);
  assert.deepEqual(query({ search: "não existe" }), []);
});

test("combina filtros de geração, tipo, categoria, estágio e forma e suporta todas as ordenações", () => {
  const results = query({ generation: 8, type: "dark", form: "regional", stage: "middle" });
  assert.ok(results.some(({ id }) => id === "linoone-galar"));
  assert.ok(results.every((p) => p.generation === 8 && p.types.includes("dark") && p.form === "regional" && p.stage > 1 && !p.final));
  assert.ok(query({ category: "legendary" }).every(({ legendary }) => legendary));
  assert.ok(query({ category: "paradox", generation: 9 }).some(({ id }) => id === "great-tusk"));
  assert.ok(query({ category: "mythical", type: "psychic" }).some(({ id }) => id === "mew"));
  assert.ok(query({ category: "ultraBeast", type: "rock" }).some(({ id }) => id === "nihilego"));
  const scope = [byId("eevee"), byId("charizard"), byId("mewtwo")];
  for (const [order, expected] of Object.entries({
    "number-asc": ["charizard", "eevee", "mewtwo"],
    "number-desc": ["mewtwo", "eevee", "charizard"],
    "name-asc": ["charizard", "eevee", "mewtwo"],
    "name-desc": ["mewtwo", "eevee", "charizard"],
    "bst-asc": ["eevee", "charizard", "mewtwo"],
    "bst-desc": ["mewtwo", "charizard", "eevee"],
  })) assert.deepEqual(query({ order }, scope).map(({ id }) => id), expected);
  assert.deepEqual(query({}, []), []);
});

test("efetividade usa os 18 tipos e combina fraqueza quádrupla, resistência quádrupla e imunidade", () => {
  const single = defensiveProfile(["water"]);
  assert.deepEqual(single[2], ["electric", "grass"]);
  assert.equal(single[1].length, 12);
  const charizard = defensiveProfile(byId("charizard").types);
  assert.deepEqual(charizard[4], ["rock"]);
  assert.ok(charizard[0.25].includes("grass"));
  assert.deepEqual(charizard[0], ["ground"]);
  const sableye = defensiveProfile(byId("sableye").types);
  assert.ok(sableye[0].includes("fighting") && sableye[0].includes("psychic"));
  for (const pokemon of pokedex) {
    const profile = defensiveProfile(pokemon.types);
    assert.deepEqual(new Set(multiplierOrder.flatMap((value) => profile[value])), new Set(allTypes));
    assert.equal(multiplierOrder.flatMap((value) => profile[value]).length, 18);
  }
});

test("linhas têm referências válidas, ramos, pré-evoluções e condições regionais", () => {
  for (const [line, edges] of Object.entries(details.families)) {
    const pairs = new Set();
    for (const edge of edges) {
      assert.equal(String(byId(edge.from).line), line);
      assert.equal(String(byId(edge.to).line), line);
      assert.ok(!pairs.has(`${edge.from}/${edge.to}`));
      pairs.add(`${edge.from}/${edge.to}`);
      assert.ok(edge.methods.length);
      assert.ok(edge.methods.every((method) => evolutionLabels(method).length > 0));
    }
  }
  assert.deepEqual(evolutionOf(byId("bulbasaur"), details).edges.map(({ from, to }) => [from, to]), [
    ["bulbasaur", "ivysaur"], ["ivysaur", "venusaur"],
  ]);
  assert.ok(evolutionOf(byId("magikarp"), details).edges.some(({ to }) => to === "gyarados"));
  assert.equal(evolutionOf(byId("eevee"), details).edges.filter(({ from }) => from === "eevee").length, 8);
  assert.deepEqual(evolutionOf(byId("mew"), details).edges, []);
  const obstagoon = evolutionOf(byId("obstagoon"), details).edges.find(({ to }) => to === "obstagoon");
  assert.equal(obstagoon.from, "linoone-galar");
  assert.ok(obstagoon.methods.some(({ minimum_level, time_of_day }) => minimum_level === 35 && time_of_day === "night"));
  const alola = evolutionOf(byId("raichu-alola"), details).edges.find(({ to }) => to === "raichu-alola");
  assert.ok(alola.methods.some(({ trigger_item_id, region_id }) => trigger_item_id?.[0] === "Thunder Stone" && region_id?.[0] === "Alola"));
  assert.equal(evolutionOf(byId("charizard-mega-x"), details).reference.id, "charizard");
});

test("consultar filtros e formas preserva o resultado e a elegibilidade de dados salvos no M1", () => {
  const draw = resolveRound({ ...newGame(), round: { mode: "normal", generation: 1, type: "water", result: "squirtle" } });
  const legacy = JSON.stringify(draw);
  const before = eligiblePokemon(draw).map(({ id }) => id);
  query({ search: "alola", order: "bst-desc" });
  query({ form: "regional" }, eligiblePokemon(draw));
  evolutionOf(byId("squirtle"), details);
  assert.deepEqual(eligiblePokemon(draw).map(({ id }) => id), before);
  assert.equal(JSON.stringify(draw), legacy);
  assert.deepEqual(restoreGame(legacy), draw);
});
