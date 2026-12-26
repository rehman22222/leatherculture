// Read-only CMS preflight. This deliberately has no write or authentication mode.
const fs = require('fs');
const path = require('path');

const manifest = fs.readFileSync(path.join(__dirname, '..', 'docs/seo/blog-cms-change-manifest.md'), 'utf8');
const sections = manifest.split(/(?=^#{2,3} [^\n]+$)/m);
const changes = [];
for (const section of sections) {
  const id = section.match(/CMS ID: ([^.\s]+)/)?.[1];
  if (!id) continue;
  for (const match of section.matchAll(/Original:\s*```html\s*([\s\S]*?)\s*```\s*Replacement:\s*```html\s*([\s\S]*?)\s*```/g)) {
    changes.push({ id, original: match[1], replacement: match[2] });
  }
}
if (!changes.length) throw new Error('No exact replacements found in manifest');
const occurrences = (haystack, needle) => haystack.split(needle).length - 1;

async function main() {
  const endpoint = 'https://leatherculture-backend.onrender.com/api/storefront/blogs';
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Public CMS returned HTTP ${response.status}`);
  const posts = await response.json();
  const counts = { ready: 0, alreadyApplied: 0, conflict: 0 };
  const conflicts = [];
  for (const [index, change] of changes.entries()) {
    const post = posts.find(item => item.id === change.id || item.slug === change.id);
    if (!post || typeof post.body !== 'string') {
      counts.conflict++; conflicts.push({ id: change.id, reason: 'Published body unavailable' }); continue;
    }
    const oldCount = occurrences(post.body, change.original);
    const newCount = occurrences(post.body, change.replacement);
    const embedded = change.replacement.includes(change.original) ? 1 : 0;
    if (oldCount === 1 && newCount === 0) counts.ready++;
    else if (newCount === 1 && oldCount === embedded) counts.alreadyApplied++;
    else { counts.conflict++; conflicts.push({ id: change.id, reason: `original=${oldCount}, replacement=${newCount}` }); }
    for (let j = 0; j < index; j++) {
      const prior = changes[j];
      if (prior.id === change.id && (prior.original.includes(change.original) || change.original.includes(prior.original))) {
        counts.conflict++; conflicts.push({ id: change.id, reason: 'Duplicate or overlapping original phrases' });
      }
    }
  }
  console.log(JSON.stringify({ endpoint, scope: 'Public API response only; it may be corrected at read time and does not prove database synchronization.', pairs: changes.length, counts, conflicts }, null, 2));
  if (counts.conflict) process.exitCode = 1;
}
main().catch(error => { console.error('CMS preflight failed:', error.message); process.exitCode = 1; });
