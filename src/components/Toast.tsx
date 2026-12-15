import { useEffect, useRef, useState } from 'react';

export interface ToastData {
  id: number;
  text: string;
  ms?: number;
  action?: { label: string; run: () => void };
  undo?: () => void;
}

/**
 * 되돌리기 알림. ms(기본 5초) 뒤 사라진다.
 * 손가락·마우스를 올리거나 키보드로 버튼에 가 있는 동안은 멈춰서 시간 안에 못 누르는 일이 없게 한다.
 */
export function Toast({ t, onDone }: { t: ToastData; onDone: () => void }) {
  const [hold, setHold] = useState(false);
  const left = useRef(t.ms ?? 5000);
  useEffect(() => { left.current = t.ms ?? 5000; }, [t.id, t.ms]);
  useEffect(() => {
    if (hold) return;
    const start = Date.now();
    const id = window.setTimeout(onDone, left.current);
    return () => { window.clearTimeout(id); left.current = Math.max(1500, left.current - (Date.now() - start)); };
  }, [t.id, hold, onDone]);
  return (
    <div className="toast" role="status"
      onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHold(false); }}>
      <span className="toast-text">{t.text}</span>
      {t.action && <button className="toast-btn" onClick={() => { t.action!.run(); onDone(); }}>{t.action.label}</button>}
      {t.undo && <button className="toast-btn" onClick={() => { t.undo!(); onDone(); }}>되돌리기</button>}
    </div>
  );
}
