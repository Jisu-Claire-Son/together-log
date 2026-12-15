import { useEffect } from 'react';

export interface ToastData {
  id: number;
  text: string;
  ms?: number;
  action?: { label: string; run: () => void };
  undo?: () => void;
}

/** 되돌리기 알림. ms(기본 5초) 뒤 사라진다. */
export function Toast({ t, onDone }: { t: ToastData; onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, t.ms ?? 5000);
    return () => window.clearTimeout(id);
  }, [t.id, t.ms, onDone]);
  return (
    <div className="toast" role="status">
      <span className="toast-text">{t.text}</span>
      {t.action && <button className="toast-btn" onClick={() => { t.action!.run(); onDone(); }}>{t.action.label}</button>}
      {t.undo && <button className="toast-btn" onClick={() => { t.undo!(); onDone(); }}>되돌리기</button>}
    </div>
  );
}
