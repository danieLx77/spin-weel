export const regions = {
  kanto: { name: "Kanto", accent: "#982b3a", ink: "#321a20", tint: "#f9e8e8", pattern: "cruz", detail: "#47744b" },
  johto: { name: "Johto", accent: "#795413", ink: "#322817", tint: "#fbefd7", pattern: "escama", detail: "#707781" },
  hoenn: { name: "Hoenn", accent: "#146853", ink: "#15332f", tint: "#def4eb", pattern: "onda", detail: "#28859d" },
  sinnoh: { name: "Sinnoh", accent: "#305e9b", ink: "#172b48", tint: "#e6effd", pattern: "pico", detail: "#718cca" },
  unova: { name: "Unova", accent: "#404451", ink: "#1b1d26", tint: "#ebebf0", pattern: "cidade", detail: "#777584" },
  kalos: { name: "Kalos", accent: "#344cb0", ink: "#242745", tint: "#edeeff", pattern: "losango", detail: "#ad394d" },
  alola: { name: "Alola", accent: "#157173", ink: "#153739", tint: "#e0f6f2", pattern: "folha", detail: "#b17824" },
  galar: { name: "Galar", accent: "#6b3386", ink: "#321842", tint: "#f3e7f9", pattern: "faixa", detail: "#ad395c" },
  paldea: { name: "Paldea", accent: "#9d4521", ink: "#3d2236", tint: "#fcece1", pattern: "mosaico", detail: "#7854a3" },
} as const;

export type RegionId = keyof typeof regions;
export const regionIds = Object.keys(regions) as RegionId[];
export type RegionalTheme = "volta" | RegionId;
export const volta = { name: "Volta", accent: "#343f7f", ink: "#202546", tint: "#edeff9", detail: "#786aa8", pattern: "losango" };
export const regionalThemes: RegionalTheme[] = ["volta", ...regionIds];
export const regionTheme = (id: RegionalTheme) => id === "volta" ? volta : regions[id];
export const isRegion = (value: unknown): value is RegionId => regionIds.some((id) => id === value);


// UI accents are tuned against dark surfaces. Printable cards keep their own palettes.
export const arenaRegionAccent: Record<RegionalTheme, string> = {
  volta: "#aebdff",
  kanto: "#ffa4ac",
  johto: "#e4ba79",
  hoenn: "#78d0ad",
  sinnoh: "#91b7ff",
  unova: "#bfc8d9",
  kalos: "#aba6ff",
  alola: "#76d9df",
  galar: "#da9deb",
  paldea: "#ffb58b",
};
