// Offline dry-run planner only. It never connects to a database or writes a CMS.
// Input must be an approved JSON export: an array of blog records, or {blogPosts: [...]}.
// Redirect output to a secure location on D:; it contains a restorable copy of each body.
'use strict';
const fs = require('fs');
const path = require('path');
const { applyReviewedCorrection } = require('../lib/published-blog-content');

if (process.argv.length !== 4 || process.argv[2] !== '--dry-run') {
  console.error('Usage: node scripts/plan-blog-cms-sync.js --dry-run <approved-json-export>');
  process.exit(2);
}
try {
  const snapshot = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
  const posts = Array.isArray(snapshot) ? snapshot : snapshot.blogPosts;
  if (!Array.isArray(posts)) throw new Error('Export must contain an array of blog records');
  const text = fs.readFileSync(path.join(__dirname, '..', 'docs/seo/blog-cms-change-manifest.md'), 'utf8');
  const grouped = new Map();
  for (const section of text.split(/(?=^#{2,3} [^\n]+$)/m)) {
    const id = section.match(/CMS ID: ([^.\s]+)/)?.[1];
    if (!id) continue;
    for (const m of section.matchAll(/Original:\s*```html\s*([\s\S]*?)\s*```\s*Replacement:\s*```html\s*([\s\S]*?)\s*```/g)) {
      const entries = grouped.get(id) || [];
      if (entries.some(([old]) => old.includes(m[1]) || m[1].includes(old))) throw new Error(`Overlapping or duplicate changes: ${id}`);
      entries.push([m[1], m[2]]); grouped.set(id, entries);
    }
  }
  if (!grouped.size) throw new Error('No exact changes in manifest');
  const changes = [];
  for (const [id, pairs] of grouped) {
    const matches = posts.filter(p => p.id === id || p.slug === id);
    if (matches.length !== 1 || typeof matches[0].body !== 'string') throw new Error(`Missing or ambiguous record: ${id}`);
    const record = matches[0], planned = { ...record };
    for (const pair of pairs) applyReviewedCorrection(planned, ...pair);
    const once = planned.body;
    for (const pair of pairs) applyReviewedCorrection(planned, ...pair);
    if (planned.body !== once) throw new Error(`Non-idempotent plan: ${id}`);
    changes.push({ id: record.id, slug: record.slug, field: 'body', originalBody: record.body, proposedBody: planned.body, pairCount: pairs.length });
  }
  console.log(JSON.stringify({ mode: 'offline-dry-run', writePerformed: false, snapshotRevision: snapshot.revision ?? null, changes }, null, 2));
} catch (error) {
  console.error('CMS plan rejected:', error.message);
  process.exitCode = 1;
}
