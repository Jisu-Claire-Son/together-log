// 기록 행(타임라인·홈 최근 기록 공용). 왼쪽으로 밀면 수정·삭제
import { useEffect, useRef } from 'react';
import type { Rec } from '../lib/types';
import { EditIcon, KindIcon, TrashIcon } from './Icons';

/**
 * 기록 행. 왼쪽으로 밀면 수정·삭제가 나온다. 가볍게 누르면 아무 일도 없고(열려 있으면 닫힘),
 * 길게 누르기(0.5초)나 키보드 Enter/Space는 바로 편집을 연다.
 */
export function SwipeRow({ rec: r, time, label, detail, live = false, who, hintId, open, setOpen, onEdit, onDelete }: {
  rec: Rec; time: string; label: string; detail?: string; live?: boolean; who: string; hintId: string;
  open: boolean; setOpen: (v: boolean) => void; onEdit: () => void; onDelete: () => void;
}) {
  const wrap = useRef<HTMLLIElement>(null);
  const rec = useRef<HTMLButtonElement>(null);
  const acts = useRef<HTMLDivElement>(null);
  const g = useRef<{ x: number; y: number; mode: 'wait' | 'drag' | 'off'; off: number; long: number | null; fired: boolean } | null>(null);
  const width = () => acts.current?.offsetWidth ?? 144;

  useEffect(() => { if (rec.current) rec.current.style.transform = open ? `translateX(${-width()}px)` : ''; }, [open]);

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const st = { x: e.clientX, y: e.clientY, mode: 'wait' as const, off: open ? -width() : 0, long: null as number | null, fired: false };
    st.long = window.setTimeout(() => { st.fired = true; st.mode = 'off' as never; onEdit(); }, 500);
    g.current = st;
  };
  const move = (e: React.PointerEvent) => {
    const st = g.current;
    if (!st || st.mode === 'off') return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (st.mode === 'wait') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (st.long != null) { window.clearTimeout(st.long); st.long = null; }
      if (Math.abs(dy) > Math.abs(dx)) { st.mode = 'off'; return; } // 세로 스크롤
      st.mode = 'drag';
      rec.current?.setPointerCapture(e.pointerId);
      wrap.current?.classList.add('dragging');
    }
    const x = Math.max(-width() - 24, Math.min(0, st.off + dx));
    if (rec.current) rec.current.style.transform = `translateX(${x}px)`;
  };
  const up = (e: React.PointerEvent) => {
    const st = g.current;
    if (!st) return;
    if (st.long != null) window.clearTimeout(st.long);
    wrap.current?.classList.remove('dragging');
    if (st.mode === 'drag') {
      const x = st.off + (e.clientX - st.x);
      const next = x < -width() / 2.5;
      if (rec.current) rec.current.style.transform = next ? `translateX(${-width()}px)` : '';
      setOpen(next);
    }
  };
  const click = (e: React.MouseEvent) => {
    const st = g.current;
    g.current = null;
    if (e.detail === 0) { onEdit(); return; }       // 키보드
    if (st && (st.mode === 'drag' || st.fired)) return;
    if (open) setOpen(false);
  };

  return (
    <li ref={wrap} className={'swipe' + (open ? ' open' : '')}>
      <div ref={acts} className="swipe-actions" aria-hidden={!open}>
        <button className="swipe-edit" tabIndex={open ? 0 : -1} onClick={() => { setOpen(false); onEdit(); }}><EditIcon />수정</button>
        <button className="swipe-del" tabIndex={open ? 0 : -1} onClick={() => { setOpen(false); onDelete(); }}><TrashIcon />삭제</button>
      </div>
      <button ref={rec} className={'rec' + (live ? ' live' : '')}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()} onClick={click}
        aria-describedby={hintId}>
        <span className="rec-badge" aria-hidden="true" style={{ background: `var(--k-${r.kind})`, color: `var(--k-${r.kind}-i)` }}><KindIcon kind={r.kind} size={18} /></span>
        <span className="rec-time num">{time}<span className="sr-only"> </span></span>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{ fontSize: '.9375rem', fontWeight: live ? 700 : 400 }}>{label}</span>
          {detail && <span className="tiny" style={{ color: live ? `var(--k-sleep-i)` : 'var(--sub)' }}>{detail}</span>}
        </span>
        <span className="tiny sub" style={{ flex: 'none' }}><span className="sr-only">, </span>{who}</span>
      </button>
    </li>
  );
}
