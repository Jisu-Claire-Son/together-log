// 디자인 토큰의 명도 대비를 WCAG 2.2 AA 기준으로 검사한다: node scripts/check-contrast.mjs
// 글자 4.5:1, 입력칸 테두리·초점 표시·뜻이 있는 아이콘 3:1
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const block = (sel) => {
  const i = css.indexOf(sel + ' {');
  const body = css.slice(i, css.indexOf('\n}', i));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
};
const day = block(':root');
const night = { ...day, ...block('[data-theme="night"]') };

const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const KINDS = ['feed', 'food', 'meal', 'sleep', 'diaper', 'med', 'temp'];
const pairs = [];
const T = (fg, bg, min, what) => pairs.push({ fg, bg, min, what });
// 글자
for (const bg of ['bg', 'surface', 'key']) for (const fg of ['ink', 'sub']) T(fg, bg, 4.5, '본문 글자');
for (const bg of ['bg', 'surface']) { T('accent-text', bg, 4.5, '링크·강조 글자'); T('danger', bg, 4.5, '오류 글자'); }
T('accent-soft-ink', 'accent-soft', 4.5, '고른 칩·안내 카드');
T('on-primary', 'primary', 4.5, '주 버튼');
T('on-dark', 'dark-btn', 4.5, '진한 버튼');
T('on-danger', 'danger-bg', 4.5, '지우기 버튼');
T('banner-ink', 'banner', 4.5, '수면 배너');
T('banner-btn-ink', 'banner-btn', 4.5, '깼어요 버튼');
T('toast-fg', 'toast-bg', 4.5, '알림');
T('toast-action', 'toast-bg', 4.5, '알림 버튼');
T('warn-fg', 'warn-bg', 4.5, '경고');
T('bg', 'ink', 4.5, '고른 필터');
for (const k of KINDS) {
  T(`k-${k}-i`, `k-${k}`, 4.5, `${k} 스티커 글자`);
  T('ink', `k-${k}`, 4.5, `${k} 스티커 위 본문`);
  T('sub', `k-${k}`, 4.5, `${k} 스티커 위 흐린 글자`);
  T(`k-${k}-i`, 'surface', 4.5, `${k} 아이콘(흰 원)·태그`);
  T(`k-${k}-l`, 'bg', 3, `${k} 스티커 테두리`);
  T('accent', `k-${k}`, 3, `${k} 위 초점 표시`);
}
// 테두리·초점·상태 표시
for (const bg of ['bg', 'surface']) { T('ctl', bg, 3, '입력칸·칩 테두리'); T('accent', bg, 3, '초점 표시·고른 칩 테두리'); }
T('accent', 'accent-soft', 3, '고른 칩 테두리');
T('ok', 'surface', 3, '접속 표시 점');
T('offline', 'surface', 3, '오프라인 점');
T('knob', 'accent', 3, '스위치 켜짐');

let bad = 0;
for (const [name, t] of [['낮', day], ['밤', night]]) {
  for (const p of pairs) {
    const a = t[p.fg], b = t[p.bg];
    if (!a || !b) { console.log(`${name} ? ${p.fg}/${p.bg} 토큰 없음`); bad++; continue; }
    const r = ratio(a, b);
    if (r < p.min) { bad++; console.log(`${name} ✗ ${p.what}: ${p.fg} ${a} / ${p.bg} ${b} = ${r.toFixed(2)} (최소 ${p.min})`); }
  }
}
// 밤에는 순수 흰색과 파란색을 쓰지 않는다
for (const [k, v] of Object.entries(block('[data-theme="night"]'))) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  if (v.toUpperCase() === '#FFFFFF') { bad++; console.log(`밤 ✗ 순수 흰색: --${k}`); }
  if (b > r + 16 && b > g + 8) { bad++; console.log(`밤 ✗ 파란 계열: --${k} ${v}`); }
}
console.log(bad ? `\n${bad}개 기준 미달` : `모든 조합 통과 (${pairs.length * 2}개)`);
process.exit(bad ? 1 : 0);
