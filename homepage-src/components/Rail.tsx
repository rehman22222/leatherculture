import { forwardRef, type PointerEvent } from "react";
import { PRODUCTS, SITE } from "@/lib/data";
import type { CataloguePrices } from "@/lib/catalogue";

/** Hook + stem at the top of every hanger (rail, product view, round rack). */
export function HangerHook({ small = false }: { small?: boolean }) {
  return (
    <div className={`hook${small ? " hook-sm" : ""}`} aria-hidden="true">
      <div className="hook-curve" />
      <div className="hook-stem" />
    </div>
  );
}

/** Four photos of one jacket, stacked: front, side R, back, side L. setViews() picks one. */
export function JacketViews({ p, name, shadow, shadowOther }: { p: (typeof PRODUCTS)[number]; name: string; shadow: string; shadowOther: string }) {
  const views = [p.cut, p.sideR, p.back, p.sideL];
  return (
    <>
      {views.map((src, k) => (
        <img
          key={src}
          data-m={name}
          src={src}
          alt={k === 0 ? p.alt : ""}
          width={291}
          height={342}
          draggable={false}
          className="jacket-view"
          style={{ opacity: k === 0 ? 1 : 0, filter: k === 0 ? shadow : shadowOther }}
          loading="lazy"
          decoding="async"
        />
      ))}
    </>
  );
}

type Props = {
  prices: CataloguePrices;
  active: number;
  onDown: (e: PointerEvent, i: number) => void;
  onSwipeMove: (e: PointerEvent) => void;
  onSwipeEnd: (e: PointerEvent) => void;
  onJacket: (i: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onView: () => void;
  onAdd: () => void;
};

export const Rail = forwardRef<HTMLElement, Props>(function Rail({ prices, active, onDown, onSwipeMove, onSwipeEnd, onJacket, onPrev, onNext, onView, onAdd }, ref) {
  const ap = PRODUCTS[active] || PRODUCTS[0];
  return (
    <section ref={ref} className="rail-sec" data-screen-label="02 Best sellers rail">
      <div className="rail-sticky">
        <div data-m="railHead" className="rail-head">
          <div className="wrap row-end">
            <div>
              <div className="chip chip-grey"><span className="chip-icon">♛</span>Our collection</div>
              <h2 className="rail-title">Our leather jackets and wear</h2>
            </div>
            <a href={`${SITE}/shop`} className="pill pill-dark">Shop leather jackets</a>
          </div>
        </div>
        <div data-m="rail" className="rail-bar" />
        <div data-m="hangWrap" className="rail-hangers" onPointerMove={onSwipeMove} onPointerUp={onSwipeEnd} onPointerCancel={onSwipeEnd}>
          {PRODUCTS.map((p, i) => (
            <div
              key={p.slug} data-analytics-product={p.slug} data-analytics-price={prices[p.slug]?.amount}
              data-m="hanger"
              className="hanger"
              data-cursor={i === active ? "Drag" : "View"}
              onClick={() => onJacket(i)}
              onPointerDown={(e) => onDown(e, i)}
            >
              <div data-m="swing" className="hanger-swing">
                <HangerHook />
                <div className="hanger-body">
                  <div data-m="cloth" className="hanger-cloth">
                    <JacketViews p={p} name="tv" shadow="drop-shadow(0 18px 22px rgba(0,0,0,.18)) drop-shadow(0 3px 4px rgba(0,0,0,.12))" shadowOther="drop-shadow(0 18px 22px rgba(0,0,0,.18))" />
                  </div>
                  <div className="hanger-neck-stem" />
                  <div className="hanger-neck" />
                  <div data-m="tag" className="price-tag-wrap">
                    <div className="price-thread" />
                    <div className="price-tag">
                      <div className="price-hole" />
                      <div>No. {String(i + 1).padStart(2, "0")}</div>
                      <div className="price-amount">{prices[p.slug]?.label || "Check price"}</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="hanger-floor" />
            </div>
          ))}
        </div>
        <div data-m="railInfo" className="rail-info">
          <div className="wrap row-end rail-info-row">
            <div className="rail-info-text">
              <div className="muted-13">{String(active + 1).padStart(2, "0")} / 05 · {ap.colour}</div>
              <div className="rail-name">{ap.full}</div>
              <div className="rail-price">{prices[ap.slug]?.label || "Check price"}</div>
              <div className="muted-13 rail-hint">⟷ Drag the jacket to turn it · click it to open</div>
            </div>
            <div className="rail-actions">
              <button type="button" onClick={onPrev} aria-label="Previous jacket" className="round-btn">←</button>
              <button type="button" onClick={onNext} aria-label="Next jacket" className="round-btn">→</button>
              <button type="button" onClick={onView} className="pill pill-grey">View jacket</button>
              <button type="button" onClick={onAdd} disabled={!prices[ap.slug]} className="pill pill-dark pill-48">{prices[ap.slug] ? "Add to cart — L" : "Price unavailable"}</button>
            </div>
          </div>
          <div className="wrap rail-progress"><div data-m="railBar" className="rail-progress-bar" /></div>
        </div>
      </div>
    </section>
  );
});
