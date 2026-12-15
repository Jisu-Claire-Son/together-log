import { useEffect, useRef, type ReactNode } from 'react';

/**
 * 아래에서 올라오는 시트. 배경을 누르거나, 손잡이 쪽을 아래로 끌거나, Esc로 닫힌다(저장 안 함).
 */
export function Sheet({ title, onClose, children, labelId = 'sheet-title' }: { title: ReactNode; onClose: () => void; children: ReactNode; labelId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  // 길게 눌러 연 직후 손을 떼며 생기는 click이 배경을 눌러 닫지 않도록, 배경에서 시작한 누름만 인정한다
  const downOnScrim = useRef(false);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose]);

  const down = (e: React.PointerEvent) => {
    if ((ref.current?.scrollTop ?? 0) > 0) return;
    drag.current = { y: e.clientY, dy: 0 };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !ref.current) return;
    d.dy = Math.max(0, e.clientY - d.y);
    ref.current.style.transform = `translateY(${d.dy}px)`;
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!ref.current) return;
    ref.current.style.transform = '';
    if (d && d.dy > 90) onClose();
  };

  return (
    <div className="scrim"
      onPointerDown={(e) => { downOnScrim.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && downOnScrim.current) onClose(); downOnScrim.current = false; }}>
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby={labelId} tabIndex={-1}>
        <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', touchAction: 'none' }}>
          <span className="handle" aria-hidden="true" />
          {typeof title === 'string' ? <h1 id={labelId} className="sheet-title">{title}</h1> : title}
        </div>
        {children}
      </div>
    </div>
  );
}
