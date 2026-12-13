// Easing and interpolation helpers, identical to the prototype's.
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Cubic in-out. */
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Cubic out. */
export const eo = (t: number) => 1 - Math.pow(1 - t, 3);
/** Wraps an angle into -180..180. */
export const wrap = (a: number) => (((a % 360) + 540) % 360) - 180;

export type Rect = { x: number; y: number; w: number; h: number; r: number };
export const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  w: lerp(a.w, b.w, t),
  h: lerp(a.h, b.h, t),
  r: lerp(a.r, b.r, t)
});
