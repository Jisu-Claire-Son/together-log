const { chromium } = require('playwright');
const OUT = require('os').tmpdir() + '/hk-shots-';
const URL = 'http://localhost:4173/';
const errors = [];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: false, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); globalThis.__ctx = ctx;
  // 낮 화면으로 고정해 시안과 비교(밤 모드 자동 끄기)
  await ctx.addInitScript(() => { if (!localStorage.getItem('hk-night-auto')) localStorage.setItem('hk-night-auto', 'off'); });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = (n) => p.screenshot({ path: OUT + n + '.png' });
  const step = (s) => console.log('✓', s);

  await p.goto(URL);
  await p.getByRole('button', { name: '체험 모드로 시작하기' }).click();
  await p.getByText('이메일 주소를 확인해 주세요').waitFor();
  step('email validation');
  await shot('01-start-error');
  await p.getByLabel('이메일').fill('mom@example.com');
  await p.getByRole('button', { name: '체험 모드로 시작하기' }).click();

  await p.getByText('아기와 나를 알려 주세요').waitFor();
  const create = p.getByRole('button', { name: '가족 만들기' });
  if (!(await create.isDisabled())) throw new Error('create should be disabled when name empty');
  await p.getByLabel('아기 이름').fill('하율');
  await p.getByLabel('태어난 날').fill('2025-12-11');
  await shot('02-setup');
  await create.click();
  await p.getByText('함께 기록할 사람을 초대해요').waitFor();
  await p.getByText(/\?join=/).waitFor();
  const link = await p.getByText(/\?join=/).textContent();
  step('family created, invite ' + link);
  await shot('03-invite');
  await p.getByRole('button', { name: '기록 시작하기' }).click();

  await p.getByRole('heading', { name: '하율' }).waitFor();
  await shot('04-home-empty');
  step('home empty');

  // 원탭 분유 → 되돌리기 알림
  await p.getByRole('button', { name: /^분유/ }).click();
  await p.getByText('분유 160ml 기록했어요').waitFor();
  await shot('05-home-toast');
  step('one-tap feed + toast');
  // 양 바꾸기 → 시트
  await p.getByRole('button', { name: '양 바꾸기' }).click();
  await p.getByRole('dialog').waitFor();
  await p.getByRole('button', { name: '10ml 늘리기' }).click();
  await p.getByRole('button', { name: '20ml' }).click();
  await shot('06-feed-sheet');
  await p.getByRole('button', { name: '170ml로 저장' }).click();
  await p.getByText('분유 170ml', { exact: true }).waitFor();
  step('change amount 170');

  // 기저귀 → 되돌리기
  await p.getByRole('button', { name: /^기저귀/ }).click();
  await p.getByText('기저귀(소변) 기록했어요').waitFor();
  await p.getByRole('button', { name: '되돌리기' }).click();
  await p.waitForTimeout(200);
  if (await p.getByText('기저귀 · 소변').count()) throw new Error('undo failed');
  step('undo diaper');
  await p.getByRole('button', { name: /^기저귀/ }).click();

  // 약: 처음이면 이름 입력 시트
  await p.getByRole('button', { name: /^약/ }).click();
  await p.getByLabel('약 이름과 양').fill('해열제 5ml');
  await p.getByRole('button', { name: '저장' }).click();
  await p.getByText('해열제 5ml · 오늘 1회').waitFor();
  step('med default');

  // 수면 시작 → 배너
  await p.getByRole('button', { name: /^수면/ }).click();
  await p.getByRole('button', { name: '깼어요' }).waitFor();
  await p.waitForTimeout(1200);
  await shot('07-home-sleeping');
  step('sleep started');

  // 체온: 탭 → 시트, 38.5 빨간색, 33 막기
  await p.getByRole('button', { name: /^체온/ }).click();
  for (const k of ['3', '8', '5']) await p.getByRole('button', { name: k, exact: true }).click();
  await p.getByText('38.0℃ 이상이에요').waitFor();
  await shot('08-temp-sheet');
  await p.getByRole('button', { name: '체온 저장' }).click();
  await p.getByText('체온 38.5℃ 기록했어요').waitFor();
  step('temp 38.5');

  // 길게 누르기: 이유식 → 시트(저장 안 됨)
  const food = p.getByRole('button', { name: /^이유식/ });
  const box = await food.boundingBox();
  await p.mouse.move(box.x + 20, box.y + 20); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up();
  await p.getByRole('dialog').waitFor();
  await p.getByLabel(/무엇을 먹었나요/).fill('소고기죽');
  await p.getByRole('button', { name: '저장' }).click();
  await p.getByText('이유식 · 소고기죽').first().waitFor();
  step('long-press food sheet');

  // 두 번째 탭: 다른 가족(아빠)로 초대 수락 → 실시간 반영
  const code = link.split('join=')[1];
  const p2 = await ctx.newPage();
  await p2.goto(URL + '?join=' + code);
  await p2.evaluate(() => localStorage.removeItem('hk-demo-session'));
  await p2.goto(URL);
  await p2.getByText(/님이 하율이네 가족에 초대했어요/).waitFor();
  await p2.getByRole('button', { name: '아빠', exact: true }).click();
  await p2.getByLabel('이메일').fill('dad@example.com');
  await p2.screenshot({ path: OUT + '09-invited-start.png' });
  await p2.getByRole('button', { name: '체험 모드로 시작하기' }).click();
  await p2.getByRole('heading', { name: '하율' }).waitFor();
  await p2.getByText(/엄마가 .*에 시작/).waitFor();
  step('dad joined, sees mom sleep timer');
  await p2.getByRole('button', { name: '깼어요' }).click();
  await p.getByRole('button', { name: '깼어요' }).waitFor({ state: 'detached', timeout: 5000 });
  step('dad ended sleep → mom screen updated in realtime');
  await p2.getByRole('button', { name: /^분유/ }).click();
  await p.getByText('아빠', { exact: false }).first().waitFor();
  await p2.close();

  // 타임라인
  await p.goto(URL + '#/timeline');
  await p.getByRole('heading', { name: /오늘 · / }).waitFor();
  await p.waitForTimeout(300);
  await shot('10-timeline');
  step('timeline');
  // 가볍게 누르면 아무 일 없음
  const row = p.getByRole('button', { name: /분유 170ml/ });
  await row.click();
  await p.waitForTimeout(200);
  if (await p.getByRole('dialog').count()) throw new Error('light tap opened edit');
  // 길게 누르기 → 편집
  const rb = await row.boundingBox();
  await p.mouse.move(rb.x + 30, rb.y + 10); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up();
  await p.getByText('분유 기록 고치기').waitFor();
  await shot('11-edit');
  await p.getByRole('button', { name: '지우기' }).click();
  await p.getByText(/분유 170ml 기록을 지울까요/).waitFor();
  await shot('12-edit-confirm');
  await p.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click();
  await p.getByText(/기록을 지웠어요/).waitFor();
  await p.getByRole('button', { name: '되돌리기' }).click();
  await p.getByRole('button', { name: /분유 170ml/ }).waitFor();
  step('long-press edit, delete, undo');
  // 왼쪽 스와이프 → 수정/삭제
  const sw = p.getByRole('button', { name: /이유식 · 소고기죽/ });
  const sb = await sw.boundingBox();
  await p.mouse.move(sb.x + sb.width - 30, sb.y + sb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(sb.x + sb.width - 30 - i * 20, sb.y + sb.height / 2);
  await p.mouse.up();
  await p.waitForTimeout(300);
  await shot('10b-swipe');
  await p.getByRole('button', { name: '삭제', exact: true }).click();
  await p.getByText(/이유식 · 소고기죽 기록을 지울까요/).waitFor();
  await p.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click();
  await p.getByText(/기록을 지웠어요/).waitFor();
  await p.getByRole('button', { name: '되돌리기' }).click();
  await p.getByRole('button', { name: /이유식 · 소고기죽/ }).waitFor();
  step('swipe delete + undo');
  // 필터
  await p.getByRole('button', { name: '체온', exact: true }).click();
  if (await p.getByRole('button', { name: /분유 170ml/ }).count()) throw new Error('filter');
  await p.getByRole('button', { name: '전체', exact: true }).click();
  // 이전 날 = 빈 상태
  await p.getByRole('button', { name: '이전 날' }).click();
  await p.getByText('이 날은 기록이 없어요').waitFor();
  step('filter + empty day');

  // 가족 설정
  await p.goto(URL + '#/family');
  await p.getByRole('heading', { name: '하율이네 가족' }).waitFor();
  await shot('13-family');
  await p.getByRole('button', { name: /분유 기본량/ }).click();
  await p.getByRole('button', { name: '10ml 늘리기' }).click();
  await p.getByRole('button', { name: '저장' }).click();
  await p.getByText('170ml').waitFor();
  step('family feed default 170');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /CSV로 내보내기/ }).click()]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  console.log('CSV:\n' + csv.split('\r\n').slice(0, 4).join('\n'));
  step('csv ' + dl.suggestedFilename());

  // 밤 모드
  await p.getByRole('switch').click(); // on
  await p.clock?.install?.({ time: new Date('2026-12-16T03:12:00+09:00') }).catch(() => {});
  await p.evaluate(() => localStorage.setItem('hk-night-auto', 'on'));
  await p.goto(URL + '#/');
  await p.waitForTimeout(300);
  await shot('14-home-now');

  // 오프라인
  await ctx.setOffline(true);
  await p.getByRole('button', { name: /^기저귀/ }).click();
  await p.getByText(/보내지 않은 기록 1건/).waitFor();
  await shot('15-offline');
  await ctx.setOffline(false);
  await p.getByText(/보내지 않은 기록/).waitFor({ state: 'detached', timeout: 5000 });
  step('offline queue + flush');

  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
  await browser.close();
})().catch(async (e) => { console.error('FAIL', e.message); try { const pg = (await (globalThis.__ctx).pages())[0]; await pg.screenshot({ path: OUT + 'fail.png' }); } catch (x) { console.log(x.message) } console.log(errors.join('\n')); process.exit(1); });
