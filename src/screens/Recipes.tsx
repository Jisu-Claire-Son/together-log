// 레시피: 이유식·유아식 검색, 재료로 추천(퀵 메뉴), 레시피 보고 바로 기록
import { useMemo, useState } from 'react';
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

  const saved = (r: Rec) => toast({ text: toastText(r), undo: () => store.remove(r.id) });

  return (
    <main className="page">
      <div className="top">
        <h1 style={{ fontSize: '1.75rem', lineHeight: 1.2 }}>레시피</h1>
        {myStage && <span className="stage-pill">{family.baby_name} · 이유식 {myStage}</span>}
      </div>

      <form role="search" className="pad search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <label htmlFor="rq" className="sr-only">레시피 검색</label>
        <span className="search-icon" aria-hidden="true"><SearchIcon /></span>
        <input id="rq" className="input search-input" type="search" enterKeyHint="search" placeholder="메뉴나 재료 이름 (예: 소고기죽)" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" className="search-clear" aria-label="검색어 지우기" onClick={() => setQ('')}><CloseIcon /></button>}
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
              <button type="button" className={`recipe k-${r.type}`} onClick={() => setOpen(r)}>
                <span className="recipe-badge" aria-hidden="true"><KindIcon kind={r.type} size={22} /></span>
                <span className="recipe-body">
                  <span className="recipe-name">{r.name}</span>
                  <span className="recipe-meta">
                    <span className="tag">{r.type === 'food' ? `이유식 ${r.stage}` : '유아식'}</span>
                    <span className="recipe-time"><ClockIcon />{r.minutes}분</span>
                  </span>
                  <span className="recipe-ings">
                    {picked.length > 0 && <span className="recipe-hit">고른 재료 {hit}/{r.ingredients.length} · </span>}
                    {r.ingredients.join(', ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="pad">
          <div className="empty">
            <p style={{ fontWeight: 700, color: 'var(--ink)', marginBottom: '.25rem' }}>맞는 레시피가 없어요</p>
            재료를 하나 빼거나, 검색어를 짧게 바꿔 보세요.{fit && ' "월령에 맞는 것만"을 끄면 다음 단계 레시피도 보여요.'}
          </div>
        </div>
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
      <div className="sheet-actions">
        <button className="btn btn-ghost" onClick={onClose}>닫기</button>
        <button className="btn btn-primary" onClick={onRecord}>이 메뉴로 기록</button>
      </div>
    </Sheet>
  );
}
