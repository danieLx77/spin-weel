import { isRegion, type RegionalTheme } from "./regions.ts";

export const APPEARANCE_KEY = "volta:pokemon:appearance:v1";

export const wheelNames = { generation: "Geração", type: "Tipo", result: "Pokémon" } as const;
export const wheelSteps = ["generation", "type", "result"] as const;
export type WheelStep = typeof wheelSteps[number];

export const themes = {
  poke: {
    name: "Poké Ball", rim: "#922737", pin: "#fff4ee", well: "#ffeae9",
    palette: ["#a01e35", "#fce2df", "#c53a49", "#fff2e9", "#8d3049", "#f4c4bd", "#b12a37", "#ffe8d8"],
  },
  great: {
    name: "Great Ball", rim: "#10294F", pin: "#EAF1FB", well: "#EAF1FB",
    palette: ["#16366B", "#EAF1FB", "#28569B", "#D5E2F5", "#C93649", "#EAF1FB", "#10294F", "#D5E2F5"],
  },
  ultra: {
    name: "Ultra Ball", rim: "#35322b", pin: "#ffe094", well: "#fff3d2",
    palette: ["#393642", "#ffe49b", "#53515b", "#f9de7c", "#3b3c4e", "#fff0c4", "#5b492b", "#f8d55e"],
  },
  classic: { name: "Tradicional" },
} as const;

export const themeIds = ["poke", "great", "ultra", "classic"] as const;
export type ThemeId = typeof themeIds[number];
export const captureDurations = { full: 3400, quick: 1450, off: 0 } as const;
export type CaptureSpeed = keyof typeof captureDurations;
export const spinSpeeds = {
  fast: { label: "Rápida", duration: 1500 },
  normal: { label: "Normal", duration: 3000 },
  immersive: { label: "Imersiva", duration: 5000 },
  slow: { label: "Lenta", duration: 8000 },
} as const;
export type SpinSpeed = keyof typeof spinSpeeds;
export const spinSpeedIds = Object.keys(spinSpeeds) as SpinSpeed[];
export const pokemonSpinDuration = (speed: SpinSpeed, reduced: boolean) => reduced ? 80 : spinSpeeds[speed].duration;

export type Appearance = {
  spinSpeed: SpinSpeed;
  wheels: Record<WheelStep, ThemeId>;
  capture: CaptureSpeed;
  sound: boolean;
  volume: number;
  region?: RegionalTheme;
};

export function defaultAppearance(): Appearance {
  return { wheels: { generation: "poke", type: "great", result: "ultra" }, capture: "full", spinSpeed: "immersive", sound: true, volume: 0.65 };
}

export function readAppearance(raw: string | null): Appearance {
  const defaults = defaultAppearance();
  try {
    const stored = JSON.parse(raw ?? "null") as Partial<Appearance> | null;
    for (const step of wheelSteps) {
      const theme = stored?.wheels?.[step];
      if (theme && themeIds.includes(theme)) defaults.wheels[step] = theme;
    }
    if (stored?.capture === "full" || stored?.capture === "quick" || stored?.capture === "off") {
      defaults.capture = stored.capture;
    }
    if (stored?.spinSpeed && spinSpeedIds.includes(stored.spinSpeed)) defaults.spinSpeed = stored.spinSpeed;
    if (isRegion(stored?.region)) defaults.region = stored.region;
    if (typeof stored?.sound === "boolean") defaults.sound = stored.sound;
    if (typeof stored?.volume === "number" && Number.isFinite(stored.volume)) {
      defaults.volume = Math.min(1, Math.max(0, stored.volume));
    }
  } catch {
    // Recover only the appearance preferences. The game uses its own snapshot.
  }
  return defaults;
}

export function wheelColors(id: ThemeId, base: readonly string[]) {
  const theme = themes[id];
  if (!("palette" in theme)) return base;
  return base.map((_, index) => {
    const colorIndex = index % theme.palette.length;
    return index > 0 && index === base.length - 1 && colorIndex === 0 ? theme.palette[2] : theme.palette[colorIndex];
  });
}
