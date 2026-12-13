import type { PointerEvent } from "react";
import { PRODUCTS, money, type Product } from "@/lib/data";
import type { CataloguePrices } from "@/lib/catalogue";
import { HangerHook, JacketViews } from "./Rail";

export type CartLine = {
  slug: string;
  name: string;
  price: string;
  unitPrice: number;
  variantId: string;
  variantName: string;
  image: string;
  qty: number;
};

/* ---------- product view ---------- */
type PdpProps = {
  prices: CataloguePrices;
  index: number;
  open: boolean;
  view: number;
  hinted: boolean;
  onDown: (e: PointerEvent) => void;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onAdd: () => void;
  onView: (k: number) => void;
};

export function ProductView({ prices, index, open, view, hinted, onDown, onClose, onPrev, onNext, onAdd, onView }: PdpProps) {
  const n = PRODUCTS.length, pd = PRODUCTS[index] || PRODUCTS[0];
  const prev = PRODUCTS[(index - 1 + n) % n], next = PRODUCTS[(index + 1) % n];
  return (
    <div data-m="pdp" role="dialog" aria-modal="true" aria-label={pd.full} className={`pdp${open ? " is-open" : ""}`}>
      <div data-m="pdpBg" className="pdp-bg">
        <div data-m="pdpWord" className="pdp-word" aria-hidden="true">{pd.word}</div>
      </div>
      <button type="button" data-m="pdIn" onClick={onClose} aria-label="Close jacket view" className="pdp-close">Close ✕</button>
      <div className="pdp-grid">
        <div data-cursor="Drag" onPointerDown={onDown} className="pdp-stage">
          <div data-m="pdIn" className="pdp-rail" />
          <div data-m="pdpJk" className="pdp-jacket">
            <div data-m="pdpSlide" className="pdp-slide">
              <div data-m="pdpSwing" className="pdp-swing">
                <HangerHook />
                <div className="hanger-body">
                  <JacketViews p={pd} name="pv" shadow="drop-shadow(0 24px 30px rgba(0,0,0,.2)) drop-shadow(0 4px 6px rgba(0,0,0,.12))" shadowOther="drop-shadow(0 24px 30px rgba(0,0,0,.2))" />
                  <div className="hanger-neck-stem" />
                  <div className="hanger-neck pdp-neck" />
                </div>
              </div>
            </div>
            <div className="pdp-floor" />
          </div>
          <div className="pdp-hint" style={{ opacity: hinted ? 0 : 1 }}>⟷ Drag to rotate</div>
        </div>
        <div className="pdp-info">
          <div data-m="pdIn" className="muted-13">No. {String(index + 1).padStart(2, "0")} / 05 · {pd.colour}</div>
          <h2 data-m="pdIn" className="pdp-name">{pd.full}</h2>
          <div data-m="pdIn" className="pdp-price"><span>{prices[pd.slug]?.label || "Check price"}</span><span className="pdp-size">Size L</span></div>
          <div data-m="pdIn" className="pdp-turn">
            <div className="muted-13">Turn the jacket</div>
            <div className="pdp-views">
              {["Front", "Side", "Back", "Side"].map((label, k) => (
                <button key={k} type="button" onClick={() => onView(k)} className={`pdp-view${view === k ? " is-on" : ""}`}>{label}</button>
              ))}
            </div>
          </div>
          <div data-m="pdIn" className="pdp-buy">
            <button type="button" onClick={onAdd} disabled={!prices[pd.slug]} className="pill pill-dark pill-50">{prices[pd.slug] ? "Add to cart — L" : "Price unavailable"}</button>
            <a href={pd.url} className="pill pill-grey pill-50">Open product page</a>
          </div>
          <div data-m="pdIn" className="pdp-facts">
            <div>Cash on delivery</div><div>5-7 days delivery across Pakistan</div><div>Free delivery on orders over Rs 10,000</div>
          </div>
          <div data-m="pdIn" className="pdp-nav">
            <button type="button" onClick={onPrev} className="pill pill-grey">← The {prev.word}</button>
            <button type="button" onClick={onNext} className="pill pill-grey">The {next.word} →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- cart drawer: opens like a wardrobe door ---------- */
type CartProps = {
  prices: CataloguePrices;
  lines: CartLine[];
  open: boolean;
  falling: Record<string, boolean>;
  onClose: () => void;
  onQty: (slug: string, delta: number) => void;
  onRemove: (slug: string) => void;
  onBrowse: () => void;
  checkoutUrl: string;
};

export function CartDrawer({ prices, lines, open, falling, onClose, onQty, onRemove, onBrowse, checkoutUrl }: CartProps) {
  const count = lines.reduce((a, c) => a + c.qty, 0);
  const available = lines.every(line => Boolean(prices[line.slug]));
  const sub = lines.reduce((a, c) => a + (prices[c.slug]?.amount || 0) * c.qty, 0);
  const del = sub === 0 || sub >= 10000 ? 0 : 250;
  const product = (slug: string): Product | undefined => PRODUCTS.find((p) => p.slug === slug);
  return (
    <>
      <div onClick={onClose} className={`cart-ov${open ? " is-open" : ""}`} />
      <div className={`cart-door${open ? " is-open" : ""}`}>
        <aside aria-label="Your cart" className="cart">
          <div className="cart-shade" />
          <div className="cart-handle" />
          <div className="cart-head">
            <div className="cart-head-title"><div>Your cart</div><div className="muted-13">{count === 1 ? "1 item" : `${count} items`}</div></div>
            <button type="button" onClick={onClose} className="pill pill-chip">Close</button>
          </div>
          <div className="cart-body">
            <div className="cart-rail-wrap">
              <div className="cart-rail" />
              <div className="cart-items">
                {lines.length === 0 ? (
                  <div className="cart-empty">
                    <div data-m="cartSwing" className="cart-empty-hanger">
                      <HangerHook small />
                      <div className="cart-empty-bar"><div className="cart-empty-neck" /><div className="cart-empty-wood" /></div>
                    </div>
                    <div className="cart-empty-txt">Your cart is empty.</div>
                    <button type="button" onClick={onBrowse} className="pill pill-dark">Browse jackets</button>
                  </div>
                ) : (
                  lines.map((c, i) => {
                    const p = product(c.slug), fall = !!falling[c.slug], delay = `${0.45 + i * 0.1}s`;
                    return (
                      <div
                        key={c.slug}
                        className="cart-item"
                        style={{
                          transform: !open ? "translateY(-70px) rotate(-8deg)" : fall ? "translateY(220px) rotate(24deg)" : "none",
                          opacity: !open || fall ? 0 : 1,
                          transition: fall ? "transform .55s cubic-bezier(.6,0,.9,.5), opacity .5s" : open ? `transform 1s cubic-bezier(.3,1.5,.5,1) ${delay}, opacity .4s ${delay}` : "transform .3s, opacity .2s"
                        }}
                      >
                        <div data-m="cartSwing" className="cart-swing">
                          <HangerHook small />
                          <div className="cart-photo">
                            <img src={p?.cut || c.image} alt={p?.alt || c.name} width={291} height={342} loading="lazy" decoding="async" draggable={false} />
                            <div className="cart-neck" />
                          </div>
                        </div>
                        <div className="cart-name">{c.name}</div>
                        <div className="cart-opt">{p?.colour || ""} / L</div>
                        <div className="cart-line">{prices[c.slug] ? money(prices[c.slug].amount * c.qty) : "Check price"}</div>
                        <div className="cart-qty">
                          <button type="button" onClick={() => (c.qty <= 1 ? onRemove(c.slug) : onQty(c.slug, -1))} aria-label="Decrease quantity">−</button>
                          <span>{c.qty}</span>
                          <button type="button" onClick={() => onQty(c.slug, 1)} aria-label="Increase quantity">+</button>
                        </div>
                        <button type="button" onClick={() => onRemove(c.slug)} className="cart-remove">Remove</button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
          <div className="cart-foot">
            <div className="cart-row"><span>Subtotal</span><span>{available ? money(sub) : "Check price"}</span></div>
            <div className="cart-row cart-row-muted"><span>Delivery</span><span>{!available || sub === 0 ? "—" : del === 0 ? "Free" : money(del)}</span></div>
            <div className="cart-row cart-row-total"><span>Total</span><span>{available ? money(sub + del) : "Check price"}</span></div>
            <a href={checkoutUrl} className="cart-checkout">Checkout</a>
            <div className="cart-cod">Cash on delivery · Pakistan</div>
          </div>
        </aside>
      </div>
    </>
  );
}

export function CartButton({ count, hidden, onOpen }: { count: number; hidden: boolean; onOpen: () => void }) {
  return (
    <button type="button" data-m="fab" onClick={onOpen} aria-label={count ? `Open cart, ${count} ${count === 1 ? "item" : "items"}` : "Open cart"} className="fab" style={{ transform: hidden ? "scale(0)" : "scale(1)" }}>
      <span aria-hidden="true">◫</span><span aria-hidden="true" className="fab-count">{count}</span>
    </button>
  );
}
