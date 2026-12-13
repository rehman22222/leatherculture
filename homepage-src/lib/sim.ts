import { PRODUCTS } from "./data";

/** Pointer drag that turns a jacket: on the rail (centre jacket only) or in the product view. */
export type Drag = { kind: "rail" | "pdp"; i: number; x0: number; lx: number; th0: number; moved: boolean };

/**
 * Mutable motion state shared by the frame loop and the event handlers. Kept outside React state
 * because it changes every frame; React only hears about discrete changes (active jacket, view).
 */
export type Sim = {
  /** turn angle (deg) and angular velocity of each rail jacket */
  th: number[];
  om: number[];
  /** pendulum angle and velocity of each rail jacket */
  sw: number[];
  sv: number[];
  /** previous rail position of each jacket, for inertia */
  px: (number | null)[];
  pvx: number[];
  py: (number | null)[];
  pvy: number[];
  /** smoothed rail position (0..n-1) */
  rs: number | null;
  /** mobile rail's swipe-controlled destination (desktop continues to use scroll progress) */
  railTarget: number;
  lastRail: number;
  /** product-view jacket: turn angle, velocity and snap target */
  pth: number;
  pom: number;
  pTarget: number | null;
  drag: Drag | null;
  /** set briefly after a drag so the release does not count as a click */
  noClick: boolean;
  /** when the cart was last opened or changed: drives the decaying cart swing */
  cartT0: number;
};

export const createSim = (): Sim => {
  const n = PRODUCTS.length;
  return {
    th: Array(n).fill(0), om: Array(n).fill(0), sw: Array(n).fill(0), sv: Array(n).fill(0),
    px: Array(n).fill(null), pvx: Array(n).fill(0), py: Array(n).fill(null), pvy: Array(n).fill(0),
    rs: null, railTarget: 0, lastRail: 0, pth: 0, pom: 0, pTarget: null, drag: null, noClick: false, cartT0: 0
  };
};

/** The parts of React state the frame loop needs to read. */
export type UiState = { active: number; pdpOn: boolean; pdp: number; cartOpen: boolean };

/** Wind gust strength shared by the rail and the product view (same formula as the prototype). */
export const gustAt = (t: number) => Math.max(0, Math.sin(t * 0.37) * 0.6 + Math.sin(t * 0.83 + 1.3) * 0.4);
