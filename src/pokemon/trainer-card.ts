import { spriteRoot, types, type Pokemon } from "./catalog.ts";
import { regionTheme, regions } from "./regions.ts";
import { avatarSize, getAvatarArt } from "./trainer-avatar-art.ts";
import { trainerColor } from "./trainers.ts";
import { formatBST, roster, type TrainerSnapshot } from "./trainer-history.ts";

export const cardStyles = { classic: "Clássico", modern: "Moderno", regional: "Regional" } as const;
export type CardStyle = keyof typeof cardStyles;
type Team = TrainerSnapshot["teams"][number];
type CardTeam = { team: Team; start: number; slots: number };
export type CardPage = { sections: CardTeam[]; joint: boolean };
const SLOTS = 6;
const WIDTH = 600;
const HEIGHT = 456;
const HEADER = 76;
const FOOTER = 37;

export function cardPages(record: TrainerSnapshot, playerId?: string): CardPage[] {
  const teams = playerId ? record.teams.filter((team) => team.playerId === playerId) : record.teams;
  const pages: CardPage[] = [];
  for (let column = 0; column < teams.length; column += 2) {
    const pair = teams.slice(column, column + 2);
    for (let start = 0; start < record.capacity; start += SLOTS) {
      pages.push({ sections: pair.map((team) => ({ team, start, slots: Math.min(SLOTS, record.capacity - start) })), joint: !playerId });
    }
  }
  return pages;
}

export function cardSize(page: CardPage) {
  return { width: WIDTH * page.sections.length, height: HEADER + HEIGHT + FOOTER };
}

export function cardFilename(record: TrainerSnapshot, playerId: string | undefined, page: number, total: number) {
  const name = record.teams.find((team) => team.playerId === playerId)?.profile.name;
  const slug = (value: string) => value.normalize("NFD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 65).replace(/-$/, "");
  const stem = playerId ? `treinador-${slug(name ?? "") || "equipe"}` : `dinamica-${slug(record.challenge) || "pokemon"}`;
  return `volta-${stem}-${record.theme}${total > 1 ? `-pagina-${page + 1}` : ""}.png`;
}

function loadSprite(pokemon: Pokemon): Promise<HTMLImageElement | undefined> {
  if (!pokemon.sprite) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    const done = (result?: HTMLImageElement) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(result);
    };
    const timer = setTimeout(() => done(), 1600);
    image.onload = () => done(image);
    image.onerror = () => done();
    image.src = spriteRoot + pokemon.sprite;
  });
}

export async function renderTrainerCard(record: TrainerSnapshot, page: CardPage, style: CardStyle, index: number, total: number) {
  const canvas = document.createElement("canvas");
  const { width, height } = cardSize(page);
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponível.");
  const ctx = context;
  ctx.scale(2, 2);
  const design = style === "regional" ? record.theme : "volta";
  const theme = regionTheme(design);
  const palette = style === "classic" ? { accent: "#305243", ink: "#182d27", tint: "#e5eee0", detail: "#7e9783", pattern: "mosaico" } : theme;
  const font = style === "classic" ? "monospace" : "system-ui, sans-serif";
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  function text(value: string, color: string, x: number, y: number, size: number, maxWidth: number, weight = 600) {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, maxWidth);
  }
  function wrapped(value: string, x: number, y: number, size: number, width: number) {
    ctx.font = `800 ${size}px ${font}`;
    const measure = (input: string) => ctx.measureText(input).width;
    if (measure(value) <= width) {
      text(value, palette.ink, x, y + size * 0.6, size, width, 800);
      return;
    }
    const chars = Array.from(value);
    let split = Math.floor(chars.length / 2);
    for (let i = split; i > split - 8 && i > 0; i--) {
      if (chars[i] === " ") { split = i; break; }
    }
    text(chars.slice(0, split).join("").trim(), palette.ink, x, y, size, width, 800);
    text(chars.slice(split).join("").trim(), palette.ink, x, y + size + 2, size, width, 800);
  }

  const data = page.sections.map((section) => ({ ...section,
    members: roster(section.team).slice(section.start, section.start + section.slots) }));
  const sprites = new Map(await Promise.all([...new Map(data.flatMap(({ members }) =>
    members.map(({ pokemon }) => [pokemon.id, pokemon] as const))).entries()]
    .map(async ([id, pokemon]) => [id, await loadSprite(pokemon)] as const)));

  fill(palette.tint, 0, 0, width, height);
  fill(palette.ink, 0, 0, width, HEADER);
  fill(palette.accent, 0, HEADER - 5, width, 5);
  text(page.joint ? "Cartão da dinâmica" : "Cartão de treinador", "#ffffff", 26, 33, 23, width - 52, 800);
  const status = record.postTeam?.phase === "completed" ? "Dinâmica finalizada" :
    record.postTeam || !record.complete ? "Dinâmica em andamento" : "Equipes completas";
  text(`${record.challenge}  ·  ${status}  ·  ${new Date(record.date).toLocaleDateString("pt-BR")}`, "#ffffff",
    26, 57, 13, width - 52);
  // Keep the motif away from the label, including at the narrowest output size.
  const motif = style === "modern" ? 1 : 3;
  for (let i = 0; i < motif; i++) {
    fill(palette.detail, width - 44 - 12 * i, 27 + 8 * i, 8, 8);
  }
  const tiles = style === "modern" ? "#f6f7fb" : "#ffffff";

  for (const [column, { team, start, slots, members }] of data.entries()) {
    const left = WIDTH * column + 18;
    const accent = trainerColor(team.profile.color).value;
    fill("#ffffff", left, HEADER + 16, WIDTH - 36, HEIGHT - 27);
    fill(accent, left, HEADER + 16, 5, HEIGHT - 27);
    const avatar = getAvatarArt(team.profile.avatar);
    const avatarScale = 4;
    const inset = (68 - avatarSize * avatarScale) / 2;
    fill(avatar.tint, left + 20, 107, 68, 68);
    for (const { x, y, width, color } of avatar.runs) {
      fill(color, left + 20 + inset + x * avatarScale, 107 + inset + y * avatarScale, width * avatarScale, avatarScale);
    }
    wrapped(team.profile.name, left + 103, 125, 25, 373);
    const favorite = team.profile.region ? regions[team.profile.region].name : "Sem região favorita";
    text(`${avatar.name} · ${favorite} · Tema ${regionTheme(record.theme).name}`, palette.ink, left + 103, 173, 13, 405);
    fill(palette.tint, left + 20, 192, WIDTH - 76, 34);
    text(`${team.pokemon.length}/${record.capacity} Pokémon  |  BST total ${formatBST(team.bst.total)}  |  BST médio ${formatBST(team.bst.average)}`,
      palette.ink, left + 29, 214, 14, WIDTH - 94);
    if (record.capacity > SLOTS) text(`Vagas ${start + 1} a ${start + slots}`, palette.ink, left + 20, 247, 12, 480);
    for (let slot = 0; slot < slots; slot++) {
      const x = left + 20 + (slot % 3) * 178;
      const y = 257 + Math.floor(slot / 3) * 126;
      fill(tiles, x, y, 167, 116);
      fill(slot < members.length ? accent : palette.detail, x, y, 167, 2);
      const member = members[slot];
      if (!member) {
        text(`Vaga ${start + slot + 1}`, palette.ink, x + 10, y + 48, 15, 147);
        text("Disponível", palette.ink, x + 10, y + 72, 12, 147);
        continue;
      }
      const image = sprites.get(member.pokemon.id);
      if (image) {
        const scale = Math.min(65 / image.naturalWidth, 57 / image.naturalHeight);
        ctx.imageSmoothingEnabled = style !== "classic";
        ctx.drawImage(image, x + 83 - image.naturalWidth * scale / 2, y + 6,
          image.naturalWidth * scale, image.naturalHeight * scale);
      } else {
        fill(palette.tint, x + 61, y + 9, 46, 44);
        text("◇", palette.accent, x + 74, y + 38, 23, 27);
      }
      wrapped(member.pokemon.name, x + 8, y + 66, 13, 151);
      for (const [index, type] of member.pokemon.types.entries()) {
        const label = types[type];
        const tagX = x + 8 + index * 75;
        fill(label.color, tagX, y + 84, 3, 12);
        text(label.name, palette.ink, tagX + 6, y + 94, 11, 65);
      }
      text(`BST ${member.bst}`, palette.ink, x + 8, y + 108, 10, 151);
    }
  }
  fill(palette.ink, 0, height - FOOTER, width, FOOTER);
  text(`Volta Minha Roleta   /   ${cardStyles[style]}   ·   ${index + 1} de ${total}`, "#ffffff", 25, height - 13, 12, width - 48);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error("Não foi possível gerar o PNG."));
  }, "image/png"));
}
