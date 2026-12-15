// public/icon.svg로 PWA·iOS 아이콘 PNG를 만든다 (Playwright Chromium 사용)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
// 마스커블·iOS 아이콘은 모서리를 채우고(둥근 모서리는 OS가 깎는다) 그림을 안쪽으로
const full = svg.replace('rx="112"', 'rx="0"');
const maskable = full.replace('translate(64 64) scale(16)', 'translate(115 115) scale(11.75)');
const out = [
  ['icon-192.png', 192, svg],
  ['icon-512.png', 512, svg],
  ['icon-maskable-512.png', 512, maskable],
  ['apple-touch-icon.png', 180, full]
];
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, src] of out) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
  await page.screenshot({ path: new URL('../public/' + name, import.meta.url).pathname, omitBackground: true });
}
await browser.close();
console.log('icons ok');
