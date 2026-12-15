// 3-1 오늘 타임라인: 날짜 이동, 합계, 밤잠 기준, 종류 필터, 길게 눌러 편집
import { useEffect, useMemo, useState } from 'react';
import { getStore, useStore } from '../lib/store';
import type { Kind, Rec } from '../lib/types';
import { KIND_DOT, KIND_LABEL, SITE_LABEL, addDays, atTime, dateLabel, duration, hhmm, recLabel, sameDay, startOfDay } from '../lib/format';
import { josa } from '../lib/josa';
import { useLongPress } from '../lib/longPress';
import { ChevronLeft, ChevronRight } from '../components/Icons';
import { EditSheet } from '../components/EditSheet';
import { useToast } from '../App';

type Filter = 'all' | Kind;
const FILTERS: Filter[] = ['all', 'feed', 'food', 'sleep', 'diaper', 'med', 'temp'];

interface Row { rec: Rec; time: string; sortKey: number; label: string; detail: string; live: boolean }

export function Timeline() {
  const store = getStore();
  const toast = useToast();
  const family = useStore((s) => s.family)!;
  const records = useStore((s) => s.records);
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Rec | null>(null);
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
      if (r.memo && r.kind !== 'food') bits.push(r.memo.split('\n')[0]);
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

      <div className="sums">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.125rem' }}><span className="tiny sub">분유</span><span className="sum-v num">{sums.feed}</span></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.125rem' }}><span className="tiny sub">잔 시간</span><span className="sum-v num">{sums.sleep}</span></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.125rem' }}><span className="tiny sub">기저귀</span><span className="sum-v num">{sums.diaper}</span></div>
      </div>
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
          <ol className="pad" style={{ listStyle: 'none', margin: 0, display: 'flex', flexDirection: 'column' }}>
            {shown.map((row) => <RecRow key={row.rec.id} row={row} who={name(row.rec.created_by)} onOpen={() => setEditing(row.rec)} />)}
          </ol>
          <p className="tiny sub" style={{ textAlign: 'center', marginTop: '.75rem' }}>기록을 길게 누르면 고치거나 지울 수 있어요</p>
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

      {editing && <EditSheet rec={store.getState().records[editing.id] ?? editing} onClose={() => setEditing(null)} onDeleted={deleted} />}
    </main>
  );
}

function RecRow({ row, who, onOpen }: { row: Row; who: string; onOpen: () => void }) {
  // 가볍게 누르면 아무 일도 없다. 길게 누르기 또는 키보드 Enter/Space만 편집을 연다.
  const lp = useLongPress(onOpen);
  const onClick = (e: React.MouseEvent) => { if (e.detail === 0) onOpen(); else lp.onClick(e); };
  return (
    <li>
      <button className={'rec' + (row.live ? ' live' : '')} {...lp} onClick={onClick} aria-label={`${row.time} ${row.label}${row.detail ? ', ' + row.detail : ''}, ${who} 기록. 길게 눌러 수정`}>
        <span className="rec-time num">{row.time}</span>
        <span aria-hidden="true" className="dot" style={{ background: KIND_DOT[row.rec.kind] }} />
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{ fontSize: '.9375rem', fontWeight: row.live ? 700 : 400 }}>{row.label}</span>
          {row.detail && <span className="tiny" style={{ color: row.live ? 'var(--accent-soft-ink)' : 'var(--sub)' }}>{row.detail}</span>}
        </span>
        <span className="tiny sub" style={{ flex: 'none' }}>{who}</span>
      </button>
    </li>
  );
}
