'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');

async function markStagingNoindex(directory, siteOrigin) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await markStagingNoindex(file, siteOrigin);
    else if (entry.isFile() && entry.name.endsWith('.html')) {
      const html = await fs.readFile(file, 'utf8');
      if (!/<head(?:\s[^>]*)?>/i.test(html)) throw new Error(`Staging HTML has no head: ${file}`);
      const rewritten = html.replace(/<link\b[^>]*>/gi, tag => {
        if (!/\brel\s*=\s*["']canonical["']/i.test(tag)) return tag;
        if (!/\bhref\s*=\s*(["'])[^"']*\1/i.test(tag)) throw new Error(`Staging canonical has no href: ${file}`);
        return tag.replace(/\bhref\s*=\s*(["'])([^"']*)\1/i, (_, quote, href) => {
          const source = new URL(href, siteOrigin);
          const target = new URL(source.pathname + source.search, siteOrigin);
          return `href=${quote}${target.href}${quote}`;
        });
      });
      await fs.writeFile(file, rewritten.replace(/<head(?:\s[^>]*)?>/i, match => `${match}<meta name="robots" content="noindex,nofollow,noarchive">`));
    }
  }
}
module.exports = { markStagingNoindex };
