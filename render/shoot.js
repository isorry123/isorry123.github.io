// Renders the pub pictures into ../images. Usage: node shoot.js [name ...], or --draft for quick small ones in ./draft.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const root = path.join(__dirname, '..');
const fire = rect => ({ n: 28, T: 2.4, t0: 3.1, aa: 2, rect });
// p: camera position, t: what it looks at, e: exposure, dq and vpl: light quality, focus and ap: lens blur.
// The stage pictures leave the curtain above the accordion clear for the video (.screen in pub.css).
// loop.rect is where the fire sits in the picture; .fire in pub.css lays the sheet over the same spot.
const views = {
  'pub': { w: 2160, h: 1350, p: [-0.45, 1.55, 6.5], t: [0.25, 1.3, 0], fov: 55, dq: 1.2, vpl: 72, e: 1.6, loop: fire([870, 750, 270, 225]), sheet: 'fire' },
  'pub-phone': { w: 1170, h: 1230, p: [-0.3, 1.5, 6.4], t: [0.72, 1.3, 0], fov: 52, dq: 1, vpl: 56, e: 1.6, loop: fire([283, 690, 270, 225]), sheet: 'fire-phone' },
  'shelf': { w: 1800, h: 1125, p: [-2.45, 1.6, 2.45], t: [-2.66, 1.5, 0.3], fov: 50, dq: 1, vpl: 48, e: 1.5, focus: 2, ap: 0.003 },
  'shelf-tall': { w: 1080, h: 1920, p: [-2.6, 1.55, 2.75], t: [-2.72, 1.3, 0.3], fov: 75, dq: 1, vpl: 48, e: 1.5, focus: 2, ap: 0.003 },
  'photos': { w: 1800, h: 1125, p: [-0.05, 1.95, 2.6], t: [-0.05, 1.93, 0], fov: 38, dq: 1, vpl: 56, e: 1.4, focus: 2.2, ap: 0.003 },
  'photos-tall': { w: 1080, h: 1920, p: [-0.05, 1.8, 3.3], t: [-0.05, 1.62, 0], fov: 70, dq: 1, vpl: 56, e: 1.4, focus: 2.9, ap: 0.003 },
  'stage': { w: 1800, h: 1125, p: [1.62, 1.5, 2.6], t: [2.1, 1.485, 0.8], fov: 52, dq: 1, vpl: 56, e: 1.45, focus: 1.8, ap: 0.003 },
  'stage-tall': { w: 1080, h: 1920, p: [1.7, 1.5, 2.7], t: [2.1, 1.38, 0.8], fov: 58, dq: 1, vpl: 56, e: 1.45, focus: 1.9, ap: 0.003 },
  'table': { w: 1800, h: 1125, p: [-1.68, 1.75, 4.35], t: [-1.74, 0.82, 2.95], fov: 40, dq: 1, vpl: 56, e: 1.4, focus: 1.6, ap: 0.004 },
};
const types = { '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const page0 = `<style>@font-face{font-family:Goudy;src:url(/fonts/goudy-bookletter-1911.woff2)}@font-face{font-family:AlegB;src:url(/fonts/alegreya-sans-700.woff2)}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>`;

(async () => {
  const args = process.argv.slice(2), draft = args.includes('--draft');
  const names = args.filter(a => a !== '--draft');
  const out = path.join(draft ? __dirname : root, draft ? 'draft' : 'images');
  fs.mkdirSync(out, { recursive: true });
  const three = path.dirname(path.dirname(require.resolve('three')));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(0);
  page.on('pageerror', e => console.error(e));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()).pathname;
    if (url === '/') return route.fulfill({ contentType: 'text/html', body: page0 });
    const file = url.startsWith('/three/') ? path.join(three, url.slice(7)) : path.join(root, url);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ body: fs.readFileSync(file), contentType: types[path.extname(file)] });
  });
  await page.goto('http://pub.test/');
  await page.evaluate(async () => { window.R = await import('/render/render.js'); await R.init(); });
  const save = (name, data) => fs.writeFileSync(path.join(out, name + '.webp'), Buffer.from(data.split(',')[1], 'base64'));
  for (const name of names.length ? names : Object.keys(views)) {
    const v = { ...views[name] };
    if (draft) Object.assign(v, { w: v.w / 3, h: v.h / 3, dq: 0.5, vpl: 24, loop: null });
    v.noflame = !!v.loop;
    await page.evaluate(v => R.start(v), v);
    let s;
    do s = await page.evaluate(() => R.step(4)); while (s.i < s.N);
    if (v.loop) {
      const o = await page.evaluate(l => R.flameLoop(l), v.loop);
      save(name, o.full);
      save(v.sheet, o.sheet);
    } else save(name, await page.evaluate(() => R.finish()));
    console.log('rendered', name);
  }
  await browser.close();
})();
