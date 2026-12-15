// 홈에서 여는 기록 시트: 분유 양(2-2), 체온(2-3), 그 밖의 종류(길게 눌러 양·시간 바꿔 기록)
import { useState } from 'react';
import { getStore, useStore } from '../lib/store';
import type { Diaper, Kind, Rec, TempSite } from '../lib/types';
import { KIND_LABEL, fromLocalInput, hhmm, toLocalInput } from '../lib/format';
import { Sheet } from './Sheet';
import { DiaperFields, FeedFields, GramFields, TempFields, tempState } from './Fields';
import { IngredientPicker } from './IngredientPicker';

/** 'HH:MM'을 가장 가까운 지난 시각으로(지금보다 뒤면 어제) */
function pastTime(t: string, base: Date) {
  const [h, m] = t.split(':').map(Number);
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  if (d.getTime() > Date.now() + 60000) d.setDate(d.getDate() - 1);
  return d;
}

export function RecordSheet({ kind, rec, preset, onClose, onSaved }: {
  kind: Kind;
  rec?: Rec;                       // 방금 남긴 기록의 양을 바꿀 때
  preset?: Partial<Rec>;           // 레시피에서 '이 메뉴로 기록'
  onClose: () => void;
  onSaved: (r: Rec, isNew: boolean) => void;
}) {
  const store = getStore();
  const family = useStore((s) => s.family)!;
  const me = useStore((s) => s.session)!;
  const myName = store.memberName(me.userId);
  const running = store.running();
  const isMeal = kind === 'food' || kind === 'meal';
  // 이유식·유아식은 지난번에 먹은 양·재료를 먼저 채워 둔다
  const lastMeal = isMeal && !rec && !preset
    ? Object.values(store.getState().records).filter((r) => r.kind === kind && !r.deleted_at).sort((a, b) => b.at.localeCompare(a.at))[0]
    : undefined;
  const seed = rec ?? preset ?? lastMeal;

  const base = rec ? new Date(rec.at) : new Date();
  const [time, setTime] = useState(hhmm(base));
  const [amount, setAmount] = useState(rec?.amount_ml ?? family.feed_default_ml);
  const [left, setLeft] = useState(rec?.left_ml ?? 0);
  const [makeDefault, setMakeDefault] = useState(false);
  const [tempText, setTempText] = useState(rec?.temp_c != null ? rec.temp_c.toFixed(1) : '');
  const [site, setSite] = useState<TempSite>(rec?.temp_site ?? 'ear');
  const [diaper, setDiaper] = useState<Diaper>(rec?.diaper ?? 'pee');
  const [med, setMed] = useState(rec?.med_name ?? family.med_default);
  const [medDefault, setMedDefault] = useState(!family.med_default);
  const [memo, setMemo] = useState(rec?.memo ?? preset?.memo ?? '');
  const [grams, setGrams] = useState(seed?.amount_g ?? (kind === 'meal' ? 120 : 80));
  const [ings, setIngs] = useState<string[]>(seed?.ingredients ?? []);
  const [sleepStart, setSleepStart] = useState(toLocalInput(new Date(Date.now() - 3600e3).toISOString()));
  const [sleepEnd, setSleepEnd] = useState(running ? '' : toLocalInput(new Date().toISOString()));

  const temp = tempState(tempText);
  const sleepBad = kind === 'sleep' && ((!sleepEnd && !!running) || (!!sleepEnd && sleepEnd < sleepStart) || !sleepStart);
  const canSave = kind === 'temp' ? temp.valid : kind === 'med' ? med.trim() !== '' : kind === 'sleep' ? !sleepBad : true;

  const title = isMeal ? `${KIND_LABEL[kind]} 기록` : kind === 'feed' ? '분유 양' : kind === 'temp' ? '체온' : kind === 'sleep' ? '지난 수면 기록' : KIND_LABEL[kind];
  const saveLabel = isMeal ? `${grams}g 저장` : kind === 'feed' ? `${amount}ml로 저장` : kind === 'temp' ? '체온 저장' : '저장';

  const save = () => {
    if (!canSave) return;
    // 시각을 안 바꿨으면 연 순간 그대로(초 포함), 바꿨으면 그 시각으로
    const at = time === hhmm(base) ? base.toISOString() : pastTime(time, base).toISOString();
    let fields: Partial<Rec> = { at, memo: memo.trim() || null };
    if (kind === 'feed') fields = { ...fields, amount_ml: amount, left_ml: left || null };
    if (kind === 'temp') fields = { ...fields, temp_c: Math.round(temp.v * 10) / 10, temp_site: site };
    if (kind === 'diaper') fields = { ...fields, diaper };
    if (isMeal) fields = { ...fields, amount_g: grams, ingredients: ings.length ? ings : null };
    if (kind === 'med') fields = { ...fields, med_name: med.trim() };
    if (kind === 'sleep') fields = { at: fromLocalInput(sleepStart), end_at: sleepEnd ? fromLocalInput(sleepEnd) : null, memo: memo.trim() || null };

    const saved = rec ? store.update(rec.id, fields)! : store.add(kind, fields);
    if (kind === 'feed' && makeDefault && amount !== family.feed_default_ml) store.updateFamily({ feed_default_ml: amount });
    if (kind === 'med' && medDefault && med.trim() !== family.med_default) store.updateFamily({ med_default: med.trim() });
    onSaved(saved, !rec);
    onClose();
  };

  const header = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem' }}>
      <h1 id="sheet-title" className="sheet-title">{title}</h1>
      {kind !== 'sleep' && (
        <label style={{ display: 'flex', alignItems: 'center', gap: '.375rem', fontSize: '.875rem', color: 'var(--sub)' }}>
          <span className="sr-only">기록 시각</span>
          <input type="time" className="time-input num" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} />
          · {myName}
        </label>
      )}
    </div>
  );

  return (
    <Sheet title={header} onClose={onClose}>
      {kind === 'feed' && (
        <>
          <FeedFields amount={amount} setAmount={setAmount} left={left} setLeft={setLeft} />
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '.625rem', minHeight: '2.75rem', fontSize: '.9375rem' }}>
              <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} style={{ width: '1.375rem', height: '1.375rem', margin: 0, accentColor: 'var(--accent)' }} />
              다음부터 {amount}ml를 기본으로 기록
            </label>
            <p className="small sub">기본량은 가족 모두에게 같이 바뀌고, 이미 남긴 기록에는 적용되지 않아요.</p>
          </div>
        </>
      )}
      {kind === 'temp' && <TempFields text={tempText} setText={setTempText} site={site} setSite={setSite} />}
      {kind === 'diaper' && <DiaperFields value={diaper} onChange={setDiaper} />}
      {kind === 'med' && (
        <>
          <div className="field">
            <label htmlFor="med" className="label">약 이름과 양</label>
            <input id="med" className="input" maxLength={40} placeholder="예: 해열제 5ml" value={med} onChange={(e) => setMed(e.target.value)} />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '.625rem', minHeight: '2.75rem', fontSize: '.9375rem' }}>
            <input type="checkbox" checked={medDefault} onChange={(e) => setMedDefault(e.target.checked)} style={{ width: '1.375rem', height: '1.375rem', margin: 0, accentColor: 'var(--accent)' }} />
            자주 쓰는 약으로 저장(한 번 누르면 이 약으로 기록)
          </label>
        </>
      )}
      {kind === 'sleep' && (
        <>
          <div className="field">
            <label htmlFor="ss" className="label">잠든 시각</label>
            <input id="ss" className="input" type="datetime-local" value={sleepStart} onChange={(e) => setSleepStart(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="se" className="label">깬 시각 {!running && <span className="sub" style={{ fontWeight: 400 }}>(비우면 지금도 자는 중)</span>}</label>
            <input id="se" className="input" type="datetime-local" value={sleepEnd} onChange={(e) => setSleepEnd(e.target.value)} aria-invalid={sleepBad} aria-describedby={sleepBad ? 'se-err' : undefined} />
            {sleepBad && <p id="se-err" className="error">{running && !sleepEnd ? '이미 진행 중인 수면이 있어요. 깬 시각을 넣어 주세요.' : '깬 시각이 잠든 시각보다 뒤여야 해요.'}</p>}
          </div>
        </>
      )}
      {isMeal && (
        <>
          <GramFields amount={grams} setAmount={setGrams} />
          <IngredientPicker value={ings} onChange={setIngs} />
          {lastMeal && <p className="tiny sub">지난번 {KIND_LABEL[kind]}의 양과 재료를 미리 골라 두었어요.</p>}
        </>
      )}
      {(isMeal || kind === 'sleep' || kind === 'diaper') && (
        <div className="field">
          <label htmlFor="memo" className="label">{isMeal ? '메뉴·메모' : '메모'} <span className="sub" style={{ fontWeight: 400 }}>(선택)</span></label>
          <textarea id="memo" className="input" rows={2} maxLength={500} placeholder={isMeal ? '예: 소고기당근죽, 잘 먹었음' : ''} value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
      )}
      <div className="sheet-actions">
        <button className="btn btn-ghost" onClick={onClose}>닫기</button>
        <button className="btn btn-primary" disabled={!canSave} onClick={save}>{saveLabel}</button>
      </div>
    </Sheet>
  );
}
