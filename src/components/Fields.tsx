// 시트들이 같이 쓰는 입력 부품
import type { Diaper, TempSite } from '../lib/types';
import { DIAPER_LABEL, SITE_LABEL } from '../lib/format';

export function ChipRow<T extends string | number>({ label, options, value, onChange, cols, render }: {
  label?: string; options: readonly T[]; value: T; onChange: (v: T) => void; cols?: number; render?: (v: T) => string;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
      {label && <span className="label">{label}</span>}
      <div role="group" aria-label={label} className="chip-grid" style={{ gridTemplateColumns: `repeat(${cols ?? options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button key={String(o)} type="button" className="chip-sq" aria-pressed={o === value} onClick={() => onChange(o)}>{render ? render(o) : String(o)}</button>
        ))}
      </div>
    </div>
  );
}

const PRESETS = [120, 140, 160, 180, 200] as const;
const LEFTS = [0, 10, 20, 30] as const;

export function FeedFields({ amount, setAmount, left, setLeft }: { amount: number; setAmount: (n: number) => void; left: number; setLeft: (n: number) => void }) {
  return (
    <>
      <div className="stepper">
        <button type="button" className="step-btn" aria-label="10ml 줄이기" onClick={() => setAmount(Math.max(0, amount - 10))}>−</button>
        <span className="big num" aria-live="polite">{amount}<small>ml</small></span>
        <button type="button" className="step-btn" aria-label="10ml 늘리기" onClick={() => setAmount(Math.min(400, amount + 10))}>+</button>
      </div>
      <ChipRow options={PRESETS} value={amount as typeof PRESETS[number]} onChange={setAmount} />
      <ChipRow label="남긴 양" options={LEFTS} value={(LEFTS.includes(left as typeof LEFTS[number]) ? left : 30) as typeof LEFTS[number]} onChange={setLeft}
        render={(v) => (v === 0 ? '없음' : v === 30 ? '30ml+' : `${v}ml`)} />
    </>
  );
}

export function DiaperFields({ value, onChange }: { value: Diaper; onChange: (d: Diaper) => void }) {
  return <ChipRow label="종류" options={['pee', 'poo', 'both'] as const} value={value} onChange={onChange} render={(v) => DIAPER_LABEL[v]} />;
}

export function tempState(text: string) {
  const v = parseFloat(text);
  const valid = !isNaN(v) && v >= 34 && v <= 42;
  return { v, valid, high: valid && v >= 38 };
}

export function TempFields({ text, setText, site, setSite }: { text: string; setText: (s: string) => void; site: TempSite; setSite: (s: TempSite) => void }) {
  const { valid, high } = tempState(text);
  const note = text === '' ? '숫자를 눌러 입력해요' : !valid && text.length >= 2 ? '값을 확인해 주세요 (34.0–42.0)' : high ? '38.0℃ 이상이에요' : ' ';
  const press = (k: string) => {
    let v = text;
    if (k === '⌫') v = v.slice(0, -1);
    else if (k === '.') { if (!v.includes('.') && v.length > 0) v += '.'; }
    else if (v.length < 4) {
      v += k;
      if (v.length === 2 && !v.includes('.')) v += '.'; // 37 → 37.
    }
    setText(v);
  };
  const color = high || (!valid && text.length >= 4) ? 'var(--danger)' : 'var(--ink)';
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.25rem' }}>
        <span className="big num" aria-live="polite" style={{ color }}>{text === '' ? '--.-' : text}<small>℃</small></span>
        <span className="small" style={{ color: color === 'var(--ink)' ? 'var(--sub)' : color }}>{note}</span>
      </div>
      <ChipRow label="측정 부위" options={['ear', 'armpit', 'forehead'] as const} value={site} onChange={setSite} render={(v) => SITE_LABEL[v]} />
      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => (
          <button key={k} type="button" className="key" aria-label={k === '⌫' ? '한 글자 지우기' : k === '.' ? '소수점' : k} onClick={() => press(k)}>{k}</button>
        ))}
      </div>
    </>
  );
}

const G_PRESETS = [50, 80, 100, 120, 150] as const;

/** 이유식·유아식 먹은 양(g) */
export function GramFields({ amount, setAmount }: { amount: number; setAmount: (n: number) => void }) {
  return (
    <div className="field">
      <span className="label" id="g-label">먹은 양</span>
      <div className="stepper" role="group" aria-labelledby="g-label">
        <button type="button" className="step-btn" aria-label="10g 줄이기" onClick={() => setAmount(Math.max(0, amount - 10))}>−</button>
        <span className="big num" aria-live="polite">{amount}<small>g</small></span>
        <button type="button" className="step-btn" aria-label="10g 늘리기" onClick={() => setAmount(Math.min(2000, amount + 10))}>+</button>
      </div>
      <ChipRow label="자주 먹는 양" options={G_PRESETS} value={amount as typeof G_PRESETS[number]} onChange={setAmount} render={(v) => `${v}g`} />
    </div>
  );
}
