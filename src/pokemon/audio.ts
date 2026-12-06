const cues = {
  start: [[0, 420, 0.07], [0.055, 630, 0.08]],
  tick: [[0, 510, 0.028]],
  stop: [[0, 380, 0.065]],
  step: [[0, 380, 0.065], [0.075, 540, 0.07], [0.13, 740, 0.085]],
  drop: [[0, 185, 0.105]],
  shake: [[0, 290, 0.065], [0.04, 240, 0.055]],
  caught: [[0, 660, 0.09], [0.075, 880, 0.09]],
  reveal: [[0, 523, 0.1], [0.07, 784, 0.1], [0.14, 1047, 0.17]],
  confirm: [[0, 590, 0.09], [0.075, 790, 0.12]],
  team: [[0, 523, 0.12], [0.075, 659, 0.12], [0.15, 784, 0.12], [0.225, 1047, 0.18]],
} as const;

type Cue = keyof typeof cues;
export type Tone = readonly [offset: number, frequency: number, duration: number];

export function pokemonAudio({
  settings, prepare, emit, now = () => performance.now(),
}: {
  settings: () => { sound: boolean; volume: number };
  prepare: () => void;
  emit: (tones: readonly Tone[], volume: number) => (() => void) | undefined;
  now?: () => number;
}) {
  let unlocked = false;
  let lastCue: Cue | undefined;
  let lastTime = -Infinity;
  let cancelVoice: (() => void) | undefined;

  function stop() {
    cancelVoice?.();
    cancelVoice = undefined;
    lastCue = undefined;
  }

  return {
    unlock() {
      if (!settings().sound || settings().volume <= 0) return;
      try {
        prepare();
        unlocked = true;
      } catch {
        unlocked = false;
      }
    },
    play(cue: Cue) {
      const { sound, volume } = settings();
      if (!unlocked || !sound || volume <= 0) return;
      const time = now();
      if (lastCue === cue && time - lastTime < (cue === "tick" ? 48 : 120)) return;
      try {
        cancelVoice?.();
        cancelVoice = emit(cues[cue], volume);
        lastCue = cue;
        lastTime = time;
      } catch {
        // A blocked or unsupported audio context cannot affect drawing.
      }
    },
    stop,
  };
}
