import type { Game } from "./rules.ts";

/** A staged commit owns the interval between persistence and presentation. */
export function createGameCommits(save: (next: Game) => boolean, present: (next: Game, animate: boolean) => void) {
  let staged = false;
  return {
    commit(next: Game, animate = false) {
      if (staged || !save(next)) return false;
      present(next, animate);
      return true;
    },
    stage(next: Game) {
      if (staged || !save(next)) return;
      staged = true;
      let active = true;
      return (animate = true) => {
        if (!active) return;
        active = false;
        staged = false;
        present(next, animate);
      };
    },
  };
}
