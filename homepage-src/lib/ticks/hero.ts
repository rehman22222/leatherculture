import type { Tick } from "../engine";

export type HeroSelection = { frame: number };

/**
 * Hero: one screen, one photo filling it, thumbnails underneath to pick another. A timer in
 * MotionStore advances the selection on its own; the crossfade is the stylesheet's transition
 * on .hero-frame img, so this tick only decides which frame is the opaque one.
 *
 * This used to be a 460vh sticky scroll story: the photo shrank into a portrait card and walked
 * off to the right over eighteen bobbing steps, flipping frames as it went. It meant four and a
 * half screens of scrolling before a visitor reached anything to buy, and the hop read as
 * restlessness rather than flourish, so the story was removed instead of shortened. The caption
 * blocks it revealed (capA, capB, capC) stay in the markup at their resting opacity: they carry
 * copy that belongs on the page, and hiding them here would change what the document says.
 */
export function heroTick(onDark: (dark: boolean) => void, selection?: { current: HeroSelection }): Tick {
  let lastDark: boolean | null = null;

  return {
    write(f) {
      const hero = f.rect("hero");
      // The header sits on top of the photo, so it stays light-on-dark until the hero is
      // half gone. The old test used scroll progress, which a one-screen section cannot report.
      const dark = !!hero && hero.bottom > f.H * 0.5;
      if (dark !== lastDark) { lastDark = dark; onDark(dark); }
      if (!f.inView("hero")) return;

      const frames = f.E("flip");
      const count = frames.length;
      if (!count) return;
      const active = (((selection?.current.frame ?? 0) % count) + count) % count;
      // Written every frame rather than on change: React re-renders replace these elements and
      // the engine re-queries them, which would otherwise leave the new nodes at CSS opacity.
      frames.forEach((img, i) => {
        const on = i === active;
        (img as HTMLElement).style.opacity = on ? "1" : "0";
        // The class, not an inline transform, so the slow drift restarts cleanly each time a
        // photo comes round again: removing it snaps the scale back while the photo is hidden.
        img.classList.toggle("is-showing", on);
      });
    }
  };
}
