type PixelRun = { x: number; y: number; width: number; color: string };
type Palette = Readonly<Record<string, string>>;
export const avatarSize = 16;

const ink = "#242941";
const cream = "#fff7ec";
const palette = {
  k: ink, w: cream, s: "#c9d5df", r: "#d13c4f", R: "#ff8d86",
  y: "#f0ba4c", Y: "#ffe69c", g: "#437d62", G: "#a9d9a3",
  b: "#427baf", B: "#ace1ec", p: "#8555a8", P: "#ddaae4",
};

function pixelArt(rows: readonly string[], colors: Palette = palette): PixelRun[] {
  const runs: PixelRun[] = [];
  for (const [y, row] of rows.entries()) {
    for (let x = 0; x < row.length;) {
      const mark = row[x];
      let end = x + 1;
      while (row[end] === mark) end++;
      if (colors[mark]) runs.push({ x, y, width: end - x, color: colors[mark] });
      x = end;
    }
  }
  return runs;
}

const ballRows = [
  "................",
  ".....kkkkkk.....",
  "...kktthhttkk...",
  "..kthhhhtttttk..",
  "..ktthtttatttk..",
  ".kttatttaattttk.",
  ".ktattkkkttattk.",
  ".kkkkkwwwkkkkkk.",
  ".kkkkkwBwkkkkkk.",
  ".kwwwwkkkwwwwwk.",
  ".kwwwwwwwwwwwsk.",
  "..kwwwwwwwwwsk..",
  "..kswwwwwwsssk..",
  "...kksssssskk...",
  ".....kkkkkk.....",
  "................",
];

function ball(top: string, light: string, accent: string, lower = cream, shadow = palette.s) {
  return pixelArt(ballRows, { ...palette, t: top, h: light, a: accent, w: lower, s: shadow });
}

export const avatarArt = {
  neutral: { name: "Poké Ball", tint: "#f9e6e8", runs: ball(palette.r, palette.R, palette.r) },
  "great-ball": { name: "Great Ball", tint: "#e4ecfa", runs: ball("#28569b", "#7ea6eb", "#df4a61") },
  "ultra-ball": { name: "Ultra Ball", tint: "#f6edd8", runs: ball("#39445b", "#62728a", "#ffce55") },
  "master-ball": { name: "Master Ball", tint: "#f0e5f7", runs: ball("#7751a5", "#c2a1e5", "#f78ec8") },
  "premier-ball": { name: "Premier Ball", tint: "#f8e9e5", runs: ball("#f3eeee", "#fffdf8", "#c94e57") },
  "luxury-ball": { name: "Luxury Ball", tint: "#f5ead7", runs: ball("#393444", "#776375", "#f1b84e", "#473642", "#292737") },
  "rare-candy": { name: "Rare Candy", tint: "#e5f4f4", runs: pixelArt([
    "................","................","..kk........kk..","..kBk......kbk..",
    ".kBBbk.kkkkbkBk.",".kBbkkkBBBBkkBk.","..kkkBwwwBBBBkk.","...kBwBBBbbBBk..",
    "..kBwBBbbbbbBk..","..kBBBBbbbbBkk..","..kkBBBbbbBkk...","...kkBBBBkkk....",
    "...kBkkkkBk.....","..kbBk.kbbk.....","...kk...kk......","................",
  ]) },
  "fire-stone": { name: "Pedra de Fogo", tint: "#faebdd", runs: pixelArt([
    "................","......kkk.......","....kkyYykk.....","...kyYYYYyrk....",
    "..kYyyyyyyryk...","..kYyyryyyyrrk..",".kYYYrryyyrrrkk.",".kyyrrrRyrrrrrk.",
    ".kyrrrRYRrrrrrk.",".krrrRYYRYrrrrk.","..krrRYYYRrrrk..","..krrrRRRrrrrk..",
    "...krrrrrrrrk...","....kkrrrrkk....","......kkkk......","................",
  ]) },
  repel: { name: "Repel", tint: "#e9f0df", runs: pixelArt([
    "................",".....kkkkkk.....",".....kBwwsk.....",".....kBbbsk.....",
    ".....kkkkkk.....","....kGGggggk....","....kGgggggk....","....kwwYwwwk....",
    "....kwYYYwwk....","....kwwYwwwk....","....kwwwwwwk....","....kGgggggk....",
    "....kGgggggk....","....kgggggsk....","....kkkkkkkk....","................",
  ]) },
  "town-map": { name: "Town Map", tint: "#e9efdc", runs: pixelArt([
    "................","........kkk.....","..kkk..kwwwkk...","..kwwkkwGwwwk...",
    ".kwGwwwGGwwkkk..",".kwGGwGGywwkGk..",".kwGGGGyywwkGk..",".kwGGGyyywwkGk..",
    ".kwwGyyyGGwkGk..",".kByyyyGGGwkGk..",".kBBywGGGwwkGk..",".kwBBwwGGwwkGk..",
    ".kwwkkwGwwwkk...","..kk..kkwwkk....","........kk......","................",
  ]) },
  "poke-flute": { name: "Poké Flute", tint: "#f5e9dc", runs: pixelArt([
    "................","............kk..","...........kYyk.","..........kYykk.",
    ".........kYykk..","........kYykk...",".......kYkYk....","......kYyyk.....",
    ".....kYkYk......","....kYyyk.......","...kYkYk........","..kYykk.........",
    "..kryyk.........","..krrk..........","...kk...........","................",
  ]) },
} satisfies Record<string, { name: string; tint: string; runs: PixelRun[] }>;

export type AvatarArtId = keyof typeof avatarArt;

export function getAvatarArt(id: string) {
  const key = Object.hasOwn(avatarArt, id) ? id as AvatarArtId : "neutral";
  return { id: key, ...avatarArt[key] };
}
