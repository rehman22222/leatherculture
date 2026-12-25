import { set, type Tick } from "../engine";
import { clamp, ease, lerpRect, type Rect } from "../math";

export type HeroSelection = { frame: number };

/**
 * Hero (460vh, sticky). Words blur and fly up, the photo shrinks into a centred portrait card
 * (25vw, 1:1.32, radius 14), then walks off to the right: 18 bobbing steps, flipping through
 * five frames, over a moving pavement with a "More than leather" marquee behind.
 *
 * The prototype resized the frame with left/top/width/height every frame. Here the frame stays
 * full-screen and a clip-path cuts it to the card, while each photo is scaled so it covers the
 * card exactly as object-fit: cover would. Same picture, no layout work per frame.
 */
export function heroTick(onDark: (dark: boolean) => void, selection?: { current: HeroSelection }): Tick {
  let lastDark: boolean | null = null;
  let shadowSize = "";

  // Each photo element is sized to its whole full-screen cover box (not cropped to the screen), so
  // scaling it shows the same crop object-fit: cover would give inside the card. This is layout
  // work, so it only runs when the viewport size or the photo's natural size changes.
  const sized = new WeakMap<HTMLImageElement, string>();
  const sizeToCover = (img: HTMLImageElement, W: number, H: number) => {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) return;
    const key = `${W}x${H}:${iw}x${ih}`;
    if (sized.get(img) === key) return;
    sized.set(img, key);
    const full = Math.max(W / iw, H / ih), w = iw * full, h = ih * full;
    set(img, { left: `${(W - w) / 2}px`, top: `${(H - h) / 2}px`, width: `${w}px`, height: `${h}px`, objectFit: "fill" });
  };
  const coverTransform = (img: HTMLImageElement, r: Rect, W: number, H: number) => {
    const iw = img.naturalWidth || W, ih = img.naturalHeight || H;
    const full = Math.max(W / iw, H / ih);
    const card = Math.max(r.w / iw, r.h / ih);
    return `translate3d(${(r.x + r.w / 2 - W / 2).toFixed(2)}px,${(r.y + r.h / 2 - H / 2).toFixed(2)}px,0) scale(${(card / full).toFixed(5)})`;
  };

  return {
    write(f) {
      const { W, H, rm } = f;
      // Phones should retain the tactile story motion, even when the browser exposes a
      // conservative motion preference. Desktop still honours that preference.
      const lively = !rm || W < 900;
      const hp = f.prog("hero");
      const s1 = ease(clamp(hp / 0.16)), w = clamp((hp - 0.16) / 0.66), endP = clamp((hp - 0.84) / 0.12);
      const hr = f.rect("hero");
      const dark = hp < 0.1 && !!hr && hr.bottom > 0;
      if (dark !== lastDark) { lastDark = dark; onDark(dark); }
      if (!f.inView("hero")) return;

      f.E("hw").forEach((el, i) => {
        const k = clamp(s1 * 1.8 - i * 0.12);
        set(el, { opacity: String(1 - k), transform: `translate3d(0,${-k * 90}px,0)`, filter: k > 0 ? `blur(${k * 8}px)` : "none" });
      });
      f.E("hFade").forEach((el) => set(el, { opacity: String(1 - clamp(s1 * 2.2)), transform: `translate3d(0,${-s1 * 60}px,0)` }));
      set(f.e1("hThumbs"), { opacity: String(1 - clamp(s1 * 3)), transform: `translate3d(0,${s1 * 120}px,0)` });

      const frame = f.e1("frame");
      if (frame) {
        const cw = W < 760 ? W * 0.62 : Math.min(W * 0.25, 390), ch = cw * 1.32;
        const r = lerpRect({ x: 0, y: 0, w: W, h: H, r: 0 }, { x: (W - cw) / 2, y: (H - ch) / 2, w: cw, h: ch, r: 14 }, s1);
        // A phone gets a calmer walk: eight hops instead of eighteen, and a third of the lift.
        // The same card crosses the same scene, it just stops reading as a long bounce on a
        // small screen, where the hero also scrolls past in far less height (see hero.css).
        const compact = W < 760;
        const steps = compact ? 8 : 18, ph = w * steps;
        let bob = 0, rot = 0, dx = 0;
        if (w > 0) {
          dx = (W / 2 + cw / 2 + 40) * (lively ? Math.pow(w, 1.15) : w);
          if (lively) {
            bob = -Math.abs(Math.sin(ph * Math.PI)) * (compact ? 6 : 18);
            rot = Math.sin(ph * Math.PI) * (compact ? 0.45 : 1.2);
          }
        }
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        // rotate about the card's centre, as the prototype's frame did
        const move = `translate3d(${dx.toFixed(2)}px,${bob.toFixed(2)}px,0) translate(${cx.toFixed(2)}px,${cy.toFixed(2)}px) rotate(${rot.toFixed(3)}deg) translate(${(-cx).toFixed(2)}px,${(-cy).toFixed(2)}px)`;
        set(frame, {
          clipPath: s1 > 0 ? `inset(${r.y.toFixed(2)}px ${(W - r.x - r.w).toFixed(2)}px ${(H - r.y - r.h).toFixed(2)}px ${r.x.toFixed(2)}px round ${r.r.toFixed(2)}px)` : "none",
          transform: move
        });
        // A thumbnail chooses the starting image. As the card walks through the hero scene, the
        // remaining frames continue to advance with scroll just like the original motion story.
        const frames = f.E("flip");
        const count = Math.max(1, frames.length);
        const start = ((selection?.current.frame || 0) % count + count) % count;
        const flip = (start + Math.floor(ph)) % count;
        frames.forEach((img, i) => {
          const on = i === flip;
          img.style.opacity = on ? "1" : "0";
          if (on) {
            sizeToCover(img as HTMLImageElement, W, H);
            img.style.transform = coverTransform(img as HTMLImageElement, r, W, H);
          }
        });

        const shadow = f.e1("frameShadow");
        if (shadow) {
          const size = `${cw.toFixed(1)}x${ch.toFixed(1)}`;
          if (size !== shadowSize) { shadowSize = size; set(shadow, { width: `${cw}px`, height: `${ch}px` }); }
          set(shadow, {
            opacity: s1 > 0.5 ? "1" : "0",
            transform: `translate3d(${(r.x + dx).toFixed(2)}px,${(r.y + bob).toFixed(2)}px,0) translate(${(r.w / 2).toFixed(2)}px,${(r.h / 2).toFixed(2)}px) rotate(${rot.toFixed(3)}deg) translate(${(-r.w / 2).toFixed(2)}px,${(-r.h / 2).toFixed(2)}px) scale(${(r.w / cw).toFixed(4)},${(r.h / ch).toFixed(4)})`
          });
        }

        set(f.e1("shade"), { opacity: String(1 - s1) });
        // the dashed pavement scrolls 40px per step; one 80px period of travel is enough
        set(f.e1("pave"), { opacity: String(s1 * (1 - endP)), transform: `translate3d(${-((ph * 40) % 80)}px,0,0)` });
        set(f.e1("bigTxt"), { opacity: String(s1 * (1 - endP) * 0.9), transform: `translate3d(${-w * 40}%,0,0)` });
      }

      const win = (a: number, b: number, c: number, d: number) => clamp((w - a) / (b - a)) * (1 - clamp((w - c) / (d - c)));
      const ca = win(0, 0.1, 0.35, 0.45), cb = win(0.4, 0.5, 0.78, 0.88);
      set(f.e1("capA"), { opacity: String(ca), transform: `translate3d(0,${(1 - ca) * 30}px,0)` });
      set(f.e1("capB"), { opacity: String(cb), transform: `translate3d(0,${(1 - cb) * 30}px,0)` });
      set(f.e1("capC"), { opacity: String(endP), transform: `translate3d(0,${(1 - endP) * 40}px,0) scale(${0.96 + endP * 0.04})` });
    }
  };
}
