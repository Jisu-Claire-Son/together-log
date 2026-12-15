const { chromium } = require('playwright');
const OUT = (process.env.SHOTS || require('os').tmpdir() + '/hk-shots-');
const URL = 'http://localhost:4173/';
const errors = [];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: false, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); globalThis.__ctx = ctx;
  // 낮 화면으로 고정해 시안과 비교(밤 모드 자동 끄기)
  await ctx.addInitScript(() => { if (!localStorage.getItem('hk-night-auto')) localStorage.setItem('hk-night-auto', 'off'); });
  // 아티팩트의 "Claude에게 묻기"(sample)를 흉내: 웹 레시피 검색 시험용
  await ctx.addInitScript(() => {
    window.__sampleCalls = 0;
    const answer = {
      recipes: [
        { name: '토마토소고기죽', type: 'food', stage: '중기', minMonth: 7, ingredients: ['쌀', '소고기', '토마토'], extra: '육수 7배', serving: '70–100g', minutes: 30,
          steps: ['토마토 껍질에 칼집을 내 데친 뒤 껍질과 씨를 빼요.', '소고기를 삶아 다져요.', '불린 쌀에 육수를 붓고 모두 넣어 끓여요.'], tip: '토마토는 익혀서 줘요.',
          sources: [{ title: '토마토 이유식 만들기', url: 'https://example.org/tomato-porridge' }, { title: '나쁜 주소', url: 'javascript:alert(1)' }] },
        { name: '토마토달걀볶음', type: 'meal', stage: '유아식', minMonth: 12, ingredients: ['토마토', '달걀'], serving: '80g', minutes: 10,
          steps: ['토마토를 작게 썰어요.', '달걀을 스크램블해요.', '토마토를 넣고 살짝 볶아요.'], sources: [{ title: '유아식 반찬', url: 'https://example.com/tomato-egg' }] },
        { name: '꿀토마토주스', type: 'food', stage: '중기', minMonth: 7, ingredients: ['토마토', '꿀'], steps: ['갈아요.'] },
        { name: '<img src=x onerror=alert(1)>', type: 'food', stage: '후기', minMonth: 9, ingredients: ['토마토'], steps: ['이름이 글자로만 보여야 해요.'] }
      ]
    };
    const sample = async (input, opts) => {
      window.__sampleCalls++;
      await new Promise((r) => setTimeout(r, 400));
      if (opts && opts.signal && opts.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      return { text: '찾은 레시피예요.\n```json\n' + JSON.stringify(answer) + '\n```', sources: [{ title: '전체 출처', url: 'https://example.net/' }] };
    };
    sample.limits = async () => ({ webSearch: true });
    window.claude = { use: async (n) => (n === 'sample' ? sample : null) };
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = (n) => p.screenshot({ path: OUT + n + '.png' });
  const step = (s) => console.log('✓', s);
  const AXE = require.resolve('axe-core/axe.min.js');
  const axeFails = [];
  globalThis.axe = async (pg, name) => {
    await pg.addScriptTag({ path: AXE });
    const r = await pg.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
    for (const v of r.violations) axeFails.push(`[${name}] ${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    console.log(`  axe ${name}: 위반 ${r.violations.length}, 확인 필요 ${r.incomplete.length} ${r.incomplete.map((v) => v.id + ":" + v.nodes.map((n) => n.target.join(" ")).slice(0, 2).join(",")).join(" ; ")}`);
  };

  await p.goto(URL);
  await p.getByRole('button', { name: '체험 모드로 시작하기' }).click();
  await p.getByText('이메일 주소를 확인해 주세요').waitFor();
  step('email validation');
  await shot('01-start-error');
  await axe(p, '시작');
  await p.getByLabel('이메일').fill('mom@example.com');
  await p.getByRole('button', { name: '체험 모드로 시작하기' }).click();

  await p.getByText('아기와 나를 알려 주세요').waitFor();
  const create = p.getByRole('button', { name: '가족 만들기' });
  if (!(await create.isDisabled())) throw new Error('create should be disabled when name empty');
  await p.getByLabel('아기 이름').fill('하율');
  // 생년월일: 년 → 월 → 일. 2월을 고르면 28일까지만
  if (!(await p.getByLabel('일', { exact: true }).isDisabled())) throw new Error('day should wait for year/month');
  await p.getByLabel('년', { exact: true }).selectOption('2025');
  await p.getByLabel('월', { exact: true }).selectOption('2');
  const febDays = await p.getByLabel('일', { exact: true }).locator('option').count();
  if (febDays !== 29) throw new Error('feb 2025 should have 28 days, got ' + (febDays - 1));
  await p.getByLabel('월', { exact: true }).selectOption('12');
  await p.getByLabel('일', { exact: true }).selectOption('11');
  await p.getByText(/생후 12개월/).waitFor();
  step('birth picker y/m/d');
  await shot('02-setup');
  await axe(p, '가족 만들기');
  await create.click();
  await p.getByText('함께 기록할 사람을 초대해요').waitFor();
  await p.getByText(/\?join=/).waitFor();
  const link = await p.getByText(/\?join=/).textContent();
  step('family created, invite ' + link);
  await shot('03-invite');
  await p.getByRole('button', { name: '기록 시작하기' }).click();

  await p.getByRole('heading', { name: '하율' }).waitFor();
  await shot('04-home-empty');
  await axe(p, '홈(빈)');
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
  await axe(p, '분유 시트');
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
  await axe(p, '체온 시트');
  await p.getByRole('button', { name: '체온 저장' }).click();
  await p.getByText('체온 38.5℃ 기록했어요').waitFor();
  step('temp 38.5');

  // 이유식: 탭 → 양·재료 시트, 재료 직접 추가
  await p.getByRole('button', { name: /^이유식/ }).click();
  await p.getByRole('dialog').waitFor();
  await p.getByRole('button', { name: '80g', exact: true }).click();
  await p.getByRole('button', { name: '소고기', exact: true }).click();
  await p.getByRole('button', { name: '당근', exact: true }).click();
  await p.getByLabel('재료 직접 추가').fill('연근');
  await p.getByRole('button', { name: '추가', exact: true }).click();
  await p.getByRole('button', { name: '연근', exact: true, pressed: true }).waitFor();
  await p.getByLabel(/메뉴·메모/).fill('소고기죽');
  await shot('08b-food-sheet');
  await axe(p, '이유식 시트');
  await p.getByRole('button', { name: '80g 저장' }).click();
  await p.getByText('이유식 80g · 소고기, 당근, 연근 기록했어요').waitFor();
  step('food 80g + ingredients + custom');
  // 다시 열면 지난번 양·재료가 골라져 있다
  await p.getByRole('button', { name: /^이유식/ }).click();
  await p.getByRole('button', { name: '소고기', exact: true, pressed: true }).waitFor();
  await p.getByRole('button', { name: '닫기' }).click();
  // 유아식(길게 누르기)
  const meal = p.getByRole('button', { name: /^유아식/ });
  const box = await meal.boundingBox();
  await p.mouse.move(box.x + 20, box.y + 20); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up();
  await p.getByRole('dialog').waitFor();
  await p.getByRole('button', { name: '달걀', exact: true }).click();
  await p.getByRole('button', { name: '120g 저장' }).click();
  await p.getByText('유아식 120g · 달걀 기록했어요').waitFor();
  step('meal 120g');
  await shot('08c-home-tiles');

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
  await axe(p, '타임라인');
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
  await axe(p, '편집 시트');
  await p.getByRole('button', { name: '지우기' }).click();
  await p.getByText(/분유 170ml 기록을 지울까요/).waitFor();
  await shot('12-edit-confirm');
  await p.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click();
  await p.getByText(/기록을 지웠어요/).waitFor();
  await p.getByRole('button', { name: '되돌리기' }).click();
  await p.getByRole('button', { name: /분유 170ml/ }).waitFor();
  step('long-press edit, delete, undo');
  // 왼쪽 스와이프 → 수정/삭제
  const sw = p.getByRole('button', { name: /이유식 80g/ });
  const sb = await sw.boundingBox();
  await p.mouse.move(sb.x + sb.width - 30, sb.y + sb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(sb.x + sb.width - 30 - i * 20, sb.y + sb.height / 2);
  await p.mouse.up();
  await p.waitForTimeout(300);
  await shot('10b-swipe');
  await p.getByRole('button', { name: '삭제', exact: true }).click();
  await p.getByText(/이유식 80g · 소고기, 당근, 연근 기록을 지울까요/).waitFor();
  await p.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click();
  await p.getByText(/기록을 지웠어요/).waitFor();
  await p.getByRole('button', { name: '되돌리기' }).click();
  await p.getByRole('button', { name: /이유식 80g/ }).waitFor();
  step('swipe delete + undo');
  // 필터
  await p.getByRole('button', { name: '체온', exact: true }).click();
  if (await p.getByRole('button', { name: /분유 170ml/ }).count()) throw new Error('filter');
  await p.getByRole('button', { name: '전체', exact: true }).click();
  // 이전 날 = 빈 상태
  await p.getByRole('button', { name: '이전 날' }).click();
  await p.getByText('이 날은 기록이 없어요').waitFor();
  step('filter + empty day');

  // 홈 최근 기록도 왼쪽 밀기로 수정·삭제
  await p.goto(URL + '#/');
  await p.getByRole('heading', { name: '최근 기록' }).waitFor();
  const hr = p.locator('.swipe .rec').first();
  const hrLabel = (await hr.textContent()) || '';
  const hb = await hr.boundingBox();
  await p.mouse.move(hb.x + hb.width - 30, hb.y + hb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(hb.x + hb.width - 30 - i * 20, hb.y + hb.height / 2);
  await p.mouse.up();
  await p.waitForTimeout(300);
  await shot('09b-home-swipe');
  await axe(p, '홈 최근 기록 밀기');
  await p.getByRole('button', { name: '수정', exact: true }).click();
  await p.getByText(/기록 고치기/).waitFor();
  await p.keyboard.press('Escape');
  await p.getByRole('dialog').waitFor({ state: 'detached' });
  await hr.boundingBox().then(async (b) => {
    await p.mouse.move(b.x + b.width - 30, b.y + b.height / 2); await p.mouse.down();
    for (let i = 1; i <= 8; i++) await p.mouse.move(b.x + b.width - 30 - i * 20, b.y + b.height / 2);
    await p.mouse.up();
  });
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: '삭제', exact: true }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click();
  await p.getByText(/기록을 지웠어요/).waitFor();
  await p.getByRole('button', { name: '되돌리기' }).click();
  await p.waitForTimeout(300);
  { const after = (await p.locator('.swipe .rec').first().textContent()) || ''; if (!after.startsWith(hrLabel.split(',')[0])) { await shot('dbg-home'); throw new Error('home undo did not restore: ' + hrLabel + ' → ' + after); } }
  // 키보드: Enter로 편집
  await p.locator('.swipe .rec').first().focus();
  await p.keyboard.press('Enter');
  await p.getByText(/기록 고치기/).waitFor();
  await p.keyboard.press('Escape');
  step('home recent: swipe edit, swipe delete + undo, keyboard edit');

  // 레시피
  await p.goto(URL + '#/recipes');
  await p.getByRole('heading', { name: '레시피', level: 1 }).waitFor();
  await shot('12b-recipes');
  await axe(p, '레시피');
  await p.getByRole('button', { name: '당근', exact: true }).click();
  await p.getByRole('button', { name: '소고기', exact: true }).click();
  await p.getByText(/고른 재료가 들어간 레시피 \d+개/).waitFor();
  const first = await p.locator('.recipe-name').first().textContent();
  if (!/소고기/.test(first) || !/당근/.test(first)) throw new Error('top recipe should use both: ' + first);
  await shot('12c-recipes-picked');
  await p.getByLabel('레시피 검색').fill('달걀');
  await p.getByText(/레시피 \d+개/).waitFor();
  await p.getByLabel('레시피 검색').fill('');
  await p.getByRole('button', { name: '유아식', exact: true }).click();
  await p.getByRole('button', { name: /^소고기무국/ }).click();
  await p.getByRole('dialog').waitFor();
  await shot('12d-recipe-sheet');
  await axe(p, '레시피 시트');
  await p.getByRole('button', { name: '이 메뉴로 기록' }).click();
  await p.getByRole('button', { name: /g 저장$/ }).click();
  await p.getByText(/유아식 120g · 소고기, 무 기록했어요/).waitFor();
  step('recipes: quick ingredients, search, record from recipe');

  // 기본 레시피에 없는 재료 → 웹에서 찾기
  await p.getByRole('button', { name: '전체', exact: true }).click();
  await p.getByLabel('레시피 검색').fill('토마토');
  await p.getByText(/기본 레시피에는 "토마토"가 없어요/).waitFor();
  await p.getByLabel('레시피 검색').press('Enter');
  await p.getByText(/레시피를 웹에서 찾고 있어요/).waitFor();
  await shot('12e-web-loading');
  await p.getByRole('button', { name: /^토마토소고기죽/ }).waitFor();
  await p.getByText('웹 레시피 3개').waitFor();
  if (await p.getByText('꿀토마토주스').count()) throw new Error('honey recipe should be filtered');
  if (!(await p.getByText('<img src=x onerror=alert(1)>').count())) throw new Error('html name should be plain text');
  await p.waitForTimeout(500);
  await shot('12f-web-results');
  await axe(p, '웹 레시피');
  await p.getByRole('button', { name: /^토마토소고기죽/ }).click();
  await p.getByRole('dialog').getByRole('heading', { name: '출처' }).waitFor();
  const links = await p.getByRole('dialog').locator('.sources a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  if (links.length !== 1 || links[0] !== 'https://example.org/tomato-porridge') throw new Error('sources: ' + links);
  await p.waitForTimeout(400);
  await shot('12g-web-sheet');
  await axe(p, '웹 레시피 시트');
  await p.getByRole('button', { name: '이 메뉴로 기록' }).click();
  await p.getByRole('button', { name: /g 저장$/ }).click();
  await p.getByText(/이유식 \d+g · 쌀, 소고기, 토마토 기록했어요/).waitFor();
  // 같은 검색어는 다시 묻지 않는다(캐시)
  const calls = await p.evaluate(() => window.__sampleCalls);
  await p.getByLabel('레시피 검색').fill('');
  await p.getByLabel('레시피 검색').fill('토마토');
  await p.getByRole('button', { name: /^토마토소고기죽/ }).waitFor({ timeout: 5000 }).catch(async (e) => {
    await shot('dbg-cache');
    console.log('DBG', await p.locator('.web-sec').innerText().catch(() => 'no web-sec'), await p.evaluate(() => [window.__sampleCalls, location.hash, Object.keys(JSON.parse(localStorage.getItem('hk-webrecipes') || '{}'))]));
    throw e;
  });
  if ((await p.evaluate(() => window.__sampleCalls)) !== calls) throw new Error('cache miss');
  // 한 번 쓴 뒤로는 입력을 멈추면 자동으로 찾는다
  await p.getByLabel('레시피 검색').fill('키위');
  await p.getByText(/"키위" 레시피를 웹에서 찾고 있어요/).waitFor({ timeout: 4000 });
  await p.getByRole('button', { name: '그만 찾기' }).click();
  await p.getByRole('button', { name: /웹에서 "키위" 레시피 찾기/ }).waitFor();
  await p.getByLabel('레시피 검색').fill('');
  step('web recipes: search, honey filtered, sources, record, cache, auto, cancel');

  // 가족 설정
  await p.goto(URL + '#/family');
  await p.getByRole('heading', { name: '하율이네 가족' }).waitFor();
  await shot('13-family');
  await axe(p, '가족');
  await p.getByRole('button', { name: /우리 집 재료/ }).click();
  await p.getByRole('button', { name: '연근 빼기' }).click();
  await p.getByText('아직 추가한 재료가 없어요', { exact: false }).waitFor();
  await p.getByRole('button', { name: '닫기' }).click();
  step('custom ingredient removed');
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
  await axe(p, '홈(밤)');
  await p.getByRole('button', { name: /^이유식/ }).click();
  await axe(p, '이유식 시트(밤)');
  await shot('14b-night-food');
  await p.getByRole('button', { name: '닫기' }).click();
  await p.goto(URL + '#/recipes');
  await axe(p, '레시피(밤)');
  await shot('14c-night-recipes');
  await p.goto(URL + '#/');

  // 오프라인
  await ctx.setOffline(true);
  await p.getByRole('button', { name: /^기저귀/ }).click();
  await p.getByText(/보내지 않은 기록 1건/).waitFor();
  await shot('15-offline');
  await ctx.setOffline(false);
  await p.getByText(/보내지 않은 기록/).waitFor({ state: 'detached', timeout: 5000 });
  step('offline queue + flush');

  console.log(axeFails.length ? 'AXE:\n' + axeFails.join('\n') : 'axe: 위반 없음');
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
  await browser.close();
})().catch(async (e) => { console.error('FAIL', e.message); try { const pg = (await (globalThis.__ctx).pages())[0]; await pg.screenshot({ path: OUT + 'fail.png' }); } catch (x) { console.log(x.message) } console.log(errors.join('\n')); process.exit(1); });
