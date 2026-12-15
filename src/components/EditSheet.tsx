// 3-2 기록 편집 시트: 시간·양·메모 고치기, 지우기(시트 안에서 확인), 동시 편집 알림
import { useEffect, useState } from 'react';
import { getStore, useStore } from '../lib/store';
import type { Diaper, Rec, TempSite } from '../lib/types';
import { KIND_LABEL, fromLocalInput, hhmm, recLabel, toLocalInput } from '../lib/format';
import { josa } from '../lib/josa';
import { Sheet } from './Sheet';
import { DiaperFields, GramFields, TempFields, tempState } from './Fields';
import { IngredientPicker } from './IngredientPicker';

interface Form {
  at: string; end: string; amount: string; left: string; temp: string; site: TempSite; diaper: Diaper; med: string; memo: string; grams: number; ings: string[];
}
const toForm = (r: Rec): Form => ({
  at: toLocalInput(r.at), end: r.end_at ? toLocalInput(r.end_at) : '',
  amount: r.amount_ml != null ? String(r.amount_ml) : '', left: r.left_ml != null ? String(r.left_ml) : '',
  temp: r.temp_c != null ? r.temp_c.toFixed(1) : '', site: r.temp_site ?? 'ear', diaper: r.diaper ?? 'pee',
  med: r.med_name ?? '', memo: r.memo ?? '', grams: r.amount_g ?? 0, ings: r.ingredients ?? []
});

export function EditSheet({ rec: initial, startConfirm = false, onClose, onDeleted }: { rec: Rec; startConfirm?: boolean; onClose: () => void; onDeleted: (r: Rec) => void }) {
  const store = getStore();
  const me = useStore((s) => s.session)!.userId;
  const family = useStore((s) => s.family)!;
  const [base, setBase] = useState(initial);
  const [form, setForm] = useState(() => toForm(initial));
  const [confirm, setConfirm] = useState(startConfirm);
  const [conflict, setConflict] = useState('');
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));

  // 편집 중에 다른 가족이 같은 기록을 고치면 알리고 최신 내용을 불러온다
  useEffect(() => store.onRemoteRecord((r) => {
    if (r.id !== base.id || r.updated_by === me || r.updated_at <= base.updated_at) return;
    const who = josa(store.memberName(r.updated_by), '이', '가');
    if (r.deleted_at) setConflict(`${who} 방금 이 기록을 지웠어요.`);
    else {
      const before = recLabel(base, family), after = recLabel(r, family);
      setConflict(`${who} 방금 이 기록을 고쳤어요${before !== after ? `(${before} → ${after})` : ''}. 최신 내용으로 바꿔 놓았어요.`);
    }
    setBase(r);
    setForm(toForm(r));
  }), [base, me, family, store]);

  const k = base.kind;
  const temp = tempState(form.temp);
  const amountBad = k === 'feed' && !(Number(form.amount) >= 0 && form.amount !== '');
  const endBad = k === 'sleep' && !!form.end && form.end < form.at;
  const canSave = !base.deleted_at && !!form.at && !amountBad && !endBad && (k !== 'temp' || temp.valid) && (k !== 'med' || form.med.trim() !== '');

  const save = () => {
    const p: Partial<Rec> = { at: fromLocalInput(form.at), memo: form.memo.trim() || null };
    if (k === 'feed') { p.amount_ml = Number(form.amount); p.left_ml = form.left ? Number(form.left) : null; }
    if (k === 'temp') { p.temp_c = Math.round(temp.v * 10) / 10; p.temp_site = form.site; }
    if (k === 'diaper') p.diaper = form.diaper;
    if (k === 'food' || k === 'meal') { p.amount_g = form.grams; p.ingredients = form.ings.length ? form.ings : null; }
    if (k === 'med') p.med_name = form.med.trim();
    if (k === 'sleep') p.end_at = form.end ? fromLocalInput(form.end) : null;
    store.update(base.id, p);
    onClose();
  };

  const del = () => {
    store.remove(base.id);
    onDeleted(base);
    onClose();
  };

  const by = store.memberName(base.created_by);
  const edited = base.updated_by !== base.created_by ? ` · ${josa(store.memberName(base.updated_by), '이', '가')} 고침` : '';
  const header = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '.25rem' }}>
      <h1 id="edit-title" className="sheet-title">{KIND_LABEL[k]} 기록 고치기</h1>
      <span className="small sub">{josa(by, '이', '가')} {hhmm(base.at)}에 남김{edited}</span>
    </div>
  );

  return (
    <Sheet title={header} onClose={onClose} labelId="edit-title">
      {conflict && <div role="status" className="warn">{conflict}</div>}
      {!confirm ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: k === 'feed' ? 'minmax(0, 3fr) minmax(0, 2fr)' : '1fr', gap: '.75rem' }}>
            <div className="field">
              <label htmlFor="e-at" className="label">{k === 'sleep' ? '잠든 시각' : '시간'}</label>
              <input id="e-at" className="input" type="datetime-local" value={form.at} onChange={(e) => set({ at: e.target.value })} />
            </div>
            {k === 'feed' && (
              <div className="field">
                <label htmlFor="e-amt" className="label">양 (ml)</label>
                <input id="e-amt" className="input num" type="number" inputMode="numeric" min={0} max={1000} value={form.amount} onChange={(e) => set({ amount: e.target.value })} aria-invalid={amountBad} aria-describedby={amountBad ? 'e-amt-err' : undefined} />
                {amountBad && <p id="e-amt-err" className="error">양을 숫자로 넣어 주세요.</p>}
              </div>
            )}
          </div>
          {k === 'feed' && (
            <div className="field">
              <label htmlFor="e-left" className="label">남긴 양 (ml) <span className="sub" style={{ fontWeight: 400 }}>(선택)</span></label>
              <input id="e-left" className="input num" type="number" inputMode="numeric" min={0} value={form.left} onChange={(e) => set({ left: e.target.value })} />
            </div>
          )}
          {k === 'sleep' && (
            <div className="field">
              <label htmlFor="e-end" className="label">깬 시각 <span className="sub" style={{ fontWeight: 400 }}>(비우면 자는 중)</span></label>
              <input id="e-end" className="input" type="datetime-local" value={form.end} onChange={(e) => set({ end: e.target.value })} aria-invalid={endBad} aria-describedby={endBad ? 'e-end-err' : undefined} />
              {endBad && <p id="e-end-err" className="error">깬 시각이 잠든 시각보다 뒤여야 해요.</p>}
            </div>
          )}
          {k === 'temp' && <TempFields text={form.temp} setText={(v) => set({ temp: v })} site={form.site} setSite={(v) => set({ site: v })} />}
          {k === 'diaper' && <DiaperFields value={form.diaper} onChange={(v) => set({ diaper: v })} />}
          {(k === 'food' || k === 'meal') && (
            <>
              <GramFields amount={form.grams} setAmount={(v) => set({ grams: v })} />
              <IngredientPicker value={form.ings} onChange={(v) => set({ ings: v })} />
            </>
          )}
          {k === 'med' && (
            <div className="field">
              <label htmlFor="e-med" className="label">약 이름과 양</label>
              <input id="e-med" className="input" maxLength={40} value={form.med} onChange={(e) => set({ med: e.target.value })} />
            </div>
          )}
          <div className="field">
            <label htmlFor="e-memo" className="label">메모 <span className="sub" style={{ fontWeight: 400 }}>(선택)</span></label>
            <textarea id="e-memo" className="input" rows={2} maxLength={500} placeholder="예: 트림 두 번" value={form.memo} onChange={(e) => set({ memo: e.target.value })} />
          </div>
          <div className="sheet-actions">
            <button className="btn btn-danger-outline" disabled={!!base.deleted_at} onClick={() => setConfirm(true)}>지우기</button>
            <button className="btn btn-primary" disabled={!canSave} onClick={save}>저장</button>
          </div>
          <p className="tiny sub">저장하면 가족 모두의 화면에 바로 바뀌고, 기록 옆에 고친 사람이 남아요.</p>
        </>
      ) : (
        <div role="alertdialog" aria-labelledby="del-q" style={{ display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
          <p id="del-q" style={{ fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.5 }}>{hhmm(base.at)} {recLabel(base, family)} 기록을 지울까요?</p>
          <p className="sub" style={{ fontSize: '.875rem', lineHeight: 1.6 }}>가족 모두의 화면에서 지워져요. 지운 뒤 10초 안에는 되돌릴 수 있어요.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.5rem' }}>
            <button className="btn btn-ghost" onClick={() => setConfirm(false)} autoFocus>취소</button>
            <button className="btn btn-danger" onClick={del}>지우기</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
