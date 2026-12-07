import type { ThemeId } from "./pokemon/appearance";
import "./ball-mark.css";

export function BallMark(props: { theme: ThemeId }) {
  return <span class="pk-ball" data-ball={props.theme} aria-hidden="true"><span /></span>;
}
