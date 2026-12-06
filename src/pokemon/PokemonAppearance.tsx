import { For, Show } from "solid-js";
import {
  defaultAppearance, themes, themeIds, wheelNames, wheelSteps,
  type Appearance, type CaptureSpeed, type ThemeId,
} from "./appearance";

export function BallMark(props: { theme: ThemeId }) {
  return <span class="pk-ball" data-ball={props.theme} aria-hidden="true"><span /></span>;
}

export function PokemonAppearance(props: {
  value: Appearance;
  disabled: boolean;
  globalSound: boolean;
  storageError: boolean;
  update: (value: Appearance) => void;
  preview: () => void;
}) {
  return (
    <details class="pk-panel pk-appearance">
      <summary>Aparência e experiência</summary>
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
    </details>
  );
}
