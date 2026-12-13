import { clamp, lerp } from "./math";

/** Everything a section needs for one frame. Built once per frame, after all layout reads. */
export type Frame = {
  W: number;
  H: number;
  /** Seconds since start. */
  t: number;
  /** Frame-time multiplier: 1 at 60 fps, 2 at 30 fps (clamped 0.25–3). */
  dt: number;
  /** prefers-reduced-motion. */
  rm: boolean;
  narrow: boolean;
  /** Smoothed scroll position; every scroll effect reads this, not window.scrollY. */
  sy: number;
  /** Smoothed scroll velocity in px per frame. */
  vel: number;
  E: (name: string) => HTMLElement[];
  e1: (name: string) => HTMLElement | undefined;
  rect: (section: string) => DOMRect | undefined;
  inView: (section: string) => boolean;
  /** 0–1 progress through a sticky section, from its top reaching the viewport top to its end. */
  prog: (section: string) => number;
};

/** A section's per-frame work: optional layout reads, then transform/opacity writes. */
export type Tick = {
  read?: (f: Frame) => void;
  write: (f: Frame) => void;
  /** Drop cached measurements (called on resize). */
  reset?: () => void;
};

export const set = (el: Element | null | undefined, css: Partial<CSSStyleDeclaration>) => {
  if (el) Object.assign((el as HTMLElement).style, css);
};

export class Engine {
  rm: boolean;
  private root: HTMLElement;
  private sections = new Map<string, HTMLElement>();
  private rects = new Map<string, DOMRect>();
  private els: Record<string, HTMLElement[]> | null = null;
  private ticks: Tick[] = [];
  private raf = 0;
  private t0 = performance.now();
  private lastT = 0;
  private sy = window.scrollY;
  private lastSy = window.scrollY;
  private vel = 0;
  private failed = false;
  private onVisibility = () => { this.lastT = performance.now(); };
  private onResize = () => this.ticks.forEach((tick) => tick.reset?.());
  private resizeObserver: ResizeObserver | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.addEventListener("visibilitychange", this.onVisibility);
    addEventListener("resize", this.onResize);
    if ("ResizeObserver" in window) {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(root);
    }
  }

  section(key: string, el: HTMLElement | null) {
    if (el) this.sections.set(key, el);
    else this.sections.delete(key);
  }

  add(tick: Tick) {
    this.ticks.push(tick);
  }

  /** Call after React renders: the set of [data-m] elements may have changed. */
  invalidate() {
    this.els = null;
  }

  q(name: string) {
    if (!this.els) {
      this.els = {};
      this.root.querySelectorAll<HTMLElement>("[data-m]").forEach((el) => {
        const key = el.dataset.m as string;
        (this.els![key] ||= []).push(el);
      });
    }
    return this.els[name] || [];
  }

  /** Smoothed scroll position, for code outside the loop that must stay in sync with it. */
  get scroll() {
    return this.sy;
  }

  /** Jump the smoothing to the real position, e.g. after an instant scrollTo. */
  snapScroll() {
    this.sy = this.lastSy = window.scrollY;
  }

  start() {
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      try {
        this.frame();
      } catch (error) {
        if (!this.failed) {
          this.failed = true;
          console.warn("motion frame failed", error);
        }
      }
    };
    loop();
  }

  stop() {
    cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this.onVisibility);
    removeEventListener("resize", this.onResize);
    this.resizeObserver?.disconnect();
  }

  private frame() {
    const now = performance.now();
    const dt = clamp((now - (this.lastT || now)) / 16.667, 0.25, 3);
    this.lastT = now;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const scrollY = window.scrollY;

    // Scroll smoothing: 0.14 per 60 fps frame, scaled so other frame rates feel the same.
    this.sy = this.rm ? scrollY : lerp(this.sy, scrollY, 1 - Math.pow(1 - 0.14, dt));
    if (Math.abs(this.sy - scrollY) < 0.3) this.sy = scrollY;
    const dv = this.sy - this.lastSy;
    this.lastSy = this.sy;
    this.vel = lerp(this.vel, dv, 1 - Math.pow(1 - 0.15, dt));

    // 1. All layout reads.
    this.rects.clear();
    this.sections.forEach((el, key) => this.rects.set(key, el.getBoundingClientRect()));
    const sy = this.sy;
    const rect = (key: string) => this.rects.get(key);
    const f: Frame = {
      W, H, dt, rm: this.rm, narrow: W < 900, sy, vel: this.vel,
      t: (now - this.t0) / 1000,
      E: (name) => this.q(name),
      e1: (name) => this.q(name)[0],
      rect,
      inView: (key) => {
        const r = rect(key);
        return !!r && r.bottom > -50 && r.top < H + 50;
      },
      prog: (key) => {
        const r = rect(key);
        if (!r) return 0;
        const top = r.top + (scrollY - sy);
        return clamp(-top / Math.max(1, r.height - H));
      }
    };
    for (const tick of this.ticks) tick.read?.(f);
    // 2. All writes (transform and opacity).
    for (const tick of this.ticks) tick.write(f);
  }
}
