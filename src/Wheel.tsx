import { sectorLayout, weightedRotation, pinBoundary } from "./weighted.mjs";
import { sameWheelAppearance } from "./render-state.mjs";
import { prepareWheelSound, playWheelClick } from "./sound";
import { createEffect, onCleanup, onMount, type JSX } from "solid-js";
import { spinProgress, labelColor } from "./logic.mjs";
import { runSpin } from "./spin-clock.mjs";
import { radialLabelFlipped } from "./wheel-labels.mjs";
import { pointerDeflection } from "./pointer-motion.mjs";
export type WheelOption = { id: string; label: string; color: string; weight?: number };
export type WheelHandle = { spin: (index: number) => Promise<boolean> };
export type WheelAppearance = { rim: string; well: string; pin: string; colors: readonly string[] };
export function Wheel(props: {
  options: WheelOption[];
  name: string;
  reduced: boolean;
  duration: number;
  immersiveMotion?: boolean;
  mystery: boolean;
  hideLabels?: boolean;
  appearance?: WheelAppearance;
  center?: JSX.Element;
  tick?: () => void;
  still?: boolean;
  largeLabels?: boolean;
  uprightLabels?: boolean;
  selectedId?: string | null;
  disabled: boolean;
  onSpin: () => void;
  register: (handle: WheelHandle) => void;
}) {
  let canvas!: HTMLCanvasElement;
  let pointer!: HTMLDivElement;
  let frame!: HTMLDivElement;
  let angle = 0,
    busy = false;
  let previousMystery: boolean | undefined;
  let previousHideLabels: boolean | undefined;
  let previousOptions: WheelOption[] | undefined;
  let previousAppearance: WheelAppearance | undefined;
  let finish: ((completed: boolean) => void) | undefined;
  let cancelSpin: (() => void) | undefined;
  let paintedLabelAngle = 0;
  createEffect(() => {
    const options = props.options;
    const mystery = props.mystery;
    const hideLabels = props.hideLabels;
    const appearance = props.appearance;
    const sameOptions = sameWheelAppearance(previousOptions, options);
    if (
      !canvas ||
      busy ||
      (sameOptions && mystery === previousMystery &&
        hideLabels === previousHideLabels && appearance === previousAppearance)
    )
      return;
    if (!sameOptions || mystery !== previousMystery || hideLabels !== previousHideLabels) {
      angle = 0;
      canvas.style.transform = "rotate(0deg)";
    }
    previousMystery = mystery;
    previousHideLabels = hideLabels;
    previousOptions = options;
    previousAppearance = appearance;
    paint(options, mystery, hideLabels, appearance);
  });
  function paint(options: WheelOption[], mystery: boolean, hideLabels: boolean | undefined, appearance: WheelAppearance | undefined) {
    paintedLabelAngle = angle;
    const ctx = canvas.getContext("2d")!;
    canvas.width = canvas.height = 1000;
    ctx.clearRect(0, 0, 1000, 1000);
    ctx.fillStyle = appearance?.rim ?? "#d4d4d8";
    ctx.beginPath();
    ctx.arc(500, 500, 495, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = appearance?.well ?? "#e8e3ee";
    ctx.beginPath();
    ctx.arc(500, 500, 469, 0, Math.PI * 2);
    ctx.fill();
    const sectors = sectorLayout(options);
    options.forEach((o, i) => {
      const start = -Math.PI / 2 + sectors[i].start * Math.PI * 2;
      const slice = (sectors[i].end - sectors[i].start) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(500, 500);
      ctx.arc(500, 500, 468, start, start + slice);
      ctx.closePath();
      const color = appearance?.colors[i] ?? o.color;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#ffffffa0";
      ctx.lineWidth = 2;
      ctx.stroke();
      if (!hideLabels && options.length <= 60 && slice >= 0.045) {
        ctx.save();
        ctx.translate(500, 500);
        const midpoint = start + slice / 2;
        const flipped = props.uprightLabels && radialLabelFlipped(midpoint, angle);
        ctx.rotate(midpoint + (flipped ? Math.PI : 0));
        ctx.fillStyle = labelColor(color);
        const size = options.length > 24 ? 23 : options.length > 12 ? 30 : 40;
        ctx.font = `700 ${props.largeLabels ? size * 1.7 : size}px system-ui`;
        ctx.textAlign = flipped ? "left" : "right";
        ctx.textBaseline = "middle";
        ctx.fillText(
          mystery
            ? "?"
            : o.label.length > 19
              ? o.label.slice(0, 18) + "…"
              : o.label,
          flipped ? -427 : 427,
          0,
          props.largeLabels ? 286 : 330,
        );
        ctx.restore();
      }
    });
    options.forEach((_, i) => {
      const a = -Math.PI / 2 + sectors[i].start * Math.PI * 2;
      const x = 500 + Math.cos(a) * 481,
        y = 500 + Math.sin(a) * 481;
      ctx.beginPath();
      ctx.arc(x + 1, y + 3, Math.min(7, 1100 / options.length), 0, Math.PI * 2);
      ctx.fillStyle = "#27272a30";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, Math.min(7, 1100 / options.length), 0, Math.PI * 2);
      ctx.fillStyle = appearance?.pin ?? "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#71717a";
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }
  function settleLabels() {
    if (props.uprightLabels && !props.hideLabels && angle !== paintedLabelAngle) {
      paint(props.options, props.mystery, props.hideLabels, props.appearance);
    }
  }
  createEffect(() => {
    const selected = props.selectedId;
    if (!canvas || busy || selected === undefined) return;
    const options = props.options;
    const index = options.findIndex((option) => option.id === selected);
    angle = index < 0 ? 0 : weightedRotation(0, index, options) % 360;
    canvas.style.transform = `rotate(${angle}deg)`;
    settleLabels();
  });
  onMount(() =>
    props.register({
      spin(index) {
        if (busy || props.options.length < 1) return Promise.resolve(false);
        if (!props.tick) prepareWheelSound();
        busy = true;
        const from = angle,
          to = weightedRotation(from, index, props.options);
        const immersive = props.immersiveMotion;
        const still = props.still;
        // This animation is explicitly requested by the spin button. Reduced
        // motion softens the pointer response, not the spin itself.
        const sectors = sectorLayout(props.options);
        let previousBoundary = pinBoundary(from, sectors),
          lastHit = -1000;
        frame.classList.add("is-spinning");
        return new Promise<boolean>((resolve) => {
          finish = resolve;
          cancelSpin = runSpin({
            duration: props.duration,
            subscribeWake: (wake: () => void) => {
              document.addEventListener("visibilitychange", wake);
              window.addEventListener("pageshow", wake);
              return () => {
                document.removeEventListener("visibilitychange", wake);
                window.removeEventListener("pageshow", wake);
              };
            },
            onFrame: (t: number, now: number) => {
              if (still) return;
              angle = from + (to - from) * (immersive ? 1 - (1 - t) ** 4 * (1 + 4 * t) : spinProgress(t));
              canvas.style.transform = `rotate(${angle}deg)`;
              const boundary = pinBoundary(angle, sectors);
              if (boundary !== previousBoundary && t < 1) {
                if (!immersive || now - lastHit >= 45) (props.tick ?? playWheelClick)();
                if (!immersive || now - lastHit >= 45) lastHit = now;
                previousBoundary = boundary;
              }
              const elapsed = now - lastHit;
              const deflection = pointerDeflection(elapsed, props.reduced);
              pointer.style.transform = `translateX(-50%) rotate(${deflection}deg)`;
            },
            onComplete: () => {
              angle = to % 360;
              settleLabels();
              canvas.style.transform = `rotate(${angle}deg)`;
              pointer.style.transform = "translateX(-50%) rotate(0deg)";
              frame.classList.remove("is-spinning");
              busy = false;
              finish = undefined;
              cancelSpin = undefined;
              resolve(true);
            },
          });
        });
      },
    }),
  );
  onCleanup(() => {
    cancelSpin?.();
    finish?.(false);
  });
  return (
    <div class="wheel-stage casino-stage">
      <div ref={frame} class="wheel-frame casino-wheel">
        <div class="pointer-base" />
        <div ref={pointer} class="pointer casino-pointer" aria-hidden="true" />
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Roleta ${props.name}, ${props.options.length} ${props.options.length === 1 ? "opção" : "opções"}${props.mystery ? ", nomes ocultos" : ""}`}
        />
        <button
          type="button"
          class="wheel-center"
          aria-label={`Girar roleta ${props.name}`}
          title="Girar roleta"
          disabled={props.disabled}
          onClick={() => { if (!busy && !props.disabled) props.onSpin(); }}
        >
          {props.center}
        </button>
      </div>
    </div>
  );
}
