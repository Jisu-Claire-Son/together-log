// 3-1 오늘 타임라인: 날짜 이동, 합계, 밤잠 기준, 종류 필터, 길게 눌러 편집
import { useEffect, useMemo, useRef, useState } from 'react';
import { getStore, useStore } from '../lib/store';
import type { Kind, Rec } from '../lib/types';
import { KIND_LABEL, SITE_LABEL, addDays, atTime, dateLabel, duration, hhmm, recLabel, sameDay, startOfDay } from '../lib/format';
import { josa } from '../lib/josa';
import { ChevronLeft, ChevronRight, EditIcon, KindIcon, TrashIcon } from '../components/Icons';
import { EditSheet } from '../components/EditSheet';
import { useToast } from '../App';

type Filter = 'all' | Kind;
const FILTERS: Filter[] = ['all', 'feed', 'food', 'meal', 'sleep', 'diaper', 'med', 'temp'];

interface Row { rec: Rec; time: string; sortKey: number; label: string; detail: string; live: boolean }

export function Timeline() {
  const store = getStore();
  const toast = useToast();
  const family = useStore((s) => s.family)!;
  const records = useStore((s) => s.records);
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<{ rec: Rec; del?: boolean } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => { store.ensureDay(day); }, [day, store]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(t);
  }, []);

  const isToday = sameDay(day, now);
  const dayEnd = addDays(day, 1);
  const name = (id: string) => store.memberName(id);

  const { rows, sums } = useMemo(() => {
    const live = Object.values(records).filter((r) => !r.deleted_at);
    const inDay = (iso: string) => { const t = Date.parse(iso); return t >= day.getTime() && t < dayEnd.getTime(); };
    const rows: Row[] = [];
    for (const r of live) {
      if (r.kind === 'sleep') {
        const running = !r.end_at;
        if (running ? !isToday : !inDay(r.end_at!)) continue;
        const startedToday = inDay(r.at);
        const show = running || startedToday ? r.at : r.end_at!;
        let detail = '';
        if (running) detail = `진행 중 · ${josa(name(r.created_by), '이', '가')} 시작`;
        else detail = `${startedToday ? '' : '어제 '}${hhmm(r.at)}–${hhmm(r.end_at!)}`;
        const label = running ? `수면 중 · ${duration((now.getTime() - Date.parse(r.at)) / 60000)}째` : recLabel(r, family);
        rows.push({ rec: r, time: hhmm(show), sortKey: running ? Infinity : Date.parse(show), label, detail, live: running });
        continue;
      }
      if (!inDay(r.at)) continue;
      const bits: string[] = [];
      if (r.kind === 'feed' && r.left_ml) bits.push(`${r.left_ml}ml 남김`);
      if (r.kind === 'temp' && r.temp_site) bits.push(SITE_LABEL[r.temp_site]);
      const meal = r.kind === 'food' || r.kind === 'meal';
      if (r.memo && (!meal || r.ingredients?.length)) bits.push(r.memo.split('\n')[0]);
      rows.push({ rec: r, time: hhmm(r.at), sortKey: Date.parse(r.at), label: recLabel(r, family), detail: bits.join(' · '), live: false });
    }
    for (const row of rows) {
      const r = row.rec;
      if (r.updated_by !== r.created_by) row.detail = [row.detail, `${josa(name(r.updated_by), '이', '가')} 고침`].filter(Boolean).join(' · ');
    }
    rows.sort((a, b) => b.sortKey - a.sortKey);

    // 합계: 분유·기저귀는 이 날짜, 잔 시간은 밤잠 기준(전날 밤 시작 ~ 이날 밤 시작)
    const feeds = rows.filter((x) => x.rec.kind === 'feed');
    const diapers = rows.filter((x) => x.rec.kind === 'diaper');
    const meals = rows.filter((x) => x.rec.kind === 'food' || x.rec.kind === 'meal');
    const wFrom = atTime(addDays(day, -1), family.night_start).getTime();
    const wTo = Math.min(atTime(day, family.night_start).getTime(), now.getTime());
    let sleepMin = 0;
    for (const r of live) {
      if (r.kind !== 'sleep') continue;
      const s = Math.max(Date.parse(r.at), wFrom);
      const e = Math.min(r.end_at ? Date.parse(r.end_at) : now.getTime(), wTo);
      if (e > s) sleepMin += (e - s) / 60000;
    }
    return {
      rows,
      sums: {
        feed: feeds.length ? `${feeds.length}회 · ${feeds.reduce((n, x) => n + (x.rec.amount_ml ?? 0), 0)}ml` : '0회',
        meal: meals.length ? `${meals.length}회 · ${meals.reduce((n, x) => n + (x.rec.amount_g ?? 0), 0)}g` : '0회',
        sleep: duration(sleepMin),
        diaper: `${diapers.length}회`
      }
    };
  }, [records, day, dayEnd, isToday, now, family, store]);

  const shown = filter === 'all' ? rows : rows.filter((r) => r.rec.kind === filter);

  const deleted = (r: Rec) => toast({ text: `${hhmm(r.at)} ${recLabel(r, family)} 기록을 지웠어요`, ms: 10000, undo: () => store.restore(r.id) });

  return (
    <main className="page">
      <div className="daynav">
        <button className="icon-btn" aria-label="이전 날" onClick={() => setDay(addDays(day, -1))}><ChevronLeft /></button>
        <h1 style={{ fontSize: '1.125rem', fontWeight: 700 }}>{isToday ? '오늘 · ' : ''}{dateLabel(day)}</h1>
        <button className="icon-btn" aria-label="다음 날" disabled={isToday} onClick={() => setDay(addDays(day, 1))}><ChevronRight /></button>
      </div>

      <dl className="sums">
        {([['feed', '분유', sums.feed], ['food', '이유식·유아식', sums.meal], ['sleep', '잔 시간', sums.sleep], ['diaper', '기저귀', sums.diaper]] as const).map(([k, l, v]) => (
          <div key={k} className={`sum k-${k}`}><dt className="tiny">{l}</dt><dd className="sum-v num">{v}</dd></div>
        ))}
      </dl>
      <div className="pad" style={{ marginTop: '.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem' }}>
        <span className="tiny sub">밤잠 기준 {family.night_start}–{family.night_end} · 진행 중 수면 포함</span>
        <a className="link" style={{ fontSize: '.8125rem' }} href="#/family/night">기준 바꾸기</a>
      </div>

      <div role="group" aria-label="기록 종류" className="filters">
        {FILTERS.map((f) => (
          <button key={f} className="filter" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? '전체' : KIND_LABEL[f]}</button>
        ))}
      </div>

      {shown.length > 0 ? (
        <>
          <ol className="pad" style={{ listStyle: 'none', margin: '.25rem 0 0', display: 'flex', flexDirection: 'column' }}>
            {shown.map((row) => (
              <SwipeRow key={row.rec.id} row={row} who={name(row.rec.created_by)}
                open={openId === row.rec.id} setOpen={(v) => setOpenId(v ? row.rec.id : null)}
                onEdit={() => setEditing({ rec: row.rec })} onDelete={() => setEditing({ rec: row.rec, del: true })} />
            ))}
          </ol>
          <p id="swipe-hint" className="tiny sub" style={{ textAlign: 'center', marginTop: '.75rem' }}>기록을 왼쪽으로 밀거나 길게 누르면 고치거나 지울 수 있어요<span className="sr-only">. 키보드는 Enter로 고쳐요</span></p>
        </>
      ) : (
        <div className="pad" style={{ marginTop: '1.5rem' }}>
          <div style={{ padding: '1.5rem', borderRadius: '1rem', border: '1px dashed var(--handle)', display: 'flex', flexDirection: 'column', gap: '.75rem', alignItems: 'flex-start' }}>
            <p style={{ fontSize: '1rem', fontWeight: 700 }}>{filter === 'all' ? '이 날은 기록이 없어요' : `이 날은 ${KIND_LABEL[filter]} 기록이 없어요`}</p>
            <p className="sub" style={{ fontSize: '.875rem', lineHeight: 1.6 }}>홈에서 타일을 누르면 여기 시간 순서로 쌓여요. 지난 시간에 한 일은 홈 타일을 길게 눌러 시간을 바꿔 남길 수 있어요.</p>
            <a className="btn btn-primary" style={{ minHeight: '2.75rem', fontSize: '.9375rem', borderRadius: '.75rem' }} href="#/">홈으로</a>
          </div>
        </div>
      )}

      {editing && <EditSheet rec={store.getState().records[editing.rec.id] ?? editing.rec} startConfirm={editing.del} onClose={() => setEditing(null)} onDeleted={deleted} />}
    </main>
  );
}

/**
 * 기록 행. 왼쪽으로 밀면 수정·삭제가 나온다. 가볍게 누르면 아무 일도 없고(열려 있으면 닫힘),
 * 길게 누르기(0.5초)나 키보드 Enter/Space는 바로 편집을 연다.
 */
function SwipeRow({ row, who, open, setOpen, onEdit, onDelete }: {
  row: Row; who: string; open: boolean; setOpen: (v: boolean) => void; onEdit: () => void; onDelete: () => void;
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
      <button ref={rec} className={'rec' + (row.live ? ' live' : '')}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()} onClick={click}
        aria-describedby="swipe-hint">
        <span className="rec-badge" aria-hidden="true" style={{ background: `var(--k-${row.rec.kind})`, color: `var(--k-${row.rec.kind}-i)` }}><KindIcon kind={row.rec.kind} size={18} /></span>
        <span className="rec-time num">{row.time}<span className="sr-only"> </span></span>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{ fontSize: '.9375rem', fontWeight: row.live ? 700 : 400 }}>{row.label}</span>
          {row.detail && <span className="tiny" style={{ color: row.live ? `var(--k-sleep-i)` : 'var(--sub)' }}>{row.detail}</span>}
        </span>
        <span className="tiny sub" style={{ flex: 'none' }}><span className="sr-only">, </span>{who}</span>
      </button>
    </li>
  );
}
