import { set, type Tick } from "../engine";
import { lerp } from "../math";

/** Announcement marquee: constant drift that speeds up with scroll velocity. */
export function marqueeTick(): Tick {
  let half = 0;
  let x = 0;
  return {
    reset: () => { half = 0; },
    read(f) {
      if (!half) half = (f.e1("marq")?.scrollWidth || 0) / 2;
    },
    write(f) {
      const mq = f.e1("marq");
      if (!mq || f.rm) return;
      x = (x + (0.7 + Math.abs(f.vel) * 0.6) * f.dt) % (half || 1);
      mq.style.transform = `translate3d(${-x}px,0,0)`;
    }
  };
}

/**
 * Custom cursor for fine pointers: a white dot (mix-blend difference) that follows the mouse and
 * grows to show a label from the nearest [data-cursor] (View / Drag / Shop / Read).
 * The outer element only moves; the inner one only scales, so both stay transform-only.
 */
export function cursorTick(): Tick {
  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  const cur = { ...mouse };
  let label: string | null = null;
  let fine = matchMedia("(pointer:fine)").matches;
  let shownLabel: string | null | undefined;
  addEventListener("mousemove", (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-cursor],a,button") : null;
    label = target ? target.dataset.cursor || "" : null;
  });
  return {
    reset: () => { fine = matchMedia("(pointer:fine)").matches; },
    write(f) {
      const el = f.e1("cursor");
      if (!el) return;
      const on = fine && !f.rm;
      el.style.display = on ? "block" : "none";
      if (!on) return;
      const k = 1 - Math.pow(1 - 0.2, f.dt);
      cur.x = lerp(cur.x, mouse.x, k);
      cur.y = lerp(cur.y, mouse.y, k);
      el.style.transform = `translate3d(${cur.x}px,${cur.y}px,0)`;
      if (shownLabel !== label) {
        shownLabel = label;
        const size = label ? 72 : label === "" ? 40 : 14;
        set(f.e1("cursorDot"), { transform: `scale(${size / 72})` });
        const txt = f.e1("cursorTxt");
        if (txt) {
          txt.textContent = label || "";
          txt.style.opacity = label ? "1" : "0";
        }
      }
    }
  };
}
