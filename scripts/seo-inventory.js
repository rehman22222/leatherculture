"use strict";
// Generate a factual inventory from the local build. Editorial recommendations remain
// explicitly unreviewed: this is not a substitute for a manual keyword or content audit.
const fs = require("node:fs");
const path = require("node:path");
const cheerio = require("cheerio");
const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const xml = fs.readFileSync(path.join(dist, "sitemap.xml"), "utf8");
const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => new URL(match[1]));
const csv = values => values.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",");
const pageRows = [["URL", "Page type", "Existing title", "Primary keyword", "Secondary keywords", "Search intent", "Recommended title", "Recommended description", "Existing keyword overlap", "Recommended internal links", "Implementation status"]];
const blogRows = [["Article URL", "Current title", "Primary keyword", "Search intent", "Content gaps", "Factual problems", "Outdated information", "Unsupported claims", "Keyword cannibalization risks", "Internal linking opportunities", "Related products", "Recommended improvements", "Implementation status"]];
for (const url of urls) {
  const q = cheerio.load(fs.readFileSync(path.join(dist, url.pathname, "index.html"), "utf8"));
  const title = q("title").first().text().trim();
  const heading = q("h1").first().text().replace(/\s+/g, " ").trim();
  const description = q("meta[name='description']").attr("content") || "";
  const type = url.pathname.startsWith("/blog/") ? "Article" : url.pathname.startsWith("/shop/") ? "Product" : url.pathname.startsWith("/collections/") ? "Collection" : "Page";
  const links = [...new Set(q("main a[href^='/']").map((_, a) => q(a).attr("href")).get())].slice(0, 8).join("; ");
  pageRows.push([url.href, type, title, heading, "", type === "Product" || type === "Collection" ? "Commercial" : type === "Article" ? "Informational" : "Review", title, description, "Manual review needed", links, "Existing metadata inventoried; recommendations not yet reviewed"]);
  if (type === "Article") blogRows.push([url.href, title, heading, "Informational", "Manual review needed", "Not yet independently verified", "Check time-sensitive prices and delivery", "Manual review needed", "Compare related guides", links, "Review product relevance", "Review article and sources individually", "Inventory only; editorial audit outstanding"]);
}
const write = (name, rows) => fs.writeFileSync(path.join(root, "docs", "seo", name), rows.map(csv).join("\n") + "\n");
write("page-keyword-mapping.csv", pageRows);
write("blog-content-audit.csv", blogRows);
console.log(`Inventoried ${pageRows.length - 1} pages and ${blogRows.length - 1} articles; manual review remains.`);
