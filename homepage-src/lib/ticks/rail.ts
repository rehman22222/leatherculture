import { set, type Tick } from "../engine";
import { clamp, ease, eo, wrap } from "../math";
import { gustAt, type Sim, type UiState } from "../sim";

/**
 * Shows the right one of four photos (front, side R, back, side L) for a turn angle, with a
 * perspective tilt and squash so the change reads as the jacket turning.
 */
export function setViews(views: HTMLElement[], base: number, angle: number) {
  for (let k = 0; k < 4; k++) {
    const el = views[base + k] as HTMLElement & { _v?: number };
    if (!el) continue;
    const df = wrap(angle - k * 90), c = Math.cos((df * Math.PI) / 180), u = clamp((c - 0.62) / 0.16), op = u * u * (3 - 2 * u);
    if (op <= 0) {
      if (el._v !== 0) { el.style.opacity = "0"; el._v = 0; }
      continue;
    }
    el._v = 1;
    el.style.opacity = op.toFixed(3);
    el.style.transform = `perspective(900px) rotateY(${(df * 0.55).toFixed(2)}deg) scaleX(${(0.88 + 0.12 * c).toFixed(4)})`;
  }
}

/**
 * Best-sellers rail (640vh, sticky): five jackets on hangers. Scrolling moves the rail; the centre
 * jacket faces front and its neighbours turn sideways and pack in like a closet. Each jacket is a
 * damped pendulum driven by the rail's motion and by wind gusts travelling along the rail.
 */
export function railTick(sim: Sim, ui: () => UiState, onActive: (i: number) => void): Tick {
  let lay: { headB: number; infoH: number } | null = null;
  let railTop = -1;
  let itemW = -1;
  return {
    reset: () => { lay = null; },
    read(f) {
      if (lay) return;
      const head = f.e1("railHead"), info = f.e1("railInfo");
      lay = { headB: head ? head.offsetTop + head.offsetHeight : f.H * 0.3, infoH: info ? info.offsetHeight - 40 : 170 };
    },
    write(f) {
      const { W, H, t, rm, dt } = f, n = sim.th.length, state = ui();
      const rp = f.prog("rail");
      const rect = f.rect("rail");
      const rTop = rect ? rect.top + (window.scrollY - f.sy) : 0;
      const drop = f.narrow ? 1 : clamp((H * 0.75 - rTop) / (H * 0.75));
      const railP = f.narrow ? sim.railTarget : clamp((rp - 0.08) / 0.86) * (n - 1);
      const L = lay || { headB: H * 0.3, infoH: 170 };

      // rail height and jacket size follow the viewport; layout writes only when they change
      const top = Math.max(H * 0.3, L.headB + 28);
      if (top !== railTop) { railTop = top; set(f.e1("rail"), { top: `${top - 2}px` }); set(f.e1("hangWrap"), { top: `${top}px` }); }
      const maxH = H - top - L.infoH - 20;
      const w = Math.max(120, Math.min(W < 760 ? W * 0.6 : W * 0.24, 330, (maxH - 40) / 1.175));
      if (w !== itemW) { itemW = w; f.E("hanger").forEach((el) => { el.style.width = `${w}px`; }); }

      if (sim.rs == null || rm) sim.rs = railP;
      else sim.rs += (railP - sim.rs) * (1 - Math.pow(0.9, dt));
      if (Math.abs(sim.rs - railP) < 0.0005) sim.rs = railP;
      const rs = sim.rs;
      sim.lastRail = rs;

      set(f.e1("rail"), { transform: `scaleX(${eo(clamp(drop * 1.5))})` });
      set(f.e1("railBar"), { transform: `scaleX(${(rs + 1) / n})` });
      const act = Math.round(rs);
      if (act !== state.active) onActive(act);
      if (!f.inView("rail")) return;

      const gNear = w * 0.9, gSide = w * 0.46;
      const gust = gustAt(t);
      const sws = f.E("swing"), cls = f.E("cloth"), tvs = f.E("tv"), tags = f.E("tag");
      f.E("hanger").forEach((el, i) => {
        const d = i - rs, ad = Math.abs(d), sg = Math.sign(d), dr = rm ? 1 : eo(clamp(drop * 1.6 - i * 0.1));
        const near = Math.min(ad, 1), x = sg * (near * gNear + Math.max(0, ad - 1) * gSide), y = -(1 - dr) * H;
        el.style.transform = `translate3d(${(x - w / 2).toFixed(2)}px,${y.toFixed(2)}px,0) scale(${(1 - near * 0.1 - Math.max(0, ad - 1) * 0.03).toFixed(4)})`;
        el.style.opacity = String(1 - clamp((ad - 2.6) / 1.2));
        el.style.zIndex = String(20 - Math.round(ad * 3));
        if (tags[i]) tags[i].style.opacity = String(1 - clamp(ad * 2.5));

        // pendulum: gravity + damping + inertia from rail motion + wind
        const vx = sim.px[i] == null ? 0 : (x - (sim.px[i] as number)) / dt, ax = vx - sim.pvx[i];
        sim.px[i] = x; sim.pvx[i] = vx;
        const vy = sim.py[i] == null ? 0 : (y - (sim.py[i] as number)) / dt, ay = vy - sim.pvy[i];
        sim.py[i] = y; sim.pvy[i] = vy;
        const ww = 0.35 + gust * 1.1;
        const wind = rm ? 0 : (Math.sin(t * 1.25 - i * 0.55) * 0.6 + Math.sin(t * 0.7 - i * 0.37 + 1) * 0.4) * (0.018 + gust * 0.05);
        let a = sim.sw[i], v = sim.sv[i];
        const acc = -0.012 * a - 0.065 * v + clamp(ax, -12, 12) * 0.32 + (ay < 0 ? -ay * 0.05 * Math.sin(i * 2.1 + 1) : 0) + wind;
        v += acc * dt;
        a = clamp(a + v * dt, -16, 16);
        sim.sw[i] = a; sim.sv[i] = v;
        if (sws[i]) sws[i].style.transform = rm ? "none" : `rotate(${a.toFixed(3)}deg)`;
        const ph = t * 1.1 - i * 0.55;
        if (cls[i]) cls[i].style.transform = rm ? "none" : `skewX(${(clamp(v * 2.4, -4, 4) + Math.sin(ph * 1.7 + 0.9) * 0.45 * ww).toFixed(3)}deg) scaleY(${(1 - Math.abs(Math.sin(ph * 1.3)) * 0.004 * ww).toFixed(4)})`;

        // turning: the centre jacket snaps to the nearest 90°, the others back to front
        const dragging = sim.drag && sim.drag.kind === "rail" && sim.drag.i === i;
        if (!dragging) {
          const target = i === state.active ? Math.round((sim.th[i] + sim.om[i] * 5.25) / 90) * 90 : Math.round(sim.th[i] / 360) * 360;
          sim.om[i] = sim.om[i] * 0.84 + (target - sim.th[i]) * 0.03;
          sim.th[i] += sim.om[i];
        }
        const turn = -sg * ease(near) * 90;
        if (ad < 4) setViews(tvs, i * 4, sim.th[i] + turn + (rm ? 0 : v * 3 + Math.sin(ph * 0.7 + 1.1) * 3 * ww));
        el.style.visibility = state.pdpOn && state.pdp === i ? "hidden" : "visible";
      });
    }
  };
}

/** Product view: the jacket keeps turning toward its target view and sways gently in the wind. */
export function pdpTick(sim: Sim, ui: () => UiState, onView: (v: number) => void): Tick {
  let view = 0;
  return {
    write(f) {
      if (!ui().pdpOn) return;
      const { t, rm } = f, gust = gustAt(t);
      if (!(sim.drag && sim.drag.kind === "pdp")) {
        const target = sim.pTarget != null ? sim.pTarget : Math.round((sim.pth + sim.pom * 5.25) / 90) * 90;
        sim.pom = sim.pom * 0.84 + (target - sim.pth) * 0.03;
        sim.pth += sim.pom;
      }
      setViews(f.E("pv"), 0, sim.pth + (rm ? 0 : Math.sin(t * 0.8) * 4 * (0.4 + gust)));
      set(f.e1("pdpSwing"), { transform: rm ? "none" : `rotate(${Math.sin(t * 1.1) * 0.8 * (0.4 + gust) + clamp(sim.pom * 0.06, -4, 4)}deg)` });
      const nv = (((Math.round(wrap(sim.pth) / 90) % 4) + 4) % 4);
      if (nv !== view) { view = nv; onView(nv); }
    }
  };
}

/** Hangers in the open cart swing hard on opening, then settle to a gentle sway. */
export function cartSwingTick(sim: Sim, ui: () => UiState): Tick {
  return {
    write(f) {
      if (!ui().cartOpen) return;
      const els = f.E("cartSwing");
      if (!els.length) return;
      const age = (performance.now() - sim.cartT0) / 1000, A = f.rm ? 0 : 9 * Math.exp(-age * 1.2) + 1.2;
      els.forEach((el, i) => { el.style.transform = `rotate(${Math.sin(f.t * 2.4 - i * 0.9) * A}deg)`; });
    }
  };
}
