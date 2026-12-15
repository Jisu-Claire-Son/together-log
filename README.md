# 함께 기록

가족이 같은 육아 기록을 실시간으로 남기고 보는 PWA. 화면은 'MVP 화면 시안' 캔버스, 동작은 'MVP 화면 설계 명세'를 따른다.

- 화면 9개: 시작·초대 수락, 가족·아기 만들기, 홈(원탭 기록), 분유 양 시트, 체온 시트, 홈 밤 모드, 오늘 타임라인, 기록 편집 시트, 가족 설정
- 탭 한 번 = 바로 저장 + 5초 되돌리기. 길게 누르기(0.5초) = 홈에서는 양·시간 바꿔 기록, 타임라인에서는 고치기
- 타임라인과 홈 '최근 기록'의 기록을 왼쪽으로 밀면 수정·삭제 버튼(삭제는 확인 후, 10초 되돌리기)
- 이유식·유아식: 먹은 양(g)과 재료를 기록. 기본 재료(소고기·닭고기·당근·브로콜리 등 27가지)에 직접 추가한 재료는 가족 모두의 목록에 들어간다
- 레시피 탭: 이유식(초기~완료기)·유아식 레시피 검색, '있는 재료로 추천'에서 재료를 고르면 많이 들어간 레시피부터 보여 주고, 레시피에서 바로 기록
- 웹 레시피: 기본 레시피에 없는 재료(예: 토마토)를 검색하면 같은 화면에서 Claude가 웹을 찾아 레시피를 정리해 보여 준다. 출처 링크가 붙고, '이 메뉴로 기록'도 된다. 같은 검색어는 이 폰에 하루 동안 저장해 다시 묻지 않는다
- 생년월일은 년 → 월 → 일 선택 상자(아이폰에서도 일까지 확실히 고름). 월령으로 맞는 레시피만 보여 준다
- 분유 기본량·밤잠 기준·자주 쓰는 약·우리 집 재료·진행 중 수면 타이머는 가족 공통 데이터
- 오프라인: 기록은 폰에 쌓았다가 연결되면 보낸다(보내지 않은 건수 표시)
- 밤 모드 21:00–07:00 자동(이 폰 설정), CSV 내보내기, 홈 화면에 설치(PWA)

## 바로 실행 (체험 모드)

```bash
npm install
npm run dev
```

`.env`가 없으면 **체험 모드**로 실행된다. 메일 없이 들어가고, 기록은 그 브라우저에만 저장된다.
같은 브라우저의 탭 두 개를 열어 한쪽에서 초대 링크를 만들고 다른 탭에서 열면, 두 사람이 실시간으로 함께 기록하는 흐름을 볼 수 있다.

## 가족과 실제로 쓰기 (Supabase 연결)

1. [supabase.com](https://supabase.com)에서 프로젝트를 만든다.
2. SQL Editor에서 `supabase/migrations/0001_init.sql` 전체를 실행하고, 이어서 `0002_food.sql`(이유식·유아식 양·재료)을 실행한다. 이미 0001만 실행해 둔 프로젝트라면 0002만 실행하면 된다. (또는 Supabase CLI로 `supabase db push`)
3. Authentication 설정
   - URL Configuration: Site URL과 Redirect URLs에 앱 주소(예: `https://hamkke.example.com`)를 넣는다.
   - Email Templates › Magic Link: 본문에 코드 `{{ .Token }}`을 추가한다. 예: `<p>앱에서 이 코드를 넣어도 돼요: <b>{{ .Token }}</b></p>`
     아이폰에서 홈 화면에 설치한 앱은 Safari와 저장 공간이 달라, 메일 링크를 누르면 Safari에서 로그인된다. 설치한 앱에서는 이 6자리 코드를 넣어 로그인한다.
4. `.env.example`을 `.env`로 복사하고 Project Settings › API의 URL과 anon key를 넣는다.
5. (선택) 웹 레시피 검색 켜기. 아래 '웹 레시피 검색' 참고.
6. `npm run build` 후 `dist/`를 HTTPS 정적 호스팅(Vercel, Netlify, Cloudflare Pages 등)에 올린다. SPA라 모든 경로를 `index.html`로 보내도록 설정한다.

## 웹 레시피 검색 (Supabase Edge Function)

레시피 탭에서 기본 레시피에 없는 재료를 검색하면 `supabase/functions/recipe-search`가 Claude(웹 검색 도구 포함)를 불러 레시피를 정리한다.
Anthropic API 키는 Supabase 비밀값에만 두고, 앱 코드와 `.env`에는 넣지 않는다.

1. [Claude Console](https://platform.claude.com)에서 API 키를 만든다. 쓴 만큼 요금이 나온다(검색 한 번에 모델 사용료 + 웹 검색 요금).
2. 터미널에서 직접 실행한다(키를 채팅이나 코드에 붙여 넣지 않는다).
   ```bash
   supabase login
   supabase link --project-ref <프로젝트 ref>
   supabase secrets set ANTHROPIC_API_KEY=<키>
   supabase functions deploy recipe-search
   ```
3. 끝. 로그인한 가족 구성원만 부를 수 있고(그 밖은 401/403), 함수가 없으면 앱은 "아직 설정되지 않았어요"라고 알려 준다.

- 모델은 `claude-opus-5-5`(effort low), 웹 검색 도구는 최대 4번. 안전 분류기가 답을 거절하면 서버가 다른 모델로 이어서 답하도록 `fallbacks: "default"`를 켜 두었다.
- 앱은 답을 그대로 믿지 않는다: 이름·재료·단계 길이를 자르고, https 출처만 링크로 걸고, 돌 전 아기에게 꿀이 들어간 레시피는 버린다. 화면에는 글자로만 넣는다.
- claude.ai 아티팩트(체험 페이지)로 열면 서버 함수 대신 페이지의 'Claude에게 묻기' 기능을 쓴다(처음 한 번 허락을 묻는다).

## 구조

```
supabase/migrations/0001_init.sql  테이블·RLS·초대/가족 만들기 함수·실시간
supabase/migrations/0002_food.sql  유아식 종류, 먹은 양(g)·재료, 가족 재료 목록
src/lib/recipes.ts                  기본 레시피(간을 하지 않는 것이 기본)와 재료로 찾기
src/lib/webRecipes.ts               웹 레시피 검색(지시문, 답 검사, 캐시, 아티팩트/서버 함수 연결)
supabase/functions/recipe-search/   웹 레시피 검색 Edge Function(Claude + web_search)
src/lib/ingredients.ts              기본 재료 목록
src/lib/types.ts                    데이터 타입과 Backend 인터페이스
src/lib/supabaseBackend.ts          Supabase 구현(메일 링크·코드 로그인, 실시간, presence)
src/lib/demoBackend.ts              체험 모드 구현(localStorage + BroadcastChannel)
src/lib/store.ts                    상태, 오프라인 outbox, 실시간 병합
src/screens/                        Start, Setup, Home, Timeline, Recipes, Family
src/components/                     Sheet, RecordSheet(분유·체온·기타), EditSheet, SwipeRow, Toast, TabBar …
```

### 디자인과 접근성
- 딸기우유빛 바탕에 종류마다 파스텔 스티커(색 면 + 테두리 + 아래로 튀어나온 그림자). 둥근 제목 글꼴 주아.
- WCAG 2.2 AA: 글자 대비 4.5:1, 입력칸 테두리·초점 표시 3:1(`check:contrast`로 140개 조합 검사), 터치 영역 44px 이상, 고른 상태는 색과 함께 체크 표시·굵은 테두리, 오류는 입력칸과 연결(`aria-describedby`), 되돌리기 알림은 손가락을 대거나 키보드로 가 있는 동안 멈춤, 화면마다 문서 제목, 밀기 동작은 길게 누르기·Enter로도 가능, 동작 줄이기 설정 존중.
- 밤에는 명세대로 순수 흰색과 파란색을 쓰지 않는다(검사 스크립트가 확인).

### 데이터 규칙 (명세 '공유와 실시간 반영 규칙')
- 모든 기록에 `created_by`(기록한 사람), `updated_by`(마지막으로 고친 사람)를 서버 트리거가 채운다. 폰이 보낸 값은 믿지 않는다.
- 진행 중 수면은 `end_at`이 비어 있는 수면 기록이다. 가족당 1개만 허용하는 유니크 인덱스가 있어, 거의 동시에 시작하면 먼저 저장된 것만 남고 늦은 사람에게 "아빠가 13:05에 이미 시작했어요"를 보여 준다.
- 지우기는 `deleted_at`을 채우는 방식이라 되돌리기·오프라인 동기화가 단순하다. 실제 행 삭제는 RLS로 막혀 있다.
- 같은 기록을 동시에 고치면 나중에 저장한 내용이 남고, 편집 시트를 열어 둔 사람에게 주황 안내로 알리고 최신 내용으로 바꾼다.
- 기록 id는 폰에서 만드는 uuid라 오프라인 기록도 그대로 올라간다.
- 타임라인 '잔 시간'은 전날 밤잠 시작 시각부터 그날 밤잠 시작 시각 전까지 잔 시간의 합(진행 중 수면 포함)이다.

## 확인

```bash
npx tsc -p tsconfig.json   # 타입 검사
npm run build && npx vite preview --port 4173 &
npm run e2e                # 체험 모드 전체 흐름 + 화면마다 axe 접근성 검사(Playwright 필요)
npm run check:contrast     # 디자인 토큰 명도 대비(WCAG 2.2 AA, 낮·밤)
npm run icons              # public/icon.svg → PNG 아이콘(Playwright 필요)
```

## 아직 남은 것
- 명세의 '정할 거리': 기록자 표시를 호칭으로 할지 이름으로 할지(지금은 호칭, 가족 탭에서 바꿀 수 있음), 되돌리기 5초가 밤에도 충분한지.
- 진동(Vibration API)은 넣지 않았다. iOS Safari는 지원하지 않는다.
- 2차로 미룬 것: 음성 기록, 통계, 성장 곡선, 사진·일기, 푸시 알림, 아기 여러 명, 기저귀 대변/소변 빠른 전환.
