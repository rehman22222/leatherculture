"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import { CART_KEY, HERO_INITIAL_FRAME, HERO_THUMBS, PRODUCTS, REEL, SITE, type Product } from "@/lib/data";
import { fetchCataloguePrices, type CataloguePrices } from "@/lib/catalogue";
import { Engine } from "@/lib/engine";
import { ease, lerp, wrap } from "@/lib/math";
import { createSim, type UiState } from "@/lib/sim";
import { cursorTick, marqueeTick } from "@/lib/ticks/chrome";
import { heroTick } from "@/lib/ticks/hero";
import { cartSwingTick, pdpTick, railTick } from "@/lib/ticks/rail";
import { bandTick, categoriesTick, footerTick, parallaxTick, reviewsTick, ringTick } from "@/lib/ticks/sections";
import { intro, linkNavigation } from "@/lib/transitions";
import { Announcement, Cursor, Header, Strips } from "./Chrome";
import { Hero } from "./Hero";
import { CartButton, CartDrawer, ProductView, type CartLine } from "./Overlays";
import { Rail } from "./Rail";
import { Answers, Band, Categories, Footer, Journal, Reviews, Ring } from "./Sections";

const IN_OUT = "cubic-bezier(.7,0,.2,1)";
const OUT = "cubic-bezier(.2,.8,.2,1)";

const anim = (el: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions) => {
  if (!el || !("animate" in el)) return null;
  el.getAnimations().forEach((a) => a.cancel());
  return el.animate(frames, options);
};

const readCart = (): CartLine[] => {
  try {
    const items = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(items) ? items.filter((item) => item && item.slug) : [];
  } catch {
    return [];
  }
};

export default function MotionStore({ initialPrices }: { initialPrices: CataloguePrices }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const refs = {
    hero: useRef<HTMLElement>(null), rail: useRef<HTMLElement>(null), band: useRef<HTMLElement>(null),
    cat: useRef<HTMLElement>(null), rev: useRef<HTMLElement>(null), ring: useRef<HTMLElement>(null), foot: useRef<HTMLElement>(null)
  };
  const engineRef = useRef<Engine | null>(null);
  const sim = useRef(createSim()).current;
  const busy = useRef(false);
  const pdpSource = useRef<HTMLElement | null>(null);
  const heroSwipe = useRef({ id: -1, x: 0, y: 0 });
  const ringSwipe = useRef({ id: -1, x: 0, y: 0, lastX: 0, startAngle: 0, spinning: false, offset: 0, target: 0, velocity: 0 });
  const ringDragged = useRef(false);
  const railSwipe = useRef({ id: -1, x: 0, y: 0, start: 0, swiping: false });
  const heroSelection = useRef({ frame: HERO_INITIAL_FRAME });
  const reviewCarousel = useRef({ id: -1, x: 0, y: 0, lastX: 0, start: 0, dragging: false, position: 0, target: 0, velocity: 0 });

  const [dark, setDark] = useState(true);
  const [heroFrame, setHeroFrame] = useState(HERO_INITIAL_FRAME);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pdp, setPdp] = useState(0);
  const [pdpOn, setPdpOn] = useState(false);
  const [pView, setPView] = useState(0);
  const [hinted, setHinted] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [prices, setPrices] = useState<CataloguePrices>(initialPrices);
  const priceRequest = useRef(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [falling, setFalling] = useState<Record<string, boolean>>({});

  // the frame loop reads React state through this ref instead of re-subscribing every render
  const ui = useRef<UiState>({ active, pdpOn, pdp, cartOpen });
  ui.current = { active, pdpOn, pdp, cartOpen };
  const rm = () => engineRef.current?.rm ?? false;
  const q = (name: string) => Array.from(rootRef.current?.querySelectorAll<HTMLElement>(`[data-m="${name}"]`) ?? []);

  /* ---------- cart (same storage key and line shape as the live store's cart.js) ---------- */
  const lastCart = useRef<CartLine[]>([]);
  const cartAction = useRef(false);
  const cartLoaded = useRef(false);
  useEffect(() => { setCart(readCart()); cartLoaded.current = true; }, []);
  const refreshPrices = useCallback(async () => {
    const request = ++priceRequest.current;
    try {
      const next = await fetchCataloguePrices();
      if (request !== priceRequest.current) return null;
      setPrices(next);
      setCart(lines => lines.map(line => {
        const current = next[line.slug];
        return current ? { ...line, price: current.label, unitPrice: current.amount, variantId: current.variantId, variantName: current.variantName } : line;
      }));
      return next;
    } catch {
      // Keep the displayed snapshot during a refresh, but fail closed if the
      // current request actually fails. Cart actions always fetch again.
      if (request === priceRequest.current) setPrices({});
      return null;
    }
  }, []);
  useEffect(() => {
    void refreshPrices();
    return () => { priceRequest.current++; };
  }, [refreshPrices]);
  useEffect(() => {
    if (!cartLoaded.current) return;
    if (cartAction.current) {
      cartAction.current = false;
      window.dispatchEvent(new CustomEvent("lc:cart", { detail: [lastCart.current, cart] }));
    }
    lastCart.current = cart;
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* private mode */ }
  }, [cart]);

  useEffect(() => {
    if (cartOpen) window.dispatchEvent(new CustomEvent("lc:drawer", { detail: cart }));
  }, [cartOpen, cart]);
  useEffect(() => {
    if (!pdpOn) return;
    const slug = PRODUCTS[pdp]?.slug;
    if (slug) window.dispatchEvent(new CustomEvent("lc:preview", { detail: { slug, price: prices[slug]?.amount } }));
  }, [pdpOn, pdp, prices]);

  const add = useCallback(async (p: Product) => {
    const refreshed = await refreshPrices();
    // A preview switch can supersede the refresh while this add is in flight.
    // Re-fetch instead of silently dropping the customer's add action.
    let current = refreshed?.[p.slug];
    if (!refreshed) {
      try { current = (await fetchCataloguePrices())[p.slug]; } catch { return; }
    }
    if (!current) return;
    cartAction.current = true;
    sim.cartT0 = performance.now();
    setCart((lines) => {
      const next = lines.map((line) => ({ ...line }));
      const existing = next.find((line) => line.slug === p.slug);
      if (existing) { existing.qty = Math.min(20, existing.qty + 1); existing.price = current.label; existing.unitPrice = current.amount; existing.variantId = current.variantId; existing.variantName = current.variantName; }
      else next.push({ slug: p.slug, name: p.full, price: current.label, unitPrice: current.amount, variantId: current.variantId, variantName: current.variantName, image: p.img, qty: 1 });
      return next;
    });
    setCartOpen(true);
  }, [sim, refreshPrices]);

  // The header floats over the scene rather than staying sticky: moving up hides it, while moving
  // down brings it back. Near the top it is always available.
  useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - last;
        if (Math.abs(delta) > 8) {
          setHeaderVisible(y < 24 || delta > 0);
          last = y;
        }
        raf = 0;
      });
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => { removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);

  const setQty = (slug: string, delta: number) => {
    cartAction.current = true;
    sim.cartT0 = performance.now();
    setCart((lines) => lines.map((line) => (line.slug === slug ? { ...line, qty: Math.min(20, line.qty + delta) } : line)).filter((line) => line.qty > 0));
  };

  const dropItem = (slug: string) => {
    setFalling((f) => ({ ...f, [slug]: true }));
    setTimeout(() => {
      setFalling((f) => { const next = { ...f }; delete next[slug]; return next; });
      cartAction.current = true;
      setCart((lines) => lines.filter((line) => line.slug !== slug));
    }, rm() ? 0 : 560);
  };

  /** The jacket flies along a curve into the cart button, which bounces. */
  const fly = (from: HTMLElement | undefined, src: string, done: () => void) => {
    const fab = q("fab")[0], layer = q("flyLayer")[0];
    if (!from || !fab || !layer || rm()) return done();
    const a = from.getBoundingClientRect(), b = fab.getBoundingClientRect();
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    Object.assign(img.style, { position: "absolute", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, objectFit: "contain", objectPosition: "50% 0", filter: "drop-shadow(0 20px 30px rgba(0,0,0,.3))", willChange: "transform" });
    layer.appendChild(img);
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x2 = b.left + b.width / 2, y2 = b.top + b.height / 2;
    const x1 = lerp(x0, x2, 0.35), y1 = Math.min(y0, y2) - Math.min(260, innerHeight * 0.3);
    const frames: Keyframe[] = [];
    for (let j = 0; j <= 16; j++) {
      const u = j / 16, k = ease(u);
      const x = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * x1 + k * k * x2, y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * y1 + k * k * y2;
      frames.push({ transform: `translate(${x - x0}px,${y - y0}px) rotate(${Math.sin(u * Math.PI * 2) * -18 - u * 40}deg) scale(${lerp(1, 0.08, Math.pow(k, 1.4))})`, opacity: u > 0.94 ? 0 : 1 });
    }
    const flight = img.animate(frames, { duration: 1000, easing: "linear", fill: "forwards" });
    flight.onfinish = () => {
      img.remove();
      fab.animate([{ transform: "scale(1)" }, { transform: "scale(1.35) rotate(-10deg)" }, { transform: "scale(.9)" }, { transform: "scale(1)" }], { duration: 600, easing: "ease-out" });
      setTimeout(done, 180);
    };
  };

  /* ---------- scrolling to a jacket on the rail ---------- */
  const scrollToSection = (el: HTMLElement | null, f: number) => {
    if (!el) return;
    const top = el.getBoundingClientRect().top + scrollY, span = el.offsetHeight - innerHeight;
    scrollTo({ top: top + f * span + 2, behavior: "smooth" });
  };
  const goItem = (i: number) => {
    const next = Math.max(0, Math.min(PRODUCTS.length - 1, i));
    if (innerWidth < 900) {
      sim.railTarget = next;
      return;
    }
    scrollToSection(refs.rail.current, 0.08 + (0.86 * next) / (PRODUCTS.length - 1));
  };

  const beginRailSwipe = (e: ReactPointerEvent, i: number) => {
    if (e.pointerType !== "touch" || innerWidth >= 900) return down(e, "rail", i);
    railSwipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: sim.railTarget, swiping: false };
  };
  const moveRailSwipe = (e: ReactPointerEvent) => {
    const g = railSwipe.current;
    if (g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.swiping && (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy))) return;
    g.swiping = true;
    sim.railTarget = Math.max(0, Math.min(PRODUCTS.length - 1, g.start - dx / Math.max(130, innerWidth * 0.48)));
  };
  const endRailSwipe = (e: ReactPointerEvent) => {
    const g = railSwipe.current;
    if (g.id !== e.pointerId) return;
    g.id = -1;
    if (!g.swiping) return;
    sim.railTarget = Math.round(sim.railTarget);
    sim.noClick = true;
    setTimeout(() => { sim.noClick = false; }, 120);
  };

  const selectHeroFrame = (frame: number) => {
    heroSelection.current.frame = frame;
    setHeroFrame(frame);
  };

  // The hero photo changes by itself every five seconds. The timer is keyed on the current
  // frame, so choosing a thumbnail or swiping restarts the wait instead of having the chosen
  // photo replaced a moment later. Someone who asked for less motion gets none of this.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(() => {
      const next = (heroSelection.current.frame + 1) % Math.max(1, HERO_THUMBS.length);
      heroSelection.current.frame = next;
      setHeroFrame(next);
    }, 5000);
    return () => clearTimeout(id);
  }, [heroFrame]);

  const beginReviewDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button) return;
    const g = reviewCarousel.current;
    g.id = e.pointerId; g.x = g.lastX = e.clientX; g.y = e.clientY; g.start = g.position; g.dragging = false; g.velocity = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const moveReviewDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const g = reviewCarousel.current;
    if (g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.dragging && (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(dy))) return;
    g.dragging = true;
    const step = Math.max(180, innerWidth * 0.62);
    g.position = g.target = Math.max(0, Math.min(3, g.start - dx / step));
    g.velocity = -(e.clientX - g.lastX) / step;
    g.lastX = e.clientX;
  };
  const endReviewDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const g = reviewCarousel.current;
    if (g.id !== e.pointerId) return;
    g.id = -1;
    if (!g.dragging) return;
    g.dragging = false;
    g.target = Math.max(0, Math.min(3, Math.round(g.position + g.velocity * 2.4)));
  };

  // Mobile keeps vertical scrolling native. A deliberate horizontal swipe gives the two visual
  // scenes their desktop-style interaction: hero moves to the next story beat, the rack spins.
  const beginHeroSwipe = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== "touch") return;
    heroSwipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const endHeroSwipe = (e: ReactPointerEvent<HTMLElement>) => {
    const g = heroSwipe.current;
    heroSwipe.current.id = -1;
    if (g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
    const count = Math.max(1, HERO_THUMBS.length);
    selectHeroFrame((heroSelection.current.frame + (dx < 0 ? 1 : -1) + count) % count);
  };
  const beginRingSwipe = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== "touch") return;
    ringSwipe.current.id = e.pointerId;
    ringSwipe.current.x = ringSwipe.current.lastX = e.clientX;
    ringSwipe.current.y = e.clientY;
    ringSwipe.current.startAngle = ringSwipe.current.target;
    ringSwipe.current.spinning = false;
    ringSwipe.current.velocity = 0;
  };
  const moveRingSwipe = (e: ReactPointerEvent<HTMLElement>) => {
    const g = ringSwipe.current;
    if (g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.spinning && (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy))) return;
    g.spinning = true;
    g.target = g.startAngle - dx * 0.62;
    g.velocity = -(e.clientX - g.lastX) * 0.34;
    g.lastX = e.clientX;
  };
  const endRingSwipe = (e: ReactPointerEvent<HTMLElement>) => {
    const g = ringSwipe.current;
    if (g.id !== e.pointerId) return;
    g.id = -1;
    if (!g.spinning) return;
    ringDragged.current = true;
    setTimeout(() => { ringDragged.current = false; }, 120);
  };

  /* ---------- product view ---------- */
  const stagger = (delay: number) => {
    const r = rm();
    q("pdIn").forEach((el, i) => anim(el, [{ opacity: 0, transform: "translateY(36px)" }, { opacity: 1, transform: "none" }], { duration: r ? 1 : 800, delay: r ? 0 : delay + i * 70, easing: OUT, fill: "both" }));
    anim(q("pdpWord")[0], [{ opacity: 0, transform: "translateX(14vw)" }, { opacity: 1, transform: "none" }], { duration: r ? 1 : 1300, delay: r ? 0 : delay, easing: OUT, fill: "both" });
  };

  const openPdp = (i: number, from?: HTMLElement) => {
    if (busy.current || ui.current.pdpOn) return;
    void refreshPrices();
    busy.current = true;
    pdpSource.current = from || null;
    const src = from || q("hanger")[i], sr = src ? src.getBoundingClientRect() : null;
    sim.pTarget = Math.round(sim.th[i] / 90) * 90;
    sim.pth = sim.pTarget - 360;
    sim.pom = 0;
    flushSync(() => { setPdp(i); setPdpOn(true); setMenuOpen(false); });
    requestAnimationFrame(() => {
      document.documentElement.style.overflow = "hidden";
      const bg = q("pdpBg")[0], jk = q("pdpJk")[0], W = innerWidth, H = innerHeight, r = rm();
      const cx = sr ? sr.left + sr.width / 2 : W / 2, cy = sr ? sr.top + sr.height / 2 : H / 2, R = Math.hypot(W, H) * 1.1;
      anim(bg, [{ clipPath: `circle(0px at ${cx}px ${cy}px)` }, { clipPath: `circle(${R}px at ${cx}px ${cy}px)` }], { duration: r ? 1 : 1000, easing: IN_OUT, fill: "forwards" });
      if (jk && sr && !r) {
        const dr = jk.getBoundingClientRect();
        anim(jk, [{ transform: `translate(${sr.left - dr.left}px,${sr.top - dr.top}px) scale(${sr.width / dr.width})` }, { transform: "none" }], { duration: 1100, easing: IN_OUT });
      }
      stagger(380);
      setTimeout(() => { busy.current = false; }, r ? 0 : 1100);
    });
  };

  const closePdp = () => {
    if (busy.current || !ui.current.pdpOn) return;
    busy.current = true;
    const i = ui.current.pdp, r = rm();
    // coming back from a different jacket: jump the rail so the right hanger is in place to land on
    if (!pdpSource.current && i !== ui.current.active && refs.rail.current) {
      const el = refs.rail.current, top = el.getBoundingClientRect().top + scrollY, span = el.offsetHeight - innerHeight;
      scrollTo({ top: top + (0.08 + (0.86 * i) / (PRODUCTS.length - 1)) * span + 2, behavior: "instant" });
      engineRef.current?.snapScroll();
      sim.lastRail = i;
    }
    sim.th[i] = sim.pth;
    sim.om[i] = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const src = pdpSource.current || q("hanger")[i], jk = q("pdpJk")[0], bg = q("pdpBg")[0];
      q("pdIn").concat(q("pdpWord")).forEach((el) => anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: r ? 1 : 280, fill: "forwards" }));
      const W = innerWidth, H = innerHeight;
      const sr = src ? src.getBoundingClientRect() : ({ left: W / 2, top: H / 2, width: 1, height: 1 } as DOMRect);
      const cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2, R = Math.hypot(W, H) * 1.1;
      if (jk && !r) {
        const dr = jk.getBoundingClientRect();
        anim(jk, [{ transform: "none" }, { transform: `translate(${sr.left - dr.left}px,${sr.top - dr.top}px) scale(${sr.width / dr.width})` }], { duration: 900, easing: IN_OUT, fill: "forwards" });
      }
      anim(bg, [{ clipPath: `circle(${R}px at ${cx}px ${cy}px)` }, { clipPath: `circle(0px at ${cx}px ${cy}px)` }], { duration: r ? 1 : 850, delay: r ? 0 : 120, easing: IN_OUT, fill: "forwards" });
      setTimeout(() => {
        document.documentElement.style.overflow = "";
        flushSync(() => setPdpOn(false));
        jk?.getAnimations().forEach((a) => a.cancel());
        busy.current = false;
      }, r ? 20 : 1000);
    }));
  };

  const slidePdp = (dir: number) => {
    if (busy.current) return;
    void refreshPrices();
    busy.current = true;
    const n = PRODUCTS.length, ni = (ui.current.pdp + dir + n) % n, slide = q("pdpSlide")[0], r = rm();
    q("pdIn").concat(q("pdpWord")).forEach((el) => anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: r ? 1 : 220, fill: "forwards" }));
    const out = anim(slide, [{ transform: "none", opacity: 1 }, { transform: `translateX(${-dir * 60}vw) rotate(${-dir * 10}deg)`, opacity: 0 }], { duration: r ? 1 : 420, easing: "cubic-bezier(.6,0,.9,.4)", fill: "forwards" });
    const done = () => {
      sim.pTarget = 0;
      sim.pth = -dir * 200;
      sim.pom = 0;
      flushSync(() => setPdp(ni));
      anim(slide, [{ transform: `translateX(${dir * 60}vw) rotate(${dir * 14}deg)`, opacity: 0 }, { transform: `translateX(${-dir * 2}vw) rotate(${-dir * 3}deg)`, opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }], { duration: r ? 1 : 950, easing: OUT, fill: "both" });
      stagger(r ? 0 : 150);
      setTimeout(() => { busy.current = false; }, r ? 0 : 700);
    };
    if (out) out.onfinish = done;
    else done();
  };

  /* ---------- dragging a jacket to turn it ---------- */
  const down = (e: ReactPointerEvent, kind: "rail" | "pdp", i = ui.current.pdp) => {
    if (e.button) return;
    if (kind === "rail" && i !== ui.current.active) return;
    sim.drag = { kind, i, x0: e.clientX, lx: e.clientX, th0: kind === "rail" ? sim.th[i] : sim.pth, moved: false };
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = sim.drag;
      if (!d) return;
      const dx = e.clientX - d.x0;
      if (!d.moved) {
        if (Math.abs(dx) < 6) return;
        d.moved = true;
        if (d.kind === "pdp") sim.pTarget = null;
        setHinted(true);
      }
      const v = (e.clientX - d.lx) * 0.75;
      d.lx = e.clientX;
      if (d.kind === "rail") { sim.th[d.i] = d.th0 + dx * 0.75; sim.om[d.i] = v; }
      else { sim.pth = d.th0 + dx * 0.75; sim.pom = v; }
    };
    const up = () => {
      const d = sim.drag;
      if (!d) return;
      sim.drag = null;
      if (d.moved) { sim.noClick = true; setTimeout(() => { sim.noClick = false; }, 60); }
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
  }, [sim]);

  /* ---------- engine, intro, links, keys, reveal ---------- */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Consent controls must not mutate the server markup before React commits.
    root.dataset.lcHydrated = "true";
    window.dispatchEvent(new Event("lc:hydrated"));
    const engine = new Engine(root);
    engineRef.current = engine;
    (Object.keys(refs) as (keyof typeof refs)[]).forEach((key) => engine.section(key, refs[key].current));
    const getUi = () => ui.current;
    engine.add(cursorTick());
    engine.add(marqueeTick());
    engine.add(heroTick(setDark, heroSelection));
    engine.add(railTick(sim, getUi, setActive));
    engine.add(pdpTick(sim, getUi, setPView));
    engine.add(cartSwingTick(sim, getUi));
    engine.add(bandTick());
    engine.add(categoriesTick());
    engine.add(reviewsTick(reviewCarousel));
    engine.add(parallaxTick());
    engine.add(ringTick(ringSwipe));
    engine.add(footerTick());
    engine.start();
    intro(root, engine.rm);
    const stopLinks = linkNavigation(root, engine.rm);

    // reveal-on-scroll for [data-m="rv"] blocks below the fold
    let io: IntersectionObserver | null = null;
    if (!engine.rm && "IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target as HTMLElement;
        el.style.opacity = "1";
        el.style.transform = "none";
        io?.unobserve(el);
      }), { rootMargin: "0px 0px -8% 0px" });
      root.querySelectorAll<HTMLElement>('[data-m="rv"]').forEach((el) => {
        if (el.getBoundingClientRect().top < innerHeight * 0.92) return;
        el.style.opacity = "0";
        el.style.transform = "translateY(40px)";
        el.style.transition = "opacity .9s ease, transform 1.1s cubic-bezier(.2,.8,.2,1)";
        io?.observe(el);
      });
    }

    // The story video only plays while its section is on screen. iOS needs an explicit
    // load after the responsive source changes, then a retry once it can actually play.
    const video = root.querySelector<HTMLVideoElement>('[data-m="bandVid"]');
    const mobileVideo = window.matchMedia("(max-width: 809px)").matches;
    let videoInView = false;
    // The reel opens on a few seconds of nothing much, so playback starts past them and the
    // loop is run here instead of by the loop attribute, which would always replay from zero.
    const REEL_START = 3.5;
    const seekToStart = () => {
      if (!video) return;
      const end = Number.isFinite(video.duration) ? video.duration : 0;
      if (end && end <= REEL_START + 1) return; // a short clip has nothing to skip
      if (video.currentTime < REEL_START - 0.2) { try { video.currentTime = REEL_START; } catch { /* not seekable yet */ } }
    };
    const playVideo = () => {
      if (!video || !videoInView) return;
      video.muted = true;
      seekToStart();
      video.play().catch(() => { /* iOS will retry on canplay or the next intersection */ });
    };
    if (video && mobileVideo) {
      video.src = REEL.light;
      video.load();
    }
    const retryVideo = () => playVideo();
    const restart = () => {
      if (!video) return;
      try { video.currentTime = REEL_START; } catch { /* ignore */ }
      video.play().catch(() => {});
    };
    // A floor rather than a one-off seek: load() resets currentTime to zero and is called
    // again when the poster is attached, so a single seek at metadata time does not hold.
    video?.addEventListener("loadedmetadata", seekToStart);
    video?.addEventListener("timeupdate", seekToStart);
    video?.addEventListener("ended", restart);
    video?.addEventListener("canplay", retryVideo);
    video?.addEventListener("loadeddata", retryVideo);
    // iOS refuses muted autoplay outright in Low Power Mode, and will not say so: the reel
    // just sits on its poster behind the system's play triangle. A user gesture lifts that
    // ban, so the first touch or key anywhere on the page is used to start it, once.
    const startOnGesture = () => {
      if (video && video.paused) { video.muted = true; playVideo(); }
      if (!video || !video.paused) dropGesture();
    };
    const dropGesture = () => {
      removeEventListener("touchstart", startOnGesture);
      removeEventListener("pointerdown", startOnGesture);
      removeEventListener("keydown", startOnGesture);
    };
    addEventListener("touchstart", startOnGesture, { passive: true });
    addEventListener("pointerdown", startOnGesture, { passive: true });
    addEventListener("keydown", startOnGesture);
    // Attach the poster a screen early, so it is ready before the band is reached but never
    // competes with the hero's LCP image. Browsers without IntersectionObserver get it at once.
    let pio: IntersectionObserver | null = null;
    const attachPoster = () => {
      if (!video) return;
      const poster = video.dataset.poster;
      if (poster && !video.getAttribute("poster")) video.setAttribute("poster", poster);
      // preload is "none" so the reel never competes with the hero's LCP image; this is the
      // point, one screen early, where fetching it costs nothing and autoplay can succeed.
      if (video.preload === "none") { video.preload = "auto"; video.load(); }
      pio?.disconnect();
      pio = null;
    };
    if (video && "IntersectionObserver" in window) {
      pio = new IntersectionObserver(([en]) => { if (en.isIntersecting) attachPoster(); }, { rootMargin: "800px 0px" });
      pio.observe(video);
    } else {
      attachPoster();
    }

    let vio: IntersectionObserver | null = null;
    if (video && "IntersectionObserver" in window) {
      vio = new IntersectionObserver(([en]) => {
        videoInView = en.isIntersecting;
        if (videoInView) playVideo();
        else video.pause();
      }, { rootMargin: "200px 0px" });
      vio.observe(video);
    }

    return () => {
      engine.stop();
      stopLinks();
      io?.disconnect();
      vio?.disconnect();
      pio?.disconnect();
      video?.removeEventListener("canplay", retryVideo);
      video?.removeEventListener("loadeddata", retryVideo);
      video?.removeEventListener("loadedmetadata", seekToStart);
      video?.removeEventListener("timeupdate", seekToStart);
      video?.removeEventListener("ended", restart);
      dropGesture();
      engineRef.current = null;
      document.documentElement.style.overflow = "";
    };
    // refs and sim are stable for the component's lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (ui.current.cartOpen) setCartOpen(false);
      else if (ui.current.pdpOn) closePdp();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  // React may have replaced [data-m] elements: the engine re-queries them on the next frame.
  useLayoutEffect(() => { engineRef.current?.invalidate(); });

  const ap = PRODUCTS[active] || PRODUCTS[0], pd = PRODUCTS[pdp] || PRODUCTS[0];
  const count = cart.reduce((a, c) => a + c.qty, 0);

  return (
    <div ref={rootRef} className="lc-root">
      <Cursor />
      <Announcement />
      <Header dark={dark} menuOpen={menuOpen} visible={headerVisible || menuOpen} onToggleMenu={() => setMenuOpen((open) => !open)} />
      <Hero ref={refs.hero} onShop={() => goItem(0)} onPointerDown={beginHeroSwipe} onPointerUp={endHeroSwipe} onPointerCancel={endHeroSwipe} activeFrame={heroFrame} onSelectFrame={selectHeroFrame} />
      <Rail
        ref={refs.rail}
        prices={prices}
        active={active}
        onDown={beginRailSwipe}
        onSwipeMove={moveRailSwipe}
        onSwipeEnd={endRailSwipe}
        onJacket={(i) => { if (sim.noClick) return; if (i === ui.current.active) openPdp(i); else goItem(i); }}
        onPrev={() => goItem(Math.max(0, active - 1))}
        onNext={() => goItem(Math.min(PRODUCTS.length - 1, active + 1))}
        onView={() => openPdp(active)}
        onAdd={() => fly(q("hanger")[active], ap.cut, () => add(ap))}
      />
      <Band ref={refs.band} />
      <Categories ref={refs.cat} />
      <Reviews ref={refs.rev} onPointerDown={beginReviewDrag} onPointerMove={moveReviewDrag} onPointerUp={endReviewDrag} />
      <Journal />
      <Ring
        ref={refs.ring}
        onOpen={(i, from) => { if (!ringDragged.current) openPdp(i, from); }}
        onPointerDown={beginRingSwipe}
        onPointerMove={moveRingSwipe}
        onPointerUp={endRingSwipe}
      />
      <Answers />
      <Footer ref={refs.foot} />

      <CartButton count={count} hidden={cartOpen} onOpen={() => { sim.cartT0 = performance.now(); setCartOpen(true); }} />
      <CartDrawer
        prices={prices}
        lines={cart}
        open={cartOpen}
        falling={falling}
        onClose={() => setCartOpen(false)}
        onQty={setQty}
        onRemove={dropItem}
        onBrowse={() => { setCartOpen(false); if (!ui.current.pdpOn) goItem(0); }}
        checkoutUrl={`${SITE}/checkout`}
      />
      <ProductView
        prices={prices}
        index={pdp}
        open={pdpOn}
        view={pView}
        hinted={hinted}
        onDown={(e) => down(e, "pdp")}
        onClose={closePdp}
        onPrev={() => slidePdp(-1)}
        onNext={() => slidePdp(1)}
        onAdd={() => fly(q("pdpJk")[0], pd.cut, () => add(pd))}
        onView={(k) => { sim.pTarget = sim.pth + wrap(k * 90 - sim.pth); }}
      />
      <div data-m="flyLayer" aria-hidden="true" className="fly-layer" />
      <Strips />
    </div>
  );
}
