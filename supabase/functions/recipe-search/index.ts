// 웹에서 이유식·유아식 레시피 찾기 (Supabase Edge Function, Deno)
// - 로그인한 가족 구성원만 부를 수 있다(Supabase가 JWT를 확인하고, 여기서 한 번 더 사용자 확인).
// - Anthropic API 키는 Supabase 비밀값 ANTHROPIC_API_KEY 에만 둔다. 앱(브라우저)에는 절대 넣지 않는다.
// - Claude가 web_search 도구로 찾아 JSON으로 정리하고, 앱이 다시 한 번 검사해서 보여 준다.
//
// 배포:  supabase secrets set ANTHROPIC_API_KEY=...   (터미널에서 직접. 채팅에 붙여 넣지 마세요)
//        supabase functions deploy recipe-search
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODEL = 'claude-opus-5-5';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// 앱의 src/lib/webRecipes.ts recipePrompt 와 같은 내용
function recipePrompt(query: string, months: number | null) {
  const age = months == null ? '월령 모름' : `생후 ${months}개월`;
  return [
    '한국 부모를 위한 아기 이유식·유아식 레시피를 웹에서 찾아 정리해 주세요.',
    `검색어: "${query}"`,
    `아기: ${age}`,
    '',
    '규칙:',
    '- 검색어(재료나 메뉴)가 주재료로 들어간 레시피를 최대 6개 고르세요. 한국어 육아·이유식 자료를 우선해요.',
    '- 아기 월령에 맞는 것을 먼저, 그다음 곧 먹을 단계 것을 넣어요.',
    '- 만 12개월 전 레시피에는 꿀·소금·설탕·간장 같은 간을 넣지 않아요. 꿀은 돌 전에는 절대 넣지 않아요.',
    '- 통견과, 통포도처럼 목에 걸릴 수 있는 재료는 잘게 다지라고 적어요.',
    '- 단계(stage)는 초기(만 4–6개월, 미음), 중기(7–8개월, 죽), 후기(9–11개월, 무른밥), 완료기(12–15개월, 진밥), 유아식(12개월부터 밥·반찬) 중 하나예요.',
    '- type은 이유식이면 "food", 유아식이면 "meal"이에요.',
    '- 재료 이름은 짧은 한국어 낱말(예: 토마토, 소고기, 쌀)로, 물·육수는 extra에 적어요.',
    '- 만드는 법(steps)은 3–6단계, 한 단계는 한두 문장, 해요체로 써요.',
    '- 각 레시피에 실제로 참고한 웹 페이지 주소(https)를 sources에 넣어요. 지어내지 마세요.',
    '',
    '답은 아래 JSON 하나만, 다른 말 없이 주세요:',
    '{"recipes":[{"name":"토마토소고기죽","type":"food","stage":"중기","minMonth":7,"ingredients":["쌀","소고기","토마토"],"extra":"육수 7배","serving":"70–100g","minutes":30,"steps":["..."],"tip":"...","sources":[{"title":"...","url":"https://..."}]}]}',
    '맞는 레시피가 없으면 {"recipes":[]} 로 답해요.'
  ].join('\n');
}

function pickJson(text: string): unknown {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : text;
  const a = body.indexOf('{'), b = body.lastIndexOf('}');
  if (a < 0 || b <= a) return { recipes: [] };
  try { return JSON.parse(body.slice(a, b + 1)); } catch { return { recipes: [] }; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  // 로그인 확인 + 가족 구성원인지 확인
  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } }
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ error: 'auth' }, 401);
  const { count } = await sb.from('members').select('user_id', { count: 'exact', head: true }).eq('user_id', u.user.id);
  if (!count) return json({ error: 'member' }, 403);

  let query = '', months: number | null = null;
  try {
    const b = await req.json();
    query = String(b?.query ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const m = Number(b?.months);
    months = b?.months == null || !Number.isFinite(m) ? null : Math.max(0, Math.min(72, Math.round(m)));
  } catch { /* 빈 요청 */ }
  if (!query) return json({ error: 'query' }, 400);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'not-configured' }, 503);
  const client = new Anthropic({ apiKey: key });

  // 거절되면 서버가 다른 모델로 이어서 답하게 한다(fallbacks: "default")
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: recipePrompt(query, months) }];
  try {
    let res: Anthropic.Beta.BetaMessage | null = null;
    for (let i = 0; i < 4; i++) {
      res = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 8000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 4 }],
        messages
      } as never);
      if (res.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: res.content }); // 검색이 길어지면 이어서 하게
    }
    if (!res || res.stop_reason === 'refusal') return json({ recipes: [], searched: true });
    const text = res.content.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('\n');
    const data = pickJson(text) as { recipes?: unknown };
    return json({ recipes: Array.isArray(data?.recipes) ? data.recipes : [], searched: true });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'rate-limited' }, 429);
    console.error('recipe-search', e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    return json({ error: 'search-failed' }, 502);
  }
});
