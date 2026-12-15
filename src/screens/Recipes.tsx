// 레시피: 이유식·유아식 검색, 재료로 추천(퀵 메뉴), 레시피 보고 바로 기록
import { useEffect, useMemo, useRef, useState } from 'react';
import { getStore, useStore } from '../lib/store';
import { RECIPES, STAGE_INFO, matchRecipes, stageFor, type Recipe, type RecipeType } from '../lib/recipes';
import { allIngredients } from '../lib/ingredients';
import { ageMonths, toastText } from '../lib/format';
import { ClockIcon, CloseIcon, KindIcon, SearchIcon } from '../components/Icons';
import { IngredientChip } from '../components/IngredientPicker';
import { Sheet } from '../components/Sheet';
import { RecordSheet } from '../components/RecordSheet';
import { useToast } from '../App';
import type { Rec } from '../lib/types';
import { WebRecipeError, cached, hostOf, resolveWebSearch, type WebRecipe, type WebSearch } from '../lib/webRecipes';

type WebState =
  | { status: 'idle' }
  | { status: 'loading'; q: string }
  | { status: 'done'; q: string; recipes: WebRecipe[]; searched: boolean }
  | { status: 'error'; q: string; message: string };
const isWeb = (r: Recipe): r is WebRecipe => (r as WebRecipe).web === true;

const QUICK = ['소고기', '닭고기', '흰살생선', '달걀', '두부', '당근', '브로콜리', '애호박', '단호박', '감자', '고구마', '양배추'];
type TypeFilter = 'all' | RecipeType;

export function Recipes() {
  const store = getStore();
  const toast = useToast();
  const family = useStore((s) => s.family)!;
  const months = ageMonths(family.baby_birth, new Date());
  const myStage = stageFor(months);
  const [q, setQ] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [fit, setFit] = useState(months != null);
  const [picked, setPicked] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<Recipe | null>(null);
  const [record, setRecord] = useState<Recipe | null>(null);

  // 웹에서 찾기
  const [searcher, setSearcher] = useState<WebSearch | null | undefined>(undefined);
  const [web, setWeb] = useState<WebState>({ status: 'idle' });
  const abort = useRef<AbortController | null>(null);
  const okOnce = useRef(false); // 한 번 허락·성공하면 다음부터는 입력을 멈출 때 자동으로 찾는다
  useEffect(() => {
    let alive = true;
    resolveWebSearch(store.backend).then((f) => { if (alive) setSearcher(() => f); });
    return () => { alive = false; abort.current?.abort(); };
  }, [store]);
  const query = q.trim().replace(/\s+/g, ' ');

  const findWeb = async (text = query, reveal = true) => {
    if (!searcher || !text) return;
    const show = () => {
      if (!reveal) return;
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => document.getElementById('web-h')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }));
    };
    show();
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setWeb({ status: 'loading', q: text });
    try {
      const r = await searcher(text, months, ac.signal);
      if (ac.signal.aborted) return;
      okOnce.current = true;
      setWeb({ status: 'done', q: text, ...r });
      show();
    } catch (e) {
      if (ac.signal.aborted) return;
      setWeb({ status: 'error', q: text, message: e instanceof WebRecipeError ? e.message : '웹에서 찾지 못했어요. 잠시 뒤 다시 해 주세요' });
    }
  };
  const cancelWeb = () => { abort.current?.abort(); setWeb({ status: 'idle' }); };

  const quick = more ? allIngredients(family.ingredients) : QUICK;
  const toggle = (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));

  const results = useMemo(() => {
    const words = q.trim().split(/\s+/).filter(Boolean);
    const base = RECIPES.filter((r) =>
      (type === 'all' || r.type === type) &&
      (!fit || months == null || r.minMonth <= months) &&
      words.every((w) => r.name.includes(w) || r.ingredients.some((i) => i.includes(w)) || r.stage.includes(w))
    );
    return matchRecipes(base, picked);
  }, [q, type, fit, months, picked]);

  // 같은 검색어로 찾아 둔 게 있으면 바로 보여 주고, 기본 레시피에 없으면 잠깐 멈췄을 때 자동으로 찾는다
  useEffect(() => {
    if (!query) { abort.current?.abort(); setWeb({ status: 'idle' }); return; }
    if ((web.status === 'done' || web.status === 'loading') && web.q === query) return;
    const hit = cached(query, months);
    if (hit) { setWeb({ status: 'done', q: query, ...hit }); return; }
    if (!searcher || !okOnce.current || results.length > 0 || query.length < 2) return;
    const t = window.setTimeout(() => findWeb(query, false), 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, searcher, results.length]);

  const webShown = web.status === 'done' && web.q === query
    ? web.recipes.filter((r) => type === 'all' || r.type === type) : [];

  const saved = (r: Rec) => toast({ text: toastText(r), undo: () => store.remove(r.id) });

  return (
    <main className="page">
      <div className="top">
        <h1 style={{ fontSize: '1.75rem', lineHeight: 1.2 }}>레시피</h1>
        {myStage && <span className="stage-pill">{family.baby_name} · 이유식 {myStage}</span>}
      </div>

      <form role="search" className="pad search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); if (query && !(web.status !== 'idle' && web.status !== 'error' && web.q === query)) findWeb(); }}>
        <label htmlFor="rq" className="sr-only">레시피 검색</label>
        <span className="search-icon" aria-hidden="true"><SearchIcon /></span>
        <input id="rq" className="input search-input" type="search" enterKeyHint="search" placeholder="메뉴나 재료 (예: 소고기죽, 토마토)" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" className="search-clear" aria-label="검색어 지우기" onClick={() => { setQ(''); cancelWeb(); }}><CloseIcon /></button>}
      </form>

      <div className="pad seg-row">
        <div role="group" aria-label="음식 종류" className="seg">
          {(['all', 'food', 'meal'] as const).map((t) => (
            <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}>{t === 'all' ? '전체' : t === 'food' ? '이유식' : '유아식'}</button>
          ))}
        </div>
        {months != null && (
          <button type="button" className="chip chip-sm" aria-pressed={fit} onClick={() => setFit(!fit)}>월령에 맞는 것만</button>
        )}
      </div>

      <section className="quick" aria-labelledby="quick-h">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '.5rem' }}>
          <h2 id="quick-h" className="quick-h">있는 재료로 추천</h2>
          {picked.length > 0 && <button type="button" className="link" onClick={() => setPicked([])}>모두 해제</button>}
        </div>
        <p className="small sub" id="quick-help">재료를 고르면 많이 들어간 레시피부터 보여 줘요.</p>
        <div className="chips" role="group" aria-labelledby="quick-h" aria-describedby="quick-help">
          {quick.map((n) => <IngredientChip key={n} name={n} on={picked.includes(n)} onToggle={() => toggle(n)} />)}
          <button type="button" className="chip chip-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? '접기' : '재료 더 보기'}</button>
        </div>
      </section>

      <p className="pad small sub" role="status" style={{ marginTop: '1rem' }}>
        {picked.length ? '고른 재료가 들어간 ' : ''}레시피 {results.length}개
      </p>

      {results.length > 0 ? (
        <ul className="pad recipe-list">
          {results.map(({ r, hit }) => (
            <li key={r.id}>
              <RecipeCard r={r} picked={picked} hit={hit} onOpen={() => setOpen(r)} />
            </li>
          ))}
        </ul>
      ) : query && searcher ? (
        <p className="pad small" style={{ color: 'var(--ink)', fontWeight: 700 }}>기본 레시피에는 "{query}"가 없어요. 웹에서 찾아볼게요.</p>
      ) : (
        <div className="pad">
          <div className="empty">
            <p style={{ fontWeight: 700, color: 'var(--ink)', marginBottom: '.25rem' }}>{query ? `기본 레시피에는 "${query}"가 없어요` : '맞는 레시피가 없어요'}</p>
            재료를 하나 빼거나, 검색어를 짧게 바꿔 보세요.{fit && ' "월령에 맞는 것만"을 끄면 다음 단계 레시피도 보여요.'}
          </div>
        </div>
      )}

      {query && (
        <section className="web-sec" aria-labelledby="web-h" aria-busy={web.status === 'loading'}>
          <div className="pad web-head">
            <h2 id="web-h" className="web-h">웹에서 찾은 레시피</h2>
            {web.status === 'loading' && <button type="button" className="link" onClick={cancelWeb}>그만 찾기</button>}
          </div>
          <div className="pad" role="status">
            {searcher === undefined ? null
              : searcher === null ? <p className="small sub">웹 검색은 가족 계정(Supabase)에 연결하고 검색 함수를 켜면 쓸 수 있어요.</p>
              : web.status === 'loading' ? <p className="web-loading small"><span className="web-dots" aria-hidden="true"><i /><i /><i /></span>"{web.q}" 레시피를 웹에서 찾고 있어요</p>
              : web.status === 'error' && web.q === query ? <p className="error small">{web.message}</p>
              : web.status === 'done' && web.q === query ? <p className="small sub">{webShown.length ? `웹 레시피 ${webShown.length}개` : `웹에서도 "${query}" 레시피를 찾지 못했어요`}{!web.searched && webShown.length ? ' · 웹 검색 없이 Claude가 알려 준 레시피예요' : ''}</p>
              : null}
          </div>
          {searcher && web.status !== 'loading' && !(web.status === 'done' && web.q === query) && (
            <div className="pad" style={{ marginTop: '.5rem' }}>
              <button type="button" className="btn btn-web" onClick={() => findWeb()}><SearchIcon />웹에서 "{query}" 레시피 찾기</button>
            </div>
          )}
          {webShown.length > 0 && (
            <ul className="pad recipe-list">
              {webShown.map((r) => (
                <li key={r.id}><RecipeCard r={r} picked={picked} onOpen={() => setOpen(r)} /></li>
              ))}
            </ul>
          )}
        </section>
      )}

      <p className="pad tiny sub" style={{ marginTop: '1rem', lineHeight: 1.6 }}>
        처음 먹는 재료는 한 번에 한 가지씩, 2–3일 지켜보며 시작해요. 돌 전에는 꿀·소금·설탕을 넣지 않아요. 알레르기가 걱정되면 소아청소년과와 상의해 주세요.
      </p>

      {open && (
        <RecipeSheet r={open} picked={picked} onClose={() => setOpen(null)} onRecord={() => { setRecord(open); setOpen(null); }} />
      )}
      {record && (
        <RecordSheet kind={record.type} preset={{ ingredients: record.ingredients, memo: record.name }}
          onClose={() => setRecord(null)} onSaved={saved} />
      )}
    </main>
  );
}

function RecipeCard({ r, picked, hit, onOpen }: { r: Recipe; picked: string[]; hit?: number; onOpen: () => void }) {
  const web = isWeb(r);
  const h = hit ?? r.ingredients.filter((i) => picked.includes(i)).length;
  const host = web && r.sources[0] ? hostOf(r.sources[0].url) : '';
  return (
    <button type="button" className={`recipe k-${r.type}`} onClick={onOpen}>
      <span className="recipe-badge" aria-hidden="true"><KindIcon kind={r.type} size={22} /></span>
      <span className="recipe-body">
        <span className="recipe-name">{r.name}</span>
        <span className="recipe-meta">
          <span className="tag">{r.type === 'food' ? `이유식 ${r.stage}` : '유아식'}</span>
          {web && <span className="tag tag-web">웹{host ? ' · ' + host : ''}</span>}
          <span className="recipe-time"><ClockIcon />{r.minutes}분</span>
        </span>
        <span className="recipe-ings">
          {picked.length > 0 && <span className="recipe-hit">고른 재료 {h}/{r.ingredients.length} · </span>}
          {r.ingredients.join(', ')}
        </span>
      </span>
    </button>
  );
}

function RecipeSheet({ r, picked, onClose, onRecord }: { r: Recipe; picked: string[]; onClose: () => void; onRecord: () => void }) {
  const info = STAGE_INFO[r.stage];
  return (
    <Sheet title={r.name} onClose={onClose}>
      <dl className="recipe-facts">
        <div><dt>단계</dt><dd>{r.type === 'food' ? `이유식 ${r.stage}` : '유아식'} · {info.months}</dd></div>
        <div><dt>1회 양</dt><dd>{r.serving}</dd></div>
        <div><dt>시간</dt><dd>약 {r.minutes}분</dd></div>
      </dl>
      <section aria-labelledby="rs-ing">
        <h2 id="rs-ing" className="label" style={{ marginBottom: '.5rem' }}>재료</h2>
        <ul className="chips" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {r.ingredients.map((i) => (
            <li key={i} className={'tag tag-lg' + (picked.includes(i) ? ' have' : '')}>
              {i}{picked.includes(i) && <span className="sr-only"> (고른 재료)</span>}
            </li>
          ))}
          {r.extra && <li className="tag tag-lg tag-plain">{r.extra}</li>}
        </ul>
      </section>
      <section aria-labelledby="rs-steps">
        <h2 id="rs-steps" className="label" style={{ marginBottom: '.5rem' }}>만드는 법 · {info.texture}</h2>
        <ol className="steps">
          {r.steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      </section>
      {r.tip && <p className="card-info small" style={{ color: 'var(--accent-soft-ink)' }}>{r.tip}</p>}
      {isWeb(r) && (
        <section aria-labelledby="rs-src">
          <h2 id="rs-src" className="label" style={{ marginBottom: '.375rem' }}>출처</h2>
          {r.sources.length > 0 ? (
            <ul className="sources">
              {r.sources.map((s) => (
                <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title || hostOf(s.url)}<span className="sr-only"> (새 창)</span></a> <span className="tiny sub">{hostOf(s.url)}</span></li>
              ))}
            </ul>
          ) : <p className="small sub">출처 주소를 받지 못했어요.</p>}
          <p className="tiny sub" style={{ marginTop: '.375rem', lineHeight: 1.6 }}>웹에서 찾아 Claude가 정리한 레시피예요. 출처를 한 번 확인하고, 아기 월령과 알레르기에 맞게 조절해 주세요.</p>
        </section>
      )}
      <div className="sheet-actions">
        <button className="btn btn-ghost" onClick={onClose}>닫기</button>
        <button className="btn btn-primary" onClick={onRecord}>이 메뉴로 기록</button>
      </div>
    </Sheet>
  );
}
