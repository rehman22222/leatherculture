import { set, type Tick } from "../engine";
import { clamp, ease, eo, lerpRect, wrap } from "../math";

/** Brand story (280vh, sticky): video card grows to full screen; words light up one by one. */
export function bandTick(): Tick {
  let sizedKey = "";
  return {
    reset: () => { sizedKey = ""; },
    write(f) {
      if (!f.inView("band")) return;
      const bp = f.prog("band");
      const frame = f.e1("bandFrame");
      if (!frame) return;
      // Measure the frame rather than the window. On a phone the address bar slides away and
      // innerHeight changes, but the frame is sized in CSS; sizing the video to innerHeight
      // left the frame's own dark background showing as a band under the picture.
      const W = frame.clientWidth || f.W, H = frame.clientHeight || f.H;
      const g = ease(clamp(bp / 0.4));
      // The card opens from 46% of the width on a desktop. At phone width that is about
      // 180px, a stamp adrift in an empty screen, so a narrow screen starts it nearly full.
      const w0 = W < 760 ? W * 0.84 : Math.min(W * 0.46, 560), h0 = Math.min(H * 0.6, w0 * 1.25);
      const r = lerpRect({ x: (W - w0) / 2, y: (H - h0) / 2, w: w0, h: h0, r: 18 }, { x: 0, y: 0, w: W, h: H, r: 0 }, g);
      // full-screen frame clipped to the card: same picture as resizing it, without layout work
      set(frame, { clipPath: g < 1 ? `inset(${r.y.toFixed(2)}px ${(W - r.x - r.w).toFixed(2)}px ${(H - r.y - r.h).toFixed(2)}px ${r.x.toFixed(2)}px round ${r.r.toFixed(2)}px)` : "none" });
      // the prototype's video was object-fit: cover in the card at scale 1.25 → 1; reproduce that
      // crop on the full-screen video: scale to the card's cover size, centred on the card
      const vid = f.e1("bandVid") as HTMLVideoElement | undefined;
      if (vid) {
        const vw = vid.videoWidth || 1080, vh = vid.videoHeight || 1350;
        const full = Math.max(W / vw, H / vh), card = Math.max(r.w / vw, r.h / vh);
        // the element must be the whole cover box, not cropped to the screen, before it is scaled
        const key = `${W}x${H}:${vw}x${vh}`;
        if (key !== sizedKey) {
          sizedKey = key;
          set(vid, { left: `${(W - vw * full) / 2}px`, top: `${(H - vh * full) / 2}px`, width: `${vw * full}px`, height: `${vh * full}px`, objectFit: "fill" });
        }
        const s = (card / full) * (1.25 - g * 0.25);
        vid.style.transform = `translate3d(${(r.x + r.w / 2 - W / 2).toFixed(2)}px,${(r.y + r.h / 2 - H / 2).toFixed(2)}px,0) scale(${s.toFixed(5)})`;
      }
      set(f.e1("bandShade"), { opacity: String(0.25 + g * 0.3) });
      const wk = clamp((bp - 0.3) / 0.35) * 6;
      f.E("bw").forEach((el, i) => {
        const k = clamp(wk - i);
        set(el, { opacity: String(0.18 + k * 0.82), transform: `translate3d(0,${(1 - k) * 18}px,0)` });
      });
      const rest = clamp((bp - 0.66) / 0.16);
      set(f.e1("bandRest"), { opacity: String(rest), transform: `translate3d(0,${(1 - rest) * 24}px,0)` });
      set(f.e1("bandTag"), { opacity: String(clamp((bp - 0.2) / 0.15)) });
    }
  };
}

/** Categories: tiles rise in with a clip-path reveal, photos drift with a light parallax. */
export function categoriesTick(): Tick {
  let imgRects: DOMRect[] = [];
  return {
    read(f) {
      imgRects = f.rm || !f.inView("cat") ? [] : f.E("catImg").map((img) => (img.parentNode as HTMLElement).getBoundingClientRect());
    },
    write(f) {
      const r = f.rect("cat");
      if (!r || r.bottom <= 0 || r.top >= f.H) return;
      const H = f.H, p = clamp((H - r.top) / (H * 0.9));
      f.E("cat").forEach((el, i) => {
        const k = f.rm ? 1 : eo(clamp(p * 2.2 - 0.5 - i * 0.18));
        set(el, { opacity: String(k), clipPath: `inset(${(1 - k) * 30}% 0 0 0 round 12px)`, transform: `translate3d(0,${(1 - k) * 80}px,0)` });
      });
      if (f.rm) return;
      f.E("catImg").forEach((img, i) => {
        const rr = imgRects[i];
        if (!rr) return;
        const kk = (rr.top + rr.height / 2 - H / 2) / H;
        img.style.translate = `0 ${kk * -8}%`;
      });
    }
  };
}

/** Reviews (420vh, sticky): leather tags slide along a rail, swing, and light up word by word. */
export type ReviewCarousel = { position: number; target: number; velocity: number; dragging: boolean };

export function reviewsTick(carousel?: { current: ReviewCarousel }): Tick {
  let lay: { tagW: number; tagGap: number } | null = null;
  let smooth: number | null = null;
  let lastTx: number | null = null, lastVx = 0;
  let ang: number[] = [], vel: number[] = [];
  return {
    reset: () => { lay = null; },
    read(f) {
      if (lay || !f.inView("rev")) return;
      const tags = f.E("revTag");
      lay = { tagW: tags[0] ? tags[0].offsetWidth : 600, tagGap: tags.length > 1 ? tags[1].offsetLeft - tags[0].offsetLeft : 640 };
    },
    write(f) {
      if (!f.inView("rev")) return;
      const { W, H, t, rm, dt } = f;
      const tags = f.E("revTag"), n = tags.length || 1;
      const qp = f.prog("rev");
      const scrollIdx = clamp((qp - 0.1) / 0.78) * (n - 1);
      let rvi = scrollIdx;
      if (carousel) {
        const gesture = carousel.current;
        if (!gesture.dragging) {
          gesture.position += (gesture.target - gesture.position) * (1 - Math.pow(0.72, dt));
          gesture.target = clamp(gesture.target + gesture.velocity * dt, 0, n - 1);
          gesture.velocity *= Math.pow(0.82, dt);
          if (Math.abs(gesture.velocity) < 0.002) gesture.velocity = 0;
        }
        rvi = gesture.position;
      } else if (smooth == null || rm) smooth = scrollIdx;
      else smooth += (scrollIdx - smooth) * (1 - Math.pow(0.88, dt));
      if (!carousel) rvi = smooth as number;
      f.E("star").forEach((el, i) => {
        const j = Math.floor(i / 5), k = rm ? 1 : eo(clamp((rvi - j + 0.7) * 2.5 - (i % 5) * 0.2));
        set(el, { transform: `scale(${(0.3 + k * 0.7).toFixed(3)}) rotate(${((1 - k) * -90).toFixed(1)}deg)`, opacity: k.toFixed(3) });
      });
      const r = f.rect("rev"), top = r ? r.top : H;
      const track = f.e1("revTrack");
      if (!track || !tags.length || !r || top >= H || top <= -r.height) return;
      const L = lay || { tagW: 600, tagGap: 640 };
      const tx = W / 2 - L.tagW / 2 - rvi * L.tagGap;
      track.style.transform = `translate3d(${tx.toFixed(1)}px,0,0)`;
      const dIn = rm ? 1 : eo(clamp((H - top) / (H * 0.85)));
      set(f.e1("revDrop"), { transform: `translate3d(0,${((1 - dIn) * -H * 0.7).toFixed(1)}px,0)` });
      const vx = lastTx == null ? 0 : tx - lastTx, ax = vx - lastVx;
      lastTx = tx; lastVx = vx;
      if (ang.length !== tags.length) { ang = tags.map(() => 0); vel = tags.map(() => 0); }
      tags.forEach((tag, j) => {
        let a = ang[j], v = vel[j];
        v += (-0.012 * a - 0.065 * v + clamp(ax, -14, 14) * 0.035 + (rm ? 0 : Math.sin(t * 0.9 - j) * 0.004)) * dt;
        a = clamp(a + v * dt, -10, 10);
        ang[j] = a; vel[j] = v;
        const off = Math.min(1, Math.abs(rvi - j));
        tag.style.transform = rm ? "none" : `rotate(${a.toFixed(3)}deg) scale(${(1 - off * 0.08).toFixed(4)})`;
        tag.style.opacity = (1 - off * 0.45).toFixed(3);
        const words = (tag as HTMLElement & { _qw?: HTMLElement[] })._qw ||= Array.from(tag.querySelectorAll<HTMLElement>('[data-m="qw"]'));
        const lit = clamp((rvi - j + 0.65) / 0.6) * (words.length || 1);
        words.forEach((el, i) => {
          const on = rm || i < lit;
          const word = el as HTMLElement & { _on?: boolean };
          if (word._on !== on) { word._on = on; el.style.color = on ? "#f6ead8" : "rgba(246,234,216,.3)"; }
        });
      });
      f.E("revDot").forEach((el, j) => {
        const k = 1 - Math.min(1, Math.abs(rvi - j));
        el.style.width = `${(8 + k * 18).toFixed(1)}px`;
        el.style.opacity = (0.2 + k * 0.8).toFixed(3);
      });
    }
  };
}

/** Journal images drift slightly against the scroll. */
export function parallaxTick(): Tick {
  let rects: DOMRect[] = [];
  return {
    read(f) {
      // Parallax needs layout reads for every editorial image. It is subtle enough to skip on
      // phones, where removing those reads makes swiping and scroll motion much smoother.
      rects = f.rm || f.narrow ? [] : f.E("par").map((el) => (el.parentNode as HTMLElement).getBoundingClientRect());
    },
    write(f) {
      if (f.rm || f.narrow) return;
      f.E("par").forEach((el, i) => {
        const r = rects[i];
        if (!r || r.bottom < 0 || r.top > f.H) return;
        el.style.transform = `translate3d(0,${((r.top + r.height / 2 - f.H / 2) / f.H) * -10}%,0)`;
      });
    }
  };
}

/** "Join the culture": a round 3D rack of ten jackets turning with the scroll and a slow drift. */
export type RingSwipe = { offset: number; target: number; velocity: number };

export function ringTick(swipe?: { current: RingSwipe }): Tick {
  let cardW = 0, radius = 0, drift = 0, lastBase: number | null = null, lastOm = 0;
  let sw: number[] = [], sv: number[] = [];
  return {
    reset: () => { cardW = 0; },
    read(f) {
      if (!cardW) cardW = f.E("ringCard")[0]?.offsetWidth || 180;
    },
    write(f) {
      const r = f.rect("ring");
      if (!r || r.bottom <= 0 || r.top >= f.H) return;
      const { t, rm, dt } = f, pr = f.prog("ring");
      const lively = !rm || f.narrow;
      const cards = f.E("ringCard"), n = cards.length || 1, step = 360 / n;
      const swings = f.E("ringSwing"), fronts = f.E("ringF"), backs = f.E("ringB");
      drift += lively ? 0.07 * dt : 0;
      // On touch devices a horizontal swipe can turn the rack as well as scroll progress.
      // Ease the manual angle so the jackets retain their natural hanging swing after release.
      if (swipe) {
        const gesture = swipe.current;
        gesture.offset += (gesture.target - gesture.offset) * (1 - Math.pow(0.82, dt));
        gesture.target += gesture.velocity * dt;
        gesture.velocity *= Math.pow(0.88, dt);
        if (Math.abs(gesture.velocity) < 0.01) gesture.velocity = 0;
      }
      const base = pr * 300 + drift + (swipe?.current.offset || 0), om = base - (lastBase ?? base), dom = om - lastOm;
      lastBase = base; lastOm = om;
      const R = Math.round(cardW * 1.75), D = Math.round(R + cardW * 0.55);
      if (R !== radius) {
        radius = R;
        set(f.e1("ringRail"), { width: `${2 * R}px`, height: `${2 * R}px`, transform: `translate(-50%,-50%) translateZ(${-D}px) rotateX(90deg)` });
        set(f.e1("ringPole"), { height: `${Math.round(cardW * 0.75)}px`, transform: `translateZ(${-D}px)` });
      }
      if (sw.length !== cards.length) { sw = cards.map(() => 0); sv = cards.map(() => 0); }
      cards.forEach((el, i) => {
        const a = wrap(i * step - base), c = Math.cos((a * Math.PI) / 180);
        el.style.transform = `translateX(-50%) translateZ(${-D}px) rotateY(${a.toFixed(2)}deg) translateZ(${R}px)`;
        const front = clamp((c + 0.12) / 0.24);
        if (fronts[i]) fronts[i].style.opacity = front.toFixed(3);
        if (backs[i]) backs[i].style.opacity = (1 - front).toFixed(3);
        let s = sw[i], v = sv[i];
        v += (-0.014 * s - 0.06 * v - clamp(dom, -3, 3) * 0.9 * c + (lively ? Math.sin(t * 1.3 - i * 0.7) * 0.006 : 0)) * dt;
        s = clamp(s + v * dt, -14, 14);
        sw[i] = s; sv[i] = v;
        if (swings[i]) swings[i].style.transform = lively ? `rotate(${s.toFixed(3)}deg)` : "none";
      });
    }
  };
}

/** Footer: the big logo rises and scales in. */
export function footerTick(): Tick {
  return {
    write(f) {
      const r = f.rect("foot");
      if (!r) return;
      const p = clamp((f.H - r.top) / r.height);
      set(f.e1("bigLogo"), {
        transform: f.rm ? "none" : `translate3d(0,${(1 - p) * 80}px,0) scale(${0.85 + p * 0.15})`,
        opacity: String(f.rm ? 1 : clamp(p * 1.6))
      });
    }
  };
}
