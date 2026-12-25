import { Fragment, forwardRef, type PointerEventHandler } from "react";
import { HERO_INITIAL_FRAME, HERO_SIZES, HERO_THUMBS, HERO_WORDS, SITE } from "@/lib/data";

type HeroProps = {
  onShop: () => void;
  onPointerDown?: PointerEventHandler<HTMLElement>;
  onPointerUp?: PointerEventHandler<HTMLElement>;
  onPointerCancel?: PointerEventHandler<HTMLElement>;
  activeFrame: number;
  onSelectFrame: (index: number) => void;
};

export const Hero = forwardRef<HTMLElement, HeroProps>(function Hero({ onShop, onPointerDown, onPointerUp, onPointerCancel, activeFrame, onSelectFrame }, ref) {
  return (
    <section ref={ref} className="hero" data-screen-label="01 Hero" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
      <div className="hero-sticky">
        <div data-m="bigTxt" className="hero-big" aria-hidden="true">
          More than leather — More than leather — More than leather —
        </div>
        <div data-m="pave" className="hero-pave" aria-hidden="true" />

        <div data-m="frameShadow" className="hero-shadow" aria-hidden="true" />
        <div data-m="frame" className="hero-frame">
          {HERO_THUMBS.map((frame, i) => (
            <img
              key={frame.src}
              data-m="flip"
              src={frame.src}
              srcSet={frame.srcSet}
              sizes={HERO_SIZES}
              alt={frame.label}
              width={1600}
              height={900}
              // Opacity is deliberately left to the stylesheet and then to the motion engine.
              // On its first tick the engine calls sizeToCover() on the frame it shows, which
              // sets inline width/height - a layout change, not a transform. Painting the
              // preloaded frame here made that pre-existing resize happen to an already-painted
              // image and cost 0.5 CLS, so the frame the engine reveals must still start hidden.
              // These frames are a single motion sequence. Keep each one decoded so the
              // crossfade never pauses on one photo while a visitor scrolls.
              fetchPriority={i === HERO_INITIAL_FRAME ? "high" : "low"}
              loading="eager"
              decoding="async"
            />
          ))}
          <div data-m="shade" className="hero-shade" />
        </div>

        <div className="hero-copy">
          <div data-m="hFade" className="hero-pill"><span>New</span>Winter leather layers</div>
          <h1>
            {HERO_WORDS.map((word, i) => (
              <Fragment key={word}>
                <span data-m="hw">{word}</span>
                {i < HERO_WORDS.length - 1 ? " " : ""}
              </Fragment>
            ))}
          </h1>
          <p data-m="hFade" className="hero-sub">
            Modern jackets from LeatherCulture, delivered to your door with cash on delivery.
          </p>
          <div data-m="hFade" className="hero-ctas">
            <button type="button" onClick={onShop}>Shop leather jackets</button>
            <a href={`${SITE}/contact`}>Contact us</a>
          </div>
        </div>

        <div data-m="hThumbs" className="hero-thumbs">
          {HERO_THUMBS.map((thumb, i) => (
            <button type="button" key={thumb.src} className={`hero-thumb${activeFrame === i ? " is-active" : ""}`} onClick={() => onSelectFrame(i)} aria-label={`Show ${thumb.label}`} aria-pressed={activeFrame === i}>
              <img src={thumb.src} srcSet={thumb.srcSet} sizes={HERO_SIZES} alt="" width={140} height={112} loading="lazy" decoding="async" />
              <span>{thumb.label}</span>
            </button>
          ))}
        </div>

        <div data-m="capA" className="hero-cap hero-cap-a">
          <div className="chip"><span className="chip-num">01</span>Off the hanger</div>
          <div className="hero-cap-title">Wear it in.</div>
        </div>
        <div data-m="capB" className="hero-cap hero-cap-b">
          <div className="chip"><span className="chip-num">02</span>Into the street</div>
          <div className="hero-cap-title">Walk it out.</div>
        </div>
        <div data-m="capC" className="hero-cap hero-cap-c">
          <div className="chip"><span className="chip-icon">♛</span>New arrivals</div>
          <h2>New leather arrivals from LeatherCulture</h2>
          <div>Five jackets · Check current prices · Cash on delivery</div>
        </div>
      </div>
    </section>
  );
});
