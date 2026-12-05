#!/usr/bin/env python3
"""Build the versioned Pokémon catalog from the PokéAPI data and sprite indexes."""
import argparse
from collections import defaultdict
import csv
from functools import cache
import io
import json
from pathlib import Path
from urllib.request import urlopen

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


def fetch(url):
    with urlopen(url, timeout=45) as response:
        return response.read().decode("utf-8-sig")


def table(rows, key="id"):
    return {row[key]: row for row in rows}


def group(rows, key):
    grouped = defaultdict(list)
    for row in rows:
        grouped[row[key]].append(row)
    return grouped


def build(data_revision, sprites_revision, csv_dir):
    def read(name):
        filename = f"{name}.csv"
        source = (csv_dir / filename).read_text(encoding="utf-8-sig") if csv_dir else fetch(
            f"https://raw.githubusercontent.com/PokeAPI/pokeapi/{data_revision}/data/v2/csv/{filename}"
        )
        return list(csv.DictReader(io.StringIO(source)))

    def tree(revision):
        return table(json.loads(fetch(
            f"https://api.github.com/repos/PokeAPI/sprites/git/trees/{revision}"
        ))["tree"], "path")

    sprites = tree(tree(sprites_revision)["sprites"]["sha"])
    sprites = tree(sprites["pokemon"]["sha"])
    home = tree(tree(sprites["other"]["sha"])["home"]["sha"])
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

    @cache
    def stage(form_id):
        return 1 + max((stage(parent) for parent in incoming[form_id]), default=0)

    starters = {dex: kind for trio in STARTERS for dex, kind in zip(trio, ("grass", "fire", "water"))}
    result = []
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
    result.sort(key=lambda row: (row["dex"], row["form"] != "default", row["id"]))
    assert len({row["id"] for row in result}) == len(result)
    assert all(row["types"] for row in result)
    assert sum(row["starter"] is not None for row in result) == 27
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-revision", default=DATA_REVISION)
    parser.add_argument("--sprites-revision", default=SPRITES_REVISION)
    parser.add_argument("--csv-dir", type=Path, help="Use CSVs already downloaded for this revision.")
    args = parser.parse_args()
    entries = build(args.data_revision, args.sprites_revision, args.csv_dir)
    output = Path(__file__).resolve().parents[1] / "src/pokemon/catalog.json"
    records = ",\n".join("    " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in entries)
    output.write_text(
        '{\n  "dataRevision": ' + json.dumps(args.data_revision) +
        ',\n  "spritesRevision": ' + json.dumps(args.sprites_revision) +
        ',\n  "pokemon": [\n' + records + "\n  ]\n}\n", encoding="utf-8"
    )
    print(f"{len(entries)} Pokémon e formas em {output.name}.")
