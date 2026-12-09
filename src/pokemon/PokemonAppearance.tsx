import { BallMark } from "../BallMark";
import { For, Show } from "solid-js";
import {
  defaultAppearance, spinSpeeds, spinSpeedIds, themes, themeIds, wheelNames, wheelSteps,
  type Appearance, type CaptureSpeed, type SpinSpeed, type ThemeId,
} from "./appearance";

export function PokemonAppearance(props: {
  value: Appearance;
  reduced: boolean;
  disabled: boolean;
  globalSound: boolean;
  storageError: boolean;
  update: (value: Appearance) => void;
  preview: () => void;
}) {
  return (
    <section class="pk-appearance">
      <h3>Aparência e experiência</h3>
      <div class="pk-experience-controls">
        <label>Velocidade das roletas
          <select aria-label="Velocidade das roletas" value={props.value.spinSpeed} onChange={(event) =>
            props.update({ ...props.value, spinSpeed: event.currentTarget.value as SpinSpeed })}>
            <For each={spinSpeedIds}>{(speed) => (
              <option value={speed} selected={props.value.spinSpeed === speed}>{spinSpeeds[speed].label} · {spinSpeeds[speed].duration / 1000} s por giro</option>
            )}</For>
          </select>
        </label>
        <p class="pk-status">
          Só os giros: Normal até {spinSpeeds[props.value.spinSpeed].duration * 3 / 1000} s,
          Draft até {spinSpeeds[props.value.spinSpeed].duration * 9 / 1000} s. Captura e transições têm duração própria.
        </p>
        <Show when={props.reduced}><p class="pk-status">O sistema está reduzindo os movimentos.</p></Show>
      </div>
      <fieldset class="pk-settings-body" disabled={props.disabled}>
        <div class="pk-theme-settings">
          <For each={wheelSteps}>{(step) => (
            <fieldset>
              <legend>Roleta de {wheelNames[step]}</legend>
              <div class="pk-theme-options">
                <For each={themeIds}>{(theme) => (
                  <label class="pk-theme-option">
                    <input class="sr-only" type="radio" name={`pk-theme-${step}`}
                      checked={props.value.wheels[step] === theme}
                      onChange={() => props.update({ ...props.value, wheels: { ...props.value.wheels, [step]: theme } })} />
                    <span class="pk-theme-preview"><BallMark theme={theme} />{themes[theme].name}</span>
                  </label>
                )}</For>
              </div>
            </fieldset>
          )}</For>
        </div>
        <div class="pk-experience-controls">
          <label><span id="pk-capture-speed-label">Captura</span>
            <select aria-labelledby="pk-capture-speed-label" value={props.value.capture} onChange={(e) =>
              props.update({ ...props.value, capture: e.currentTarget.value as CaptureSpeed })}>
              <option value="full">Completa · 3,4 s</option>
              <option value="quick">Rápida · 1,45 s</option>
              <option value="off">Desativada</option>
            </select>
          </label>
          <label class="pk-sound-toggle">
            <input type="checkbox" checked={props.value.sound}
              onChange={(e) => props.update({ ...props.value, sound: e.currentTarget.checked })} />
            Sons temáticos
          </label>
          <label>Volume dos efeitos · {Math.round(props.value.volume * 100)}%
            <input type="range" min="0" max="100" step="1" disabled={!props.value.sound}
              value={Math.round(props.value.volume * 100)} onInput={(e) =>
                props.update({ ...props.value, volume: e.currentTarget.valueAsNumber / 100 })} />
          </label>
          <button class="secondary-button" disabled={!props.globalSound || !props.value.sound || props.value.volume === 0}
            onClick={props.preview}>Ouvir prévia</button>
          <button class="secondary-button" onClick={() => props.update(defaultAppearance())}>Restaurar aparência padrão</button>
        </div>
        <Show when={!props.globalSound}>
          <p class="pk-status">O som global está silenciado ou com volume zero. Ajuste-o em Voltar às roletas.</p>
        </Show>
        <Show when={props.storageError}>
          <p class="pk-status" role="alert">O navegador não conseguiu salvar as preferências de aparência.</p>
        </Show>
      </fieldset>
    </section>
  );
}
