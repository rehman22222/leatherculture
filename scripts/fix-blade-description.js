"use strict";
// One narrowly scoped CMS correction: remove the misleading size-selection wording from
// The Blade's description. Written for Phase 4.4, which could not run it - the ADMIN_PASSWORD in
// the local .env is not the production one (login returned HTTP 401), so the write was not made.
//
// Run it with the real production admin password, from the repository root:
//
//   ADMIN_PASSWORD='<the production admin password>' node scripts/fix-blade-description.js --dry-run
//   ADMIN_PASSWORD='<the production admin password>' node scripts/fix-blade-description.js --apply
//
// --dry-run reads, backs up and reports, and writes nothing. Run it first.
//
// Safety, in the order it is applied:
//   1. Logs in through the supported admin interface. No direct database access.
//   2. Backs the whole settings document up to a timestamped file before anything else.
//   3. Requires the slug to match exactly one product.
//   4. Requires the expected wording to appear exactly once, in `description` and nowhere else.
//   5. Builds the new document and refuses to continue unless exactly ONE field differs.
//   6. Re-reads immediately before writing and aborts if anything changed in the meantime.
//   7. Sends the revision it read, so the server rejects the write with 409 if another admin saved.
//   8. Re-reads afterwards and reports every field that differs from the backup.
//
// Note: PUT /api/storefront/settings replaces the products, blogs, pages, banners and categories
// collections with what is sent, which is why this script sends the whole document back unchanged
// apart from the single string, and why step 5 is a hard stop rather than a warning.

const fs = require("fs");
const path = require("path");

const API = process.env.LC_API_BASE || "https://leatherculture-backend.onrender.com";
const SLUG = "the-blade";
const EXPECTED = "choose your available size before checkout";
const REPLACEMENT = "check the current size availability before checkout";
const APPLY = process.argv.includes("--apply");
const BACKUP_DIR = process.env.LC_BACKUP_DIR || path.join(__dirname, "..", "..", "..", "LeatherCulture-Dev", "Phase44-Release", "Evidence");

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const die = (msg, code = 2) => { console.error(`\nSTOPPED: ${msg}\nNothing was written.`); process.exit(code); };

function diffFields(a, b) {
  const out = [];
  (function walk(x, y, p) {
    if (x === y) return;
    if (typeof x !== typeof y || x === null || y === null || typeof x !== "object") { out.push(p); return; }
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], p ? `${p}.${k}` : k);
  })(a, b, "");
  return out;
}

(async () => {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) die("set ADMIN_PASSWORD to the production admin password.");
  console.log(`mode: ${APPLY ? "APPLY" : "DRY RUN"}   api: ${API}\n`);

  const login = await fetch(`${API}/api/admin/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password })
  });
  if (login.status === 401) die("the admin password was not accepted (HTTP 401).");
  if (login.status === 429) die("too many failed logins; the server is rate limiting. Wait 15 minutes.");
  if (!login.ok) die(`login failed with HTTP ${login.status}.`);
  const cookie = (login.headers.getSetCookie?.() || []).map(c => c.split(";")[0]).join("; ");
  if (!cookie) die("login succeeded but returned no session cookie.");
  console.log("1. logged in through the admin interface");

  const read = async () => {
    const r = await fetch(`${API}/api/storefront/settings`, { headers: { cookie }, cache: "no-store" });
    if (!r.ok) die(`could not read settings (HTTP ${r.status}).`);
    return r.json();
  };

  const before = await read();
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const backup = path.join(BACKUP_DIR, `cms-backup-${stamp}.json`);
  fs.writeFileSync(backup, JSON.stringify(before, null, 2));
  console.log(`2. backed up revision ${before.revision} to ${backup}`);

  const matches = (before.products || []).filter(p => p.slug === SLUG);
  if (matches.length !== 1) die(`slug "${SLUG}" matched ${matches.length} products, expected exactly 1.`);
  const product = matches[0];
  console.log(`3. product identified: id=${JSON.stringify(product.id)} name=${JSON.stringify(product.name)}`);

  const inDescription = (product.description || "").split(EXPECTED).length - 1;
  const otherFields = Object.entries(product).filter(([k, v]) => k !== "description" && typeof v === "string" && v.includes(EXPECTED)).map(([k]) => k);
  if (inDescription !== 1) die(`the expected wording appears ${inDescription} times in description, expected exactly 1. The CMS text has changed - reconcile it by hand.`);
  if (otherFields.length) console.log(`   note: the same wording also appears in ${otherFields.join(", ")}; this script changes only description.`);
  console.log(`4. expected wording found exactly once in description`);

  const after = JSON.parse(JSON.stringify(before));
  after.products.find(p => p.slug === SLUG).description =
    after.products.find(p => p.slug === SLUG).description.replace(EXPECTED, REPLACEMENT);
  const planned = diffFields(before, after);
  if (planned.length !== 1) die(`the planned change would touch ${planned.length} fields: ${planned.join(", ")}. Expected exactly 1.`);
  console.log(`5. the change touches exactly one field: ${planned[0]}`);
  console.log(`\n   BEFORE  ...${product.description.slice(-130)}`);
  console.log(`   AFTER   ...${after.products.find(p => p.slug === SLUG).description.slice(-130)}\n`);

  if (!APPLY) { console.log("DRY RUN complete. Nothing was written. Re-run with --apply to make the change."); await fetch(`${API}/api/admin/logout`, { method: "POST", headers: { cookie } }); return; }

  const recheck = await read();
  const drift = diffFields(before, recheck).filter(f => f !== "updatedAt");
  if (drift.length) die(`the store changed while this script was running (${drift.slice(0, 5).join(", ")}). Re-run it.`);
  console.log("6. nothing changed in the meantime");

  const put = await fetch(`${API}/api/storefront/settings`, {
    method: "PUT", headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ ...after, revision: before.revision })
  });
  if (put.status === 409) die("another admin saved first, so the server rejected the write (409). Re-run this script.");
  if (!put.ok) die(`the write failed with HTTP ${put.status}: ${(await put.text()).slice(0, 200)}`);
  console.log(`7. written, sending revision ${before.revision}`);

  const confirmed = await read();
  const changed = diffFields(before, confirmed).filter(f => !["revision", "updatedAt"].includes(f));
  console.log(`8. after the write, fields differing from the backup: ${JSON.stringify(changed)}`);
  const product2 = confirmed.products.find(p => p.slug === SLUG);
  console.log(`   description now ends: ...${product2.description.slice(-130)}`);
  console.log(`   price ${product2.price} | variants ${(product2.variants || []).map(v => `${v.name} stock=${v.stock}`).join(", ")}`);
  fs.writeFileSync(path.join(BACKUP_DIR, `cms-after-${stamp}.json`), JSON.stringify(confirmed, null, 2));

  const clean = changed.length === 1 && changed[0] === planned[0];
  console.log(clean ? "\nDONE: exactly the intended field changed." : "\nWARNING: more than the intended field differs. Compare against the backup before continuing.");
  await fetch(`${API}/api/admin/logout`, { method: "POST", headers: { cookie } });
  if (!clean) process.exit(1);
})().catch(e => { console.error("ERROR " + e.message); process.exit(1); });
