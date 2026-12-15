import { useState } from 'react';

const ROLES = ['엄마', '아빠', '할머니', '할아버지'];

/** 가족에게 보일 내 이름(호칭) 고르기. '직접 입력'이면 입력칸이 열린다. */
export function RolePicker({ value, onChange, legend = '가족에게 보일 내 이름' }: { value: string; onChange: (v: string) => void; legend?: string }) {
  const [custom, setCustom] = useState(!ROLES.includes(value) && value !== '');
  return (
    <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
      <legend className="label" style={{ padding: 0, marginBottom: '.5rem' }}>{legend}</legend>
      <div className="chips">
        {ROLES.map((r) => (
          <button key={r} type="button" className="chip" aria-pressed={!custom && value === r} onClick={() => { setCustom(false); onChange(r); }}>{r}</button>
        ))}
        <button type="button" className="chip" aria-pressed={custom} onClick={() => { setCustom(true); onChange(''); }}>직접 입력</button>
      </div>
      {custom && (
        <input className="input" aria-label="내 이름 직접 입력" maxLength={20} placeholder="예: 이모, 민준" value={value} onChange={(e) => onChange(e.target.value)} autoFocus />
      )}
      <span className="small sub">기록마다 누가 남겼는지 이 이름으로 보여요.</span>
    </fieldset>
  );
}
