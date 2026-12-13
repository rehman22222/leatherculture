import { SITE } from "./data";

// Page transition: 7 black strips lift on load; before leaving for another leatherculture.shop
// page they sweep down with the white logo, then navigate.
const EASE = "cubic-bezier(.7,0,.2,1)";
const STORE_ORIGIN = new URL(SITE).origin;
const DIRECT_PATHS = new Set(["/account", "/cart", "/checkout"]);

const animate = (el: Element | undefined, frames: Keyframe[], options: KeyframeAnimationOptions) => {
  if (!el || !("animate" in el)) return null;
  el.getAnimations().forEach((a) => a.cancel());
  return el.animate(frames, options);
};

export function intro(root: HTMLElement, rm: boolean) {
  if (rm) return;
  root.querySelectorAll('[data-m="strip"]').forEach((el, i) =>
    animate(el, [{ transform: "scaleY(1)" }, { transform: "scaleY(0)" }], { duration: 900, delay: 200 + i * 55, easing: EASE, fill: "backwards" })
  );
  animate(root.querySelector('[data-m="curLogo"]') ?? undefined, [{ opacity: 1 }, { opacity: 0 }], { duration: 350, delay: 100, fill: "backwards" });
}

export function cover(root: HTMLElement, rm: boolean, done: () => void) {
  if (rm) return done();
  root.querySelectorAll<HTMLElement>('[data-m="strip"]').forEach((el, i) => {
    el.style.transformOrigin = "50% 100%";
    animate(el, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 650, delay: i * 50, easing: EASE, fill: "forwards" });
  });
  animate(
    root.querySelector('[data-m="curLogo"]') ?? undefined,
    [{ opacity: 0, transform: "translate(-50%,-30%)" }, { opacity: 1, transform: "translate(-50%,-50%)" }],
    { duration: 500, delay: 480, easing: "ease-out", fill: "forwards" }
  );
  setTimeout(done, 1050);
}

/**
 * Marketing pages get the strip transition. Account, cart and checkout stay normal links so
 * transactional actions open immediately and preserve the existing store's browser session.
 */
export function linkNavigation(root: HTMLElement, rm: boolean) {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!a || a.target === "_blank") return;
    const href = a.getAttribute("href") || "";
    const url = new URL(href, location.href);
    if (url.origin !== STORE_ORIGIN || DIRECT_PATHS.has(url.pathname)) return;
    e.preventDefault();
    cover(root, rm, () => { location.href = href; });
  };
  // returning with the back button restores a covered page from the bfcache: lift the strips
  const onShow = (e: PageTransitionEvent) => {
    if (!e.persisted) return;
    root.querySelectorAll('[data-m="strip"],[data-m="curLogo"]').forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  };
  root.addEventListener("click", onClick);
  addEventListener("pageshow", onShow);
  return () => {
    root.removeEventListener("click", onClick);
    removeEventListener("pageshow", onShow);
  };
}
