import { useRef } from 'react';
import type React from 'react';

/**
 * 길게 누르기: pointerdown 후 500ms. 10px 넘게 움직이면 취소.
 * onTap은 짧게 눌렀을 때(또는 키보드 Enter/Space) 부른다.
 */
export function useLongPress(onLong: () => void, onTap?: () => void, ms = 500) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const clear = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return {
    onPointerDown(e: React.PointerEvent) {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        timer.current = null;
        onLong();
      }, ms);
    },
    onPointerMove(e: React.PointerEvent) {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) { clear(); start.current = null; }
    },
    onPointerUp: clear,
    onPointerCancel() { clear(); start.current = null; },
    onPointerLeave: clear,
    onContextMenu(e: React.MouseEvent) { e.preventDefault(); },
    onClick(e: React.MouseEvent) {
      // 길게 눌러 시트를 연 뒤 따라오는 click은 무시한다
      if (fired.current) { fired.current = false; e.preventDefault(); return; }
      // 손가락이 움직여 취소된 경우(스크롤)도 무시
      if (e.detail !== 0 && start.current == null) return;
      start.current = null;
      onTap?.();
    }
  };
}
