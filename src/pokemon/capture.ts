import { captureDurations, type CaptureSpeed } from "./appearance.ts";

export type CapturePhase = "idle" | "capturing" | "revealed";
export type CaptureCue = "drop" | "shake" | "caught" | "reveal";

export function createCapture({
  change, cue, stopSound, restored = false, schedule = setTimeout, clear = clearTimeout,
}: {
  change: (phase: CapturePhase) => void;
  cue: (event: CaptureCue) => void;
  stopSound: () => void;
  restored?: boolean;
  schedule?: typeof setTimeout;
  clear?: typeof clearTimeout;
}) {
  let phase: CapturePhase = restored ? "revealed" : "idle";
  let active: { timers: ReturnType<typeof setTimeout>[] } | undefined;
  function move(next: CapturePhase) {
    phase = next;
    change(next);
  }
  function clearActive() {
    active?.timers.forEach(clear);
    active = undefined;
    stopSound();
  }
  return {
    start(resultId: string | null, speed: CaptureSpeed, reduced: boolean) {
      if (!resultId || phase !== "idle") return;
      const duration = reduced ? 0 : captureDurations[speed];
      if (!duration) {
        move("revealed");
        cue("reveal");
        return;
      }
      const sequence = { timers: [] as ReturnType<typeof setTimeout>[] };
      active = sequence;
      move("capturing");
      const at = (fraction: number, action: () => void) => {
        sequence.timers.push(schedule(() => {
          if (active === sequence) action();
        }, Math.round(duration * fraction)));
      };
      at(0.16, () => cue("drop"));
      for (const fraction of [0.27, 0.47, 0.67]) at(fraction, () => cue("shake"));
      at(0.85, () => cue("caught"));
      at(1, () => {
        active = undefined;
        move("revealed");
        cue("reveal");
      });
    },
    skip() {
      if (phase !== "capturing") return;
      clearActive();
      move("revealed");
      cue("reveal");
    },
    reset() {
      clearActive();
      move("idle");
    },
  };
}
