import { ANNOUNCEMENT, LOGO_WHITE, NAV, SITE } from "@/lib/data";

export function Cursor() {
  return (
    <div data-m="cursor" className="cursor" aria-hidden="true">
      <div data-m="cursorDot" className="cursor-dot">
        <span data-m="cursorTxt" className="cursor-txt" />
      </div>
    </div>
  );
}

export function Announcement() {
  return (
    <div className="announce">
      <div data-m="marq" className="announce-track">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} aria-hidden={i > 0 ? true : undefined}>{ANNOUNCEMENT}</span>
        ))}
      </div>
    </div>
  );
}

export function Header({ dark, menuOpen, visible, onToggleMenu }: { dark: boolean; menuOpen: boolean; visible: boolean; onToggleMenu: () => void }) {
  return (
    <header className={`hdr${dark ? " is-dark" : ""}${menuOpen ? " menu-open" : ""}${visible ? "" : " is-hidden"}`}>
      <div className="hdr-wrap">
        <div className="hdr-bar">
          <a href={`${SITE}/`} aria-label="LeatherCulture home" className="hdr-logo">
            <img src={LOGO_WHITE} alt="LeatherCulture logo" width={141} height={50} />
          </a>
          <nav className="hdr-nav" aria-label="Main">
            {NAV.map(([label, href]) => <a key={label} href={href}>{label}</a>)}
          </nav>
          <div className="hdr-actions">
            <a href={`${SITE}/account`} rel="nofollow" aria-label="My account" className="hdr-account">Account</a>
            <a href={`${SITE}/shop`} className="hdr-shop">Shop all items</a>
            <button type="button" className="hdr-menu-btn" onClick={onToggleMenu} aria-label="Menu" aria-expanded={menuOpen}>
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>
        <div className="hdr-menu">
          <div>
            <nav aria-label="Mobile">
              {NAV.map(([label, href]) => <a key={label} href={href}>{label}</a>)}
              <a href={`${SITE}/account`} rel="nofollow">My account</a>
              <a href={`${SITE}/shop`} className="hdr-menu-cta">Shop all items</a>
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}

/** Seven black strips: they lift on load and sweep down (with the logo) before leaving the page. */
export function Strips() {
  return (
    <div className="strips" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => <div key={i} data-m="strip" className="strip" />)}
      <img data-m="curLogo" className="strips-logo" src={LOGO_WHITE} alt="" width={169} height={60} />
    </div>
  );
}
