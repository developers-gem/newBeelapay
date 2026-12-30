/**
 * Writes one static HTML file per page, so search engines, link previews and
 * slow connections get the full text without running JavaScript.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');
const { render, pages, NOT_FOUND, site } = await import(pathToFileURL(join(root, 'dist-ssr/entry-server.js')));
const template = await readFile(join(dist, 'index.html'), 'utf8');

const escape = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function html({ path, title, description, noindex }) {
  const url = `${site.url}${path}`;
  const head = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}" />`,
    noindex ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="BeelaPay" />',
    `<meta property="og:title" content="${escape(title)}" />`,
    `<meta property="og:description" content="${escape(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${site.url}/share.png" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ');
  // Function replacements: page text may contain "$", which a string replacement would interpret.
  return template
    .replace(/<!--head-->[\s\S]*<!--\/head-->/, () => head)
    .replace('<!--app-->', () => render(path));
}

for (const page of pages) {
  const file = join(dist, page.path, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html(page));
}
await writeFile(join(dist, '404.html'), html(NOT_FOUND));

const listed = pages.filter((p) => !p.noindex).map((p) => `  <url><loc>${site.url}${p.path}</loc></url>`);
await writeFile(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.join('\n')}\n</urlset>\n`,
);
await writeFile(join(dist, 'robots.txt'), `User-agent: *\nDisallow: /app/\nDisallow: /admin\nDisallow: /api/\nSitemap: ${site.url}/sitemap.xml\n`);
await rm(join(root, 'dist-ssr'), { recursive: true });
console.log(`Prerendered ${pages.length} pages and 404.html`);
