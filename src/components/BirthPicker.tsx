// 생년월일: 년 → 월 → 일을 차례로 고르는 선택 상자(아이폰에서도 일까지 확실히 고를 수 있게)
import { useEffect, useId, useState } from 'react';
import { pad } from '../lib/format';

const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();

export function BirthPicker({ value, onChange, describedBy }: { value: string; onChange: (v: string) => void; describedBy?: string }) {
  const id = useId();
  const today = new Date();
  const [y0, m0, d0] = value ? value.split('-').map(Number) : [0, 0, 0];
  const [y, setY] = useState(y0);
  const [m, setM] = useState(m0);
  const [d, setD] = useState(d0);

  const ty = today.getFullYear(), tm = today.getMonth() + 1, td = today.getDate();
  const years = Array.from({ length: 7 }, (_, i) => ty - i);
  const maxM = y === ty ? tm : 12;
  const maxD = y && m ? (y === ty && m === tm ? td : daysIn(y, m)) : 31;

  // 년·월을 바꿔 그 날이 없어지면 마지막 날로 맞춘다
  useEffect(() => { if (m > maxM) setM(0); }, [m, maxM]);
  useEffect(() => { if (d > maxD) setD(maxD); }, [d, maxD]);
  useEffect(() => {
    const v = y && m && d && d <= maxD && m <= maxM ? `${y}-${pad(m)}-${pad(d)}` : '';
    if (v !== value) onChange(v);
  }, [y, m, d, maxD, maxM]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <fieldset className="birth" aria-describedby={describedBy}>
      <legend className="label">태어난 날</legend>
      <div className="birth-row">
        <div className="select-wrap">
          <label htmlFor={`${id}-y`} className="sr-only">년</label>
          <select id={`${id}-y`} className="input select" value={y || ''} onChange={(e) => setY(Number(e.target.value))}>
            <option value="">년</option>
            {years.map((v) => <option key={v} value={v}>{v}년</option>)}
          </select>
        </div>
        <div className="select-wrap">
          <label htmlFor={`${id}-m`} className="sr-only">월</label>
          <select id={`${id}-m`} className="input select" value={m || ''} disabled={!y} onChange={(e) => setM(Number(e.target.value))}>
            <option value="">월</option>
            {Array.from({ length: maxM }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}월</option>)}
          </select>
        </div>
        <div className="select-wrap">
          <label htmlFor={`${id}-d`} className="sr-only">일</label>
          <select id={`${id}-d`} className="input select" value={d || ''} disabled={!y || !m} onChange={(e) => setD(Number(e.target.value))}>
            <option value="">일</option>
            {Array.from({ length: maxD }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}일</option>)}
          </select>
        </div>
      </div>
    </fieldset>
  );
}
