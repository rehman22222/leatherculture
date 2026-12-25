import { forwardRef, useState, type PointerEventHandler } from "react";
import { CATEGORIES, FACTS, FAQ, JOURNAL, LOGO_WHITE, PRODUCTS, REEL, REVIEWS, SITE } from "@/lib/data";
import { HangerHook } from "./Rail";

/* ---------- 03 Brand story ---------- */
export const Band = forwardRef<HTMLElement, { playing: boolean; onToggle: () => void }>(function Band({ playing, onToggle }, ref) {
  return (
    <section ref={ref} className="band" data-screen-label="03 Brand story">
      <div className="band-sticky">
        <div data-m="bandFrame" className="band-frame">
          {/* The poster is attached by MotionStore when this section nears the viewport: the band is the
          third screen, and its 31 KB poster competed with the hero on the initial load. .band-frame
          carries the same #2a2622 backdrop meanwhile, so nothing flashes white. */}
        <video data-m="bandVid" className="band-vid" src={REEL.src} data-poster={REEL.poster} muted loop playsInline preload="none" aria-hidden="true" />
          <div data-m="bandShade" className="band-shade" />
        </div>
        <div className="band-copy">
          <div data-m="bandTag" className="band-tag"><span>LeatherCulture</span>Crafted in Pakistan</div>
          <h2>
            {["Leather", "made", "by", "hand", "in", "Pakistan"].map((word, i) => (
              <span key={word}>{i ? " " : ""}<span data-m="bw" className="band-word">{word}</span></span>
            ))}
          </h2>
          <div data-m="bandRest" className="band-rest">
            <p>LeatherCulture started with one idea: leather that is more than a jacket. Every piece is cut, stitched and finished by hand so it wears in, not out, and becomes part of your story.</p>
            <div className="band-ctas">
              <a href={`${SITE}/about`} className="pill pill-white">Our story</a>
              <a href={`${SITE}/contact`} className="pill pill-glass">Contact us</a>
            </div>
          </div>
        </div>
        <button type="button" onClick={onToggle} aria-label={playing ? "Pause video" : "Play video"} className="band-play">{playing ? "❚❚" : "▶"}</button>
      </div>
    </section>
  );
});

/* ---------- 04 Categories ---------- */
export const Categories = forwardRef<HTMLElement>(function Categories(_, ref) {
  const [hover, setHover] = useState(0);
  return (
    <section ref={ref} id="categories" className="cats" data-screen-label="04 Categories">
      <div className="wrap">
        <div data-m="rv" className="row-end sec-head">
          <div>
            <div className="chip"><span className="chip-icon">▢</span>Categories</div>
            <h2 className="sec-title">Shop leather categories</h2>
          </div>
          <a href={`${SITE}/shop`} className="pill pill-dark">Shop all items</a>
        </div>
        <div className="cat-row" onMouseLeave={() => setHover(0)}>
          {CATEGORIES.map((c, i) => (
            <a
              key={c.name}
              data-m="cat"
              href={c.href}
              data-cursor={c.live ? "Shop" : "Soon"}
              className={`cat${hover === i ? " is-on" : ""}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
            >
              <img data-m="catImg" src={c.img} alt={c.alt} width={800} height={1000} loading="lazy" decoding="async" />
              <div className="cat-shade" />
              <div className="cat-text">
                <div className="cat-copy">
                  <div className="cat-name">{c.name}</div>
                  <div className="cat-sub">{c.sub}</div>
                </div>
                <span className="cat-arrow" aria-hidden="true">→</span>
              </div>
              {c.live ? <span className="cat-badge">Shop now</span> : null}
            </a>
          ))}
        </div>
      </div>
    </section>
  );
});

/* ---------- 05 Reviews ---------- */
type ReviewsProps = {
  onPointerDown?: PointerEventHandler<HTMLElement>;
  onPointerMove?: PointerEventHandler<HTMLElement>;
  onPointerUp?: PointerEventHandler<HTMLElement>;
};

export const Reviews = forwardRef<HTMLElement, ReviewsProps>(function Reviews({ onPointerDown, onPointerMove, onPointerUp }, ref) {
  return (
    <section ref={ref} id="reviews" className="rev" data-screen-label="05 Reviews">
      <div className="rev-sticky">
        <div className="chip"><span className="chip-icon">★</span>Buying guide</div>
        <h2 className="rev-title">Before you order</h2>
        <div className="rev-stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="rev-rail" />
          <div data-m="revDrop" className="rev-drop">
            <div data-m="revTrack" className="rev-track">
              {REVIEWS.map((r, j) => (
                <div key={j} data-m="revTag" className="rev-tag">
                  <div className="rev-ring" />
                  <div className="rev-strap" />
                  <div className="rev-leather">
                    <div className="rev-stitch" />
                    <div className="rev-eyelet" />
                    <div className="rev-quote" aria-hidden="true">“</div>
                    {r.ph ? <div className="rev-ph">Placeholder</div> : null}
                    <div className="rev-stars" aria-hidden="true">
                      {Array.from({ length: 5 }, (_, k) => <span key={k} data-m="star">★</span>)}
                    </div>
                    <p className="rev-text">
                      {r.q.split(" ").map((word, k) => <span key={k} data-m="qw">{word} </span>)}
                    </p>
                    <div className="rev-by">
                      <div className="rev-line" />
                      <div><div className="rev-name">{r.name}</div><div className="rev-city">{r.city}</div></div>
                      <div className="rev-line" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="rev-dots">
          {REVIEWS.map((_, j) => <span key={j} data-m="revDot" className="rev-dot" />)}
        </div>
      </div>
    </section>
  );
});

/* ---------- 06 Journal ---------- */
export function Journal() {
  const f = JOURNAL.feature;
  return (
    <section className="journal" data-screen-label="06 Journal">
      <div className="wrap">
        <div data-m="rv" className="row-end sec-head sec-head-48">
          <div>
            <div className="chip"><span className="chip-icon">◉</span>Our journal</div>
            <h2 className="sec-title sec-title-narrow">Leather care and styling guides</h2>
          </div>
          <a href={`${SITE}/blog`} className="pill pill-dark">Read the journal</a>
        </div>
        <a data-m="rv" data-cursor="Read" href={f.href} className="j-feature">
          <div className="j-feature-img"><img data-m="par" src={f.img} alt={f.alt} width={800} height={800} loading="lazy" decoding="async" /></div>
          <div className="j-feature-body">
            <span className="j-tag">{f.tag}</span>
            <div className="j-feature-title">{f.title}</div>
            <p className="j-excerpt">{f.excerpt}</p>
            <div className="j-meta"><span>◷ {f.read}</span><span className="j-sep">|</span><span>▭ {f.date}</span></div>
          </div>
        </a>
        <div className="j-grid">
          {JOURNAL.cards.map((c) => (
            <a key={c.href} data-m="rv" data-cursor="Read" href={c.href} className="j-card">
              <div className="j-card-img"><img data-m="par" src={c.img} alt={c.alt} width={800} height={800} loading="lazy" decoding="async" style={{ objectFit: c.fit as "cover" | "contain" }} /></div>
              <div className="j-card-body">
                <span className="j-tag j-tag-sm">{c.tag}</span>
                <div className="j-card-title">{c.title}</div>
                <div className="j-card-meta">{c.meta}</div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- 07 Join the culture: round 3D rack ---------- */
export const RING = Array.from({ length: 10 }, (_, i) => (i * 3) % 5);
type RingProps = {
  onOpen: (i: number, from: HTMLElement) => void;
  onPointerDown?: PointerEventHandler<HTMLElement>;
  onPointerMove?: PointerEventHandler<HTMLElement>;
  onPointerUp?: PointerEventHandler<HTMLElement>;
};

export const Ring = forwardRef<HTMLElement, RingProps>(function Ring({ onOpen, onPointerDown, onPointerMove, onPointerUp }, ref) {
  return (
    <section ref={ref} className="ring" data-screen-label="07 Join the culture">
      <div className="ring-sticky">
        <div className="ring-head">
          <div className="chip"><span className="chip-icon">◍</span>Join the culture</div>
          <h2 className="sec-title sec-title-narrow">LeatherCulture worn in real life</h2>
          <p>Follow LeatherCulture on social media for new drops, styling ideas and real looks from customers across Pakistan.</p>
          <div className="ring-ctas">
            <a href={`${SITE}/shop`} className="pill pill-dark">Shop the collection</a>
            <a href={`${SITE}/contact`} className="pill pill-white-on-grey">Contact us</a>
          </div>
        </div>
        <div className="ring-stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="ring-3d">
            <div data-m="ringRail" className="ring-rail" />
            <div data-m="ringPole" className="ring-pole" />
            {RING.map((k, i) => {
              const p = PRODUCTS[k];
              return (
                <div key={i} data-m="ringCard" data-cursor="View" className="ring-card" onClick={(e) => onOpen(k, e.currentTarget)}>
                  <div data-m="ringSwing" className="ring-swing">
                    <HangerHook small />
                    <div className="ring-body">
                      <img data-m="ringF" src={p.cut} alt={p.alt} width={291} height={342} loading="lazy" decoding="async" draggable={false} className="jacket-view ring-front" />
                      <img data-m="ringB" src={p.back} alt="" width={291} height={342} loading="lazy" decoding="async" draggable={false} className="jacket-view ring-back" />
                      <div className="ring-neck" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
});

/* ---------- 08 Short answers ---------- */
export function Answers() {
  const [open, setOpen] = useState(-1);
  return (
    <section className="answers" data-screen-label="08 Short answers">
      <div className="answers-inner">
        <h2 data-m="rv">Buying leather from Pakistan: the short answers</h2>
        <p data-m="rv" className="answers-lead">
          Explore the current <a href={`${SITE}/shop`}>LeatherCulture jacket collection</a> in Pakistan. Check the product page for current pricing and delivery terms. For sizing, materials or order questions, <a href={`${SITE}/contact`}>contact our team</a>.
        </p>
        <div data-m="rv" className="answers-sub">Ordering from LeatherCulture at a glance</div>
        <dl data-m="rv" className="facts">
          {FACTS.map(([k, v]) => <div key={k} className="fact"><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <div className="faq">
          {FAQ.map(([q, a], i) => (
            <div key={q} className={`faq-item${open === i ? " is-open" : ""}`}>
              <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                {q}<span aria-hidden="true">+</span>
              </button>
              <div className="faq-a"><div><p>{a}</p></div></div>
            </div>
          ))}
        </div>
        <p className="answers-updated">
          Last updated 10 October 2026 by the <a href={`${SITE}/about`}>LeatherCulture team</a> in Pakistan. Questions? <a href={`${SITE}/contact`}>Contact us</a>.
        </p>
      </div>
    </section>
  );
}

/* ---------- 09 Footer ---------- */
export const Footer = forwardRef<HTMLElement>(function Footer(_, ref) {
  return (
    <>
      <footer ref={ref} className="foot" data-screen-label="09 Footer">
        <div className="foot-inner">
          <div className="foot-news">
            <div className="foot-news-title">Get new drops and leather care tips</div>
            <div className="foot-form">
              <input name="email" type="email" placeholder="Your email address" aria-label="Your email address" />
              <button type="button">Subscribe</button>
            </div>
          </div>
          <div className="foot-cols">
            <div>
              <img src={LOGO_WHITE} alt="LeatherCulture logo" className="foot-logo" width={169} height={60} loading="lazy" />
              <p className="foot-desc">Modern jackets delivered nationwide.</p>
              <a href={`${SITE}/contact`} className="pill pill-white foot-contact">Contact LeatherCulture</a>
            </div>
            <div className="foot-links">
              <div className="foot-h">Quick Links</div>
              <a href={`${SITE}/`}>Home</a>
              <a href={`${SITE}/about`}>About</a>
              <a href={`${SITE}/blog`}>Blog</a>
              <a href={`${SITE}/shop`}>Shop</a>
              <a href="#reviews">Customer reviews</a>
            </div>
            <div className="foot-links foot-cats">
              <div className="foot-h">Categories</div>
              {CATEGORIES.map((category) => <a key={category.name} href={category.href}>{category.name}</a>)}
            </div>
            <div className="foot-touch">
              <div className="foot-h">Get in touch</div>
              <a href="mailto:contact@leatherculture.shop"><span className="foot-ico">✉</span>contact@leatherculture.shop</a>
              <div><span className="foot-ico">⌖</span>Pakistan</div>
            </div>
          </div>
          <div className="foot-big">
            <img data-m="bigLogo" src={LOGO_WHITE} alt="LeatherCulture — More than leather" width={620} height={220} loading="lazy" />
          </div>
        </div>
      </footer>
      <div className="legal">
        Customer enquiries: <a href="mailto:contact@leatherculture.shop">contact@leatherculture.shop</a> · Orders: <a href="mailto:orders@leatherculture.shop">orders@leatherculture.shop</a> · <a href={`${SITE}/privacy-policy`}>Privacy Policy</a> · <a href={`${SITE}/terms`}>Terms &amp; Conditions</a>
      </div>
    </>
  );
});
