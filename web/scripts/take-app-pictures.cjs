// Takes the website's pictures of the phone app from the built preview (scripts/build-app-preview.sh).
// Needs Playwright and sharp: npm install --no-save playwright sharp && npx playwright install chromium
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs');
const http = require('http');
const path = require('path');

const client = path.join(__dirname, '../client');
const preview = path.join(client, 'public/app-preview');
const out = path.join(client, 'src/website/screens');
const TYPES = { js: 'text/javascript', html: 'text/html', wasm: 'application/wasm', json: 'application/json' };
// home.webp is "/", do-school.webp is "/do/school", more-farm.webp is "/more/farm" and so on.
const PAIRS = ['do', 'more', 'business', 'agent'];
const addressOf = (name) => {
  const [first, ...rest] = name.split('-');
  if (name === 'home') return '/';
  return PAIRS.includes(first) && rest.length ? `/${first}/${rest.join('-')}` : `/${name}`;
};

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.join(preview, decodeURIComponent(req.url.split('?')[0]));
    fs.readFile(file, (error, data) => {
      res.writeHead(error ? 404 : 200, { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream' });
      res.end(data);
    });
  }).listen(0);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
  const names = fs.readdirSync(out).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5));
  await Promise.all([1, 2, 3, 4].map(async () => {
    while (names.length) {
      const name = names.shift();
      const page = await context.newPage();
      await page.goto(`http://localhost:${server.address().port}/index.html?picture&go=${encodeURIComponent(addressOf(name))}`);
      await page.waitForSelector('flutter-view');
      await page.waitForTimeout(2600); // the first screen settles
      await sharp(await page.screenshot()).resize(585, 1200).webp({ quality: 82 }).toFile(path.join(out, `${name}.webp`));
      await page.close();
    }
  }));
  await browser.close();
  server.close();
})();
