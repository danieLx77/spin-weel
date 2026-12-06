#!/usr/bin/env python3
"""Build the Pokémon catalog and Pokédex data from revision-pinned PokéAPI tables."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
from functools import cache
import io
import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

DATA_REVISION = "5787c890a4d0650e4c624bf1d17e5e7286b4500c"
SPRITES_REVISION = "d7b009d97244ac1454f6ef44ed808ad5b9f8edab"
STARTERS = (
    (1, 4, 7), (152, 155, 158), (252, 255, 258), (387, 390, 393),
    (495, 498, 501), (650, 653, 656), (722, 725, 728), (810, 813, 816),
    (906, 909, 912),
)
ULTRA_BEASTS = {793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806}
PARADOX = {*range(984, 996), *range(1005, 1011), *range(1020, 1024)}
REGIONS = {"alola", "galar", "hisui", "paldea"}
ENGLISH = "9"
PORTUGUESE = "13"
COLORS = dict(zip(
    ("black", "blue", "brown", "gray", "green", "pink", "purple", "red", "white", "yellow"),
    ("preta", "azul", "marrom", "cinza", "verde", "rosa", "roxa", "vermelha", "branca", "amarela"),
))
HABITATS = {
    "cave": "cavernas", "forest": "florestas", "grassland": "campos", "mountain": "montanhas",
    "rough-terrain": "terrenos acidentados", "sea": "mares", "urban": "áreas urbanas",
    "waters-edge": "margens de rios e lagos",
}
SHAPES = {
    "ball": "corpo arredondado", "squiggle": "corpo alongado", "fish": "corpo semelhante ao de um peixe",
    "arms": "braços e sem pernas", "blob": "corpo de contorno irregular", "upright": "postura ereta e cauda",
    "legs": "pernas e sem braços", "quadruped": "quatro patas", "wings": "um par de asas",
    "tentacles": "tentáculos", "heads": "várias cabeças", "humanoid": "forma humanoide",
    "bug-wings": "vários pares de asas", "armor": "corpo segmentado",
}
TABLES = """
    pokemon_species pokemon_species_names pokemon_form_names pokemon pokemon_forms version_groups types
    pokemon_types pokemon_form_types pokemon_evolution pokemon_stats pokemon_abilities ability_names
    abilities type_efficacy evolution_triggers items item_names location_names moves move_names region_names
    pokemon_habitats pokemon_colors pokemon_shapes
""".split()


def fetch(url):
    token = os.environ.get("GH_TOKEN") if url.startswith("https://api.github.com/") else None
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    with urlopen(Request(url, headers=headers), timeout=45) as response:
        return response.read().decode("utf-8-sig")


def table(rows, key="id"):
    return {row[key]: row for row in rows}


def group(rows, key):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row[key]].append(row)
    return grouped


def localized(rows, key, field, fallback=None):
    result = {}
    for language in (ENGLISH, PORTUGUESE):
        for row in rows:
            if row["local_language_id"] == language and row[field]:
                result[row[key]] = [row[field], "pt-BR" if language == PORTUGUESE else "en"]
    for identifier, row in (fallback or {}).items():
        result.setdefault(identifier, [row["identifier"].replace("-", " ").title(), "en"])
    return result


def species_note(row, colors, shapes, habitats):
    color = COLORS.get(colors.get(row["color_id"]))
    shape = SHAPES.get(shapes.get(row["shape_id"]))
    habitat = HABITATS.get(habitats.get(row["habitat_id"]))
    parts = []
    if shape and color:
        parts.append(f"A espécie é classificada com {shape} e cor predominante {color}.")
    elif color:
        parts.append(f"A cor predominante da espécie é {color}.")
    if habitat:
        parts.append(f"Seu habitat registrado inclui {habitat}.")
    if row["is_baby"] == "1":
        parts.append("A espécie é classificada como Pokémon bebê.")
    return " ".join(parts)


def evolution_method(row, triggers, versions, names, type_names):
    method = {"trigger": triggers[row["evolution_trigger_id"]]["identifier"]}
    if row["version_group_id"] in versions:
        method["version"] = versions[row["version_group_id"]]["identifier"]
    for key in (
        "minimum_level", "minimum_happiness", "minimum_beauty", "minimum_affection", "minimum_move_count",
        "minimum_steps", "minimum_damage_taken", "relative_physical_stats", "percentage_chance", "gender_id",
    ):
        if row[key] != "":
            method[key] = int(row[key])
    for key in ("time_of_day", "condition_expression"):
        if row[key]:
            method[key] = row[key]
    for key in ("needs_overworld_rain", "turn_upside_down", "needs_multiplayer", "near_special_rock", "nature_bitmask"):
        if row[key] and row[key] != "0":
            method[key] = True
    for key, lookup in names.items():
        if row[key] in lookup:
            method[key] = lookup[row[key]]
    for key in ("known_move_type_id", "party_type_id"):
        if row[key] in type_names:
            method[key] = type_names[row[key]]
    return method


def save_sections(path, data):
    def encoded(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    def section(name, values):
        if isinstance(values, list):
            rows = ",\n".join("    " + encoded(value) for value in values)
            return f'  "{name}": [\n{rows}\n  ]'
        rows = ",\n".join(f"    {encoded(str(key))}: {encoded(value)}" for key, value in values.items())
        return f'  "{name}": {{\n{rows}\n  }}'

    content = ",\n".join(section(name, values) for name, values in data.items())
    path.write_text("{\n" + content + "\n}\n", encoding="utf-8")


def build(data_revision, sprites_revision, csv_dir):
    def load(name):
        filename = f"{name}.csv"
        source = (csv_dir / filename).read_text(encoding="utf-8-sig") if csv_dir else fetch(
            f"https://raw.githubusercontent.com/PokeAPI/pokeapi/{data_revision}/data/v2/csv/{filename}"
        )
        return list(csv.DictReader(io.StringIO(source)))

    with ThreadPoolExecutor(max_workers=8) as pool:
        tables = dict(zip(TABLES, pool.map(load, TABLES)))
    read = tables.__getitem__

    def tree(revision):
        return table(json.loads(fetch(
            f"https://api.github.com/repos/PokeAPI/sprites/git/trees/{revision}"
        ))["tree"], "path")

    sprites = tree(tree(sprites_revision)["sprites"]["sha"])
    sprites = tree(sprites["pokemon"]["sha"])
    other = tree(sprites["other"]["sha"])
    home = tree(other["home"]["sha"])
    artwork = tree(other["official-artwork"]["sha"])
    form_sprites = tree(sprites["forms"]["sha"]) if "forms" in sprites else {}

    def sprite_path(form, default):
        pokemon_image = form["pokemon_id"] + ".png"
        form_image = form["id"] + ".png"
        if not default and form["is_default"] == "0":
            return "forms/" + form_image if form_image in form_sprites else None
        if pokemon_image in sprites:
            return pokemon_image
        if pokemon_image in home:
            return "other/home/" + pokemon_image
        return None

    species = table(row for row in read("pokemon_species") if 1 <= int(row["generation_id"]) <= 9)
    species_names = table(
        (row for row in read("pokemon_species_names") if row["local_language_id"] == "9"),
        "pokemon_species_id",
    )
    forms_names = table(
        (row for row in read("pokemon_form_names") if row["local_language_id"] == "9"),
        "pokemon_form_id",
    )
    pokemon = table(row for row in read("pokemon") if row["species_id"] in species)
    forms = table(row for row in read("pokemon_forms") if row["pokemon_id"] in pokemon)
    versions = table(read("version_groups"))
    type_names = {row["id"]: row["identifier"] for row in read("types") if int(row["id"]) <= 18}
    pokemon_types = group(read("pokemon_types"), "pokemon_id")
    form_types = group(read("pokemon_form_types"), "pokemon_form_id")

    def region(form):
        prefix = form["form_identifier"].split("-")[0]
        return prefix if prefix in REGIONS else None

    def species_id(form):
        return pokemon[form["pokemon_id"]]["species_id"]

    default_forms = {
        species_id(form): form["id"] for form in forms.values()
        if form["is_default"] == "1" and pokemon[form["pokemon_id"]]["is_default"] == "1"
    }
    assert set(default_forms) == set(species), "Toda espécie precisa de uma forma padrão."
    regional_forms = {(species_id(form), region(form)): form["id"]
                      for form in forms.values() if region(form)}
    incoming = defaultdict(set)
    outgoing = defaultdict(set)
    evolution_rows = []
    for row in read("pokemon_evolution"):
        child = row["evolved_species_id"]
        if child not in species:
            continue
        parent = species[child]["evolves_from_species_id"]
        if parent not in species:
            continue
        source = row["required_pokemon_form_id"]
        target = row["evolved_pokemon_form_id"]
        # Some rows use the default Pokémon ID to represent its default form.
        if source == parent:
            source = default_forms[parent]
        if target == child:
            target = default_forms[child]
        target = target or default_forms[child]
        if not source:
            target_region = region(forms[target])
            source = regional_forms.get((parent, target_region), default_forms[parent])
        incoming[target].add(source)
        outgoing[source].add(target)
        evolution_rows.append((source, target, row))

    @cache
    def stage(form_id):
        return 1 + max((stage(parent) for parent in incoming[form_id]), default=0)

    starters = {dex: kind for trio in STARTERS for dex, kind in zip(trio, ("grass", "fire", "water"))}
    result = []
    descriptors = {}
    form_ids = {}
    for form in forms.values():
        dex = species_id(form)
        entry = species[dex]
        form_id = form["id"]
        default_id = default_forms[dex]
        default = form_id == default_id
        generation = entry["generation_id"] if default else versions[
            form["introduced_in_version_group_id"]
        ]["generation_id"]
        if not 1 <= int(generation) <= 9:
            continue
        types = form_types[form_id] or pokemon_types[form["pokemon_id"]]
        types = [type_names[row["type_id"]] for row in sorted(types, key=lambda row: row["slot"])
                 if row["type_id"] in type_names]
        if not types:
            continue
        name = species_names[dex]["name"]
        qualifier = None
        if not default:
            label = forms_names.get(form_id, {})
            qualifier = label.get("form_name") or form["form_identifier"].replace("-", " ").title()
            name = label.get("pokemon_name") or f"{name} ({qualifier})"
        related_form = form_id
        if not default and not region(form) and not incoming[form_id] and not outgoing[form_id]:
            # Appearance and battle variants inherit their species' stage unless
            # the evolution table defines a separate path for the variant.
            related_form = default_id
        result.append({
            "id": form["identifier"],
            "dex": int(dex),
            "name": name,
            "generation": int(generation),
            "speciesGeneration": int(entry["generation_id"]),
            "types": types,
            "sprite": sprite_path(form, default),
            "line": int(entry["evolution_chain_id"]),
            "stage": stage(related_form),
            "final": not outgoing[related_form],
            "starter": starters.get(int(dex)) if default else None,
            "legendary": entry["is_legendary"] == "1",
            "mythical": entry["is_mythical"] == "1",
            "ultraBeast": int(dex) in ULTRA_BEASTS,
            "paradox": int(dex) in PARADOX,
            "form": "default" if default else "regional" if region(form) else "alternative",
        })
        descriptors[form["identifier"]] = (form["pokemon_id"], qualifier, form["is_default"] == "1")
        form_ids[form_id] = form["identifier"]
    result.sort(key=lambda row: (row["dex"], row["form"] != "default", row["id"]))
    assert len({row["id"] for row in result}) == len(result)
    assert all(row["types"] for row in result)
    assert sum(row["starter"] is not None for row in result) == 27
    stats_by_pokemon = group(read("pokemon_stats"), "pokemon_id")
    abilities_by_pokemon = group(read("pokemon_abilities"), "pokemon_id")
    ability_names = localized(read("ability_names"), "ability_id", "name", table(read("abilities")))
    genera = localized(read("pokemon_species_names"), "pokemon_species_id", "genus")
    colors, shapes, habitats = (
        {row["id"]: row["identifier"] for row in read(name)}
        for name in ("pokemon_colors", "pokemon_shapes", "pokemon_habitats")
    )
    species_details = {
        dex: {
            "category": genera.get(dex),
            "description": species_note(row, colors, shapes, habitats),
        }
        for dex, row in sorted(species.items(), key=lambda pair: int(pair[0]))
    }
    assert len(species_details) == len(default_forms)
    stats = []
    details = {}
    for entry in result:
        identifier = entry["id"]
        pokemon_id, qualifier, representative = descriptors[identifier]
        pokemon_row = pokemon[pokemon_id]
        attributes = {int(row["stat_id"]): int(row["base_stat"]) for row in stats_by_pokemon[pokemon_id]}
        assert set(attributes) == set(range(1, 7)) and all(1 <= value <= 255 for value in attributes.values()), identifier
        stats.append([attributes[i] for i in range(1, 7)])
        abilities = sorted(abilities_by_pokemon[pokemon_id], key=lambda row: int(row["slot"]))
        assert len({row["slot"] for row in abilities}) == len(abilities), identifier
        # A cosmetic form with its own sprite keeps that image ahead of shared art.
        official = representative and pokemon_id + ".png" in artwork
        details[identifier] = {
            "formName": qualifier,
            "height": int(pokemon_row["height"]) or None,
            "weight": int(pokemon_row["weight"]) or None,
            "abilities": [[*ability_names[row["ability_id"]], row["is_hidden"] == "1"] for row in abilities],
            "art": f"other/official-artwork/{pokemon_id}.png" if official else None,
        }

    move_names = localized(read("move_names"), "move_id", "name", table(read("moves")))
    item_names = localized(read("item_names"), "item_id", "name", table(read("items")))
    fallbacks = {
        "location_id": localized(read("location_names"), "location_id", "name"),
        "region_id": localized(read("region_names"), "region_id", "name"),
        **{key: item_names for key in ("trigger_item_id", "held_item_id")},
        **{key: move_names for key in ("known_move_id", "used_move_id")},
        **{key: {dex: [row["name"], "en"] for dex, row in species_names.items()}
           for key in ("party_species_id", "trade_species_id")},
    }
    triggers = table(read("evolution_triggers"))
    pairs = {}
    for source, target, row in evolution_rows:
        if source not in form_ids or target not in form_ids:
            continue
        pair = (form_ids[source], form_ids[target])
        methods = pairs.setdefault(pair, [])
        method = evolution_method(row, triggers, versions, fallbacks, type_names)
        if method not in methods:
            methods.append(method)
    entries_by_id = {entry["id"]: entry for entry in result}
    families = defaultdict(list)
    for (source, target), methods in sorted(pairs.items(), key=lambda pair: (
        entries_by_id[pair[0][0]]["stage"], entries_by_id[pair[0][0]]["dex"],
        entries_by_id[pair[0][1]]["dex"], pair[0],
    )):
        line = entries_by_id[source]["line"]
        assert line == entries_by_id[target]["line"] and source != target
        families[line].append({"from": source, "to": target, "methods": methods})
    factors = {
        (type_names[row["damage_type_id"]], type_names[row["target_type_id"]]): int(row["damage_factor"])
        for row in read("type_efficacy")
        if row["damage_type_id"] in type_names and row["target_type_id"] in type_names
    }
    assert len(factors) == len(type_names) ** 2 and set(factors.values()) <= {0, 50, 100, 200}
    chart = {attack: {defense: factors[attack, defense] for defense in type_names.values()}
             for attack in type_names.values()}
    return result, {"stats": stats, "efficacy": chart}, {
        "forms": details, "species": species_details, "families": families,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-revision", default=DATA_REVISION)
    parser.add_argument("--sprites-revision", default=SPRITES_REVISION)
    parser.add_argument("--csv-dir", type=Path, help="Use CSVs already downloaded for this revision.")
    args = parser.parse_args()
    entries, index, details = build(args.data_revision, args.sprites_revision, args.csv_dir)
    output = Path(__file__).resolve().parents[1] / "src/pokemon/catalog.json"
    records = ",\n".join("    " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in entries)
    output.write_text(
        '{\n  "dataRevision": ' + json.dumps(args.data_revision) +
        ',\n  "spritesRevision": ' + json.dumps(args.sprites_revision) +
        ',\n  "pokemon": [\n' + records + "\n  ]\n}\n", encoding="utf-8"
    )
    for filename, data in (("dex-index.json", index), ("dex-details.json", details)):
        save_sections(output.with_name(filename), data)
    print(f"{len(entries)} Pokémon e formas em {output.name}.")
