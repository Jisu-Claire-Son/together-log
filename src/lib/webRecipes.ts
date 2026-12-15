// 웹에서 레시피 찾기. 기본 레시피에 없는 재료·메뉴(예: 토마토)를 검색하면
// Claude가 웹을 검색해 이유식·유아식 레시피를 정리해 준다. 결과는 기본 레시피와 같은 모양으로 맞춘다.
//
// 쓰는 길은 둘:
//  1) Supabase에 올린 Edge Function `recipe-search` (API 키는 서버 비밀값에만 있다)
//  2) claude.ai 아티팩트 안에서 열면 페이지의 "Claude에게 묻기"(sample) 기능
import { STAGES, type Recipe, type Stage } from './recipes';
import { cleanIngredient } from './ingredients';
import type { Backend } from './types';

export interface Source { title: string; url: string }
export interface WebRecipe extends Recipe { sources: Source[]; web: true }
export interface WebResult { recipes: WebRecipe[]; searched: boolean }
export type WebSearch = (query: string, months: number | null, signal?: AbortSignal) => Promise<WebResult>;

/** 사람에게 보여 줄 수 있는 오류 */
export class WebRecipeError extends Error {}

const MAX = 6;

/** Claude에게 보내는 지시. 서버 함수(supabase/functions/recipe-search)도 같은 내용을 쓴다. */
export function recipePrompt(query: string, months: number | null) {
  const age = months == null ? '월령 모름' : `생후 ${months}개월`;
  return [
    `한국 부모를 위한 아기 이유식·유아식 레시피를 웹에서 찾아 정리해 주세요.`,
    `검색어: "${query.slice(0, 40)}"`,
    `아기: ${age}`,
    '',
    '규칙:',
    `- 검색어(재료나 메뉴)가 주재료로 들어간 레시피를 최대 ${MAX}개 고르세요. 한국어 육아·이유식 자료를 우선해요.`,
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

/** 답에서 JSON 덩어리를 꺼낸다(코드 블록이나 앞뒤 말이 붙어 와도) */
export function pickJson(text: string): unknown {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : text;
  const a = body.indexOf('{'), b = body.lastIndexOf('}');
  if (a < 0 || b <= a) throw new WebRecipeError('레시피를 읽지 못했어요');
  try { return JSON.parse(body.slice(a, b + 1)); } catch { throw new WebRecipeError('레시피를 읽지 못했어요'); }
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const httpsUrl = (v: unknown) => {
  if (typeof v !== 'string') return '';
  try { const u = new URL(v); return u.protocol === 'https:' ? u.toString() : ''; } catch { return ''; }
};
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** 모델 답을 믿지 않고 하나씩 확인해 레시피 모양으로 맞춘다 */
export function normalize(raw: unknown, months: number | null, extraSources: Source[] = []): WebRecipe[] {
  const list = (raw as { recipes?: unknown })?.recipes;
  if (!Array.isArray(list)) return [];
  const out: WebRecipe[] = [];
  const seen = new Set<string>();
  for (const x of list as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object') continue;
    const name = str(x.name, 30);
    if (!name || seen.has(name)) continue;
    const stage = (STAGES as string[]).includes(x.stage as string) ? (x.stage as Stage) : null;
    const type = x.type === 'meal' || stage === '유아식' ? 'meal' : 'food';
    const minRaw = Number(x.minMonth);
    const minMonth = Number.isFinite(minRaw) ? Math.max(4, Math.min(48, Math.round(minRaw))) : stage === '초기' ? 5 : stage === '중기' ? 7 : stage === '후기' ? 9 : 12;
    const ingredients = Array.isArray(x.ingredients)
      ? [...new Set((x.ingredients as unknown[]).map((i) => cleanIngredient(str(i, 20))).filter(Boolean))].slice(0, 12) : [];
    const steps = Array.isArray(x.steps) ? (x.steps as unknown[]).map((s) => str(s, 200)).filter(Boolean).slice(0, 8) : [];
    if (!ingredients.length || !steps.length) continue;
    // 돌 전 아기에게 꿀은 안 된다: 답이 규칙을 어겨도 여기서 거른다
    if ((months == null || months < 12 || minMonth < 12) && ingredients.some((i) => i.includes('꿀'))) continue;
    const minutesRaw = Number(x.minutes);
    const sources = (Array.isArray(x.sources) ? (x.sources as Record<string, unknown>[]) : [])
      .map((s) => ({ title: str(s?.title, 80), url: httpsUrl(s?.url) }))
      .filter((s) => s.url)
      .slice(0, 3);
    seen.add(name);
    out.push({
      id: 'web-' + name,
      name,
      type,
      stage: stage ?? (type === 'meal' ? '유아식' : minMonth < 7 ? '초기' : minMonth < 9 ? '중기' : minMonth < 12 ? '후기' : '완료기'),
      minMonth,
      ingredients,
      extra: str(x.extra, 30) || undefined,
      serving: str(x.serving, 20) || '아기 양에 맞게',
      minutes: Number.isFinite(minutesRaw) && minutesRaw > 0 ? Math.min(240, Math.round(minutesRaw)) : 30,
      steps,
      tip: str(x.tip, 200) || undefined,
      sources: sources.length ? sources : extraSources.slice(0, 3),
      web: true
    });
    if (out.length >= MAX) break;
  }
  return out;
}

// ---- 캐시: 같은 검색어는 이 폰에서 하루 동안 다시 묻지 않는다 ----
const CACHE_KEY = 'hk-webrecipes';
const DAY = 24 * 3600 * 1000;
type CacheMap = Record<string, { at: number; recipes: WebRecipe[]; searched: boolean }>;
const cacheKey = (q: string, months: number | null) => `${q.trim().replace(/\s+/g, ' ')}|${months ?? '-'}`;
function readCache(): CacheMap {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as CacheMap; } catch { return {}; }
}
export function cached(q: string, months: number | null): WebResult | null {
  const hit = readCache()[cacheKey(q, months)];
  return hit && Date.now() - hit.at < DAY ? { recipes: hit.recipes, searched: hit.searched } : null;
}
function remember(q: string, months: number | null, r: WebResult) {
  const m = readCache();
  m[cacheKey(q, months)] = { at: Date.now(), ...r };
  const keys = Object.keys(m).sort((a, b) => m[b].at - m[a].at).slice(0, 20);
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(keys.map((k) => [k, m[k]])))); } catch { /* 저장 공간 부족 */ }
}

/** 캐시를 거쳐 검색 */
export function withCache(search: WebSearch): WebSearch {
  return async (q, months, signal) => {
    const hit = cached(q, months);
    if (hit) return hit;
    const r = await search(q, months, signal);
    if (r.recipes.length) remember(q, months, r);
    return r;
  };
}

// ---- 아티팩트 안: 페이지의 "Claude에게 묻기" ----
interface SampleFn {
  (input: string, opts?: { webSearch?: boolean; signal?: AbortSignal; modelTier?: string; cache?: boolean }): Promise<{ text: string; sources?: Source[] }>;
  limits(): Promise<{ webSearch?: boolean }>;
}
type ClaudeHost = { use(name: string): Promise<unknown> };

export async function artifactSearch(): Promise<WebSearch | null> {
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  if (!host?.use) return null;
  const sample = (await Promise.race([host.use('sample'), new Promise((r) => setTimeout(() => r(null), 8000))])) as SampleFn | null;
  if (!sample) return null;
  let canSearch = false;
  try { canSearch = !!(await sample.limits()).webSearch; } catch { /* 모름 */ }
  return async (q, months, signal) => {
    let res: { text: string; sources?: Source[] };
    try {
      res = await sample(recipePrompt(q, months), { webSearch: canSearch, signal, cache: true });
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'not_granted') throw new WebRecipeError('Claude에게 묻기를 허락해야 웹에서 찾을 수 있어요');
      if (code === 'rate_limited') throw new WebRecipeError('잠시 뒤에 다시 찾아 주세요');
      if ((e as Error)?.name === 'AbortError') throw e;
      throw new WebRecipeError('웹에서 찾지 못했어요. 잠시 뒤 다시 해 주세요');
    }
    const extra = (res.sources ?? []).map((s) => ({ title: str(s.title, 80), url: httpsUrl(s.url) })).filter((s) => s.url);
    return { recipes: normalize(pickJson(res.text), months, extra), searched: canSearch };
  };
}

// ---- 서버 함수 ----
export function backendSearch(backend: Backend): WebSearch | null {
  if (!backend.searchRecipes) return null;
  return async (q, months, signal) => {
    try {
      const { data, searched } = await backend.searchRecipes!(q, months, signal);
      return { recipes: normalize(data, months), searched };
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e;
      const m = (e as Error)?.message;
      if (m === 'not-deployed') throw new WebRecipeError('웹 레시피 검색이 아직 설정되지 않았어요. README의 "웹 레시피 검색" 순서를 따라 켜 주세요');
      if (m === 'rate-limited') throw new WebRecipeError('검색이 많았어요. 잠시 뒤에 다시 찾아 주세요');
      if (!navigator.onLine) throw new WebRecipeError('인터넷이 끊겨 웹에서 찾을 수 없어요');
      throw new WebRecipeError('웹에서 찾지 못했어요. 잠시 뒤 다시 해 주세요');
    }
  };
}

/** 쓸 수 있는 길을 고른다: 아티팩트의 Claude → 서버 함수 → 없음 */
export async function resolveWebSearch(backend: Backend): Promise<WebSearch | null> {
  const a = await artifactSearch().catch(() => null);
  if (a) return withCache(a);
  const b = backendSearch(backend);
  return b ? withCache(b) : null;
}
