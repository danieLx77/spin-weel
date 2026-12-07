import { For } from "solid-js";
import { arenaRegionAccent, regionalThemes, regionTheme, type RegionalTheme } from "./regions";

export function RegionalThemes(props: { value: RegionalTheme; select: (theme: RegionalTheme) => void }) {
  return <section class="pk-regional-themes">
    <h3>Tema regional <span class="muted">· {regionTheme(props.value).name}</span>
      <span class="pk-region-sample pk-region-current" data-motif={regionTheme(props.value).pattern} aria-hidden="true" />
    </h3>
    <fieldset class="pk-region-options">
      <legend class="sr-only">Escolher tema regional</legend>
      <For each={regionalThemes}>{(id) => {
        const palette = regionTheme(id);
        return <label class="pk-region-option" style={{ "--swatch": arenaRegionAccent[id], "--swatch-bg": "var(--pk-well)" }}>
          <input type="radio" name="regional-theme" value={id} checked={props.value === id} onChange={() => props.select(id)} />
          <span aria-hidden="true" class="pk-region-sample" data-motif={palette.pattern} />
          <span>{palette.name}</span>
        </label>;
      }}</For>
    </fieldset>
  </section>;
}
