// 2-1 홈(원탭 기록) / 2-4 밤 모드(같은 화면, 테마만 다름)
import { useEffect, useMemo, useState } from 'react';
import { getStore, useStore } from '../lib/store';
import type { Kind, Rec } from '../lib/types';
import { DIAPER_LABEL, KIND_LABEL, ago, babyAge, clock, dateLabel, hhmm, recLabel, sameDay, toastText } from '../lib/format';
import { josa } from '../lib/josa';
import { useLongPress } from '../lib/longPress';
import { KindIcon } from '../components/Icons';
import { RecordSheet } from '../components/RecordSheet';
import { EditSheet } from '../components/EditSheet';
import { SwipeRow } from '../components/SwipeRow';
import { useTheme, useToast } from '../App';

// 수면은 넓은 타일로 맨 위, 나머지는 두 줄씩
const KINDS: Kind[] = ['sleep', 'feed', 'food', 'meal', 'diaper', 'med', 'temp'];

export function Home() {
  const store = getStore();
  const toast = useToast();
  const { night } = useTheme();
  const family = useStore((s) => s.family)!;
  const records = useStore((s) => s.records);
  const session = useStore((s) => s.session)!;
  const online = useStore((s) => s.online);
  const live = useStore((s) => s.live);
  const presence = useStore((s) => s.presence);
  const pending = useStore((s) => s.pending);
  const [now, setNow] = useState(() => new Date());
  const [sheet, setSheet] = useState<{ kind: Kind; rec?: Rec } | null>(null);
  const [editing, setEditing] = useState<{ rec: Rec; del?: boolean } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const list = useMemo(() => Object.values(records).filter((r) => !r.deleted_at).sort((a, b) => b.at.localeCompare(a.at)), [records]);
  const last = (k: Kind) => list.find((r) => r.kind === k && (k !== 'sleep' || r.end_at));
  const todayOf = (k: Kind) => list.filter((r) => r.kind === k && sameDay(new Date(r.at), now));
  const running = list.find((r) => r.kind === 'sleep' && !r.end_at) ?? null;
  const name = (id: string) => store.memberName(id);

  const saved = (r: Rec, isNew: boolean) => {
    if (!isNew) { toast({ text: toastText(r) }); return; }
    toast({
      text: toastText(r),
      action: r.kind === 'feed' ? { label: '양 바꾸기', run: () => setSheet({ kind: 'feed', rec: store.getState().records[r.id] }) } : undefined,
      undo: () => store.remove(r.id)
    });
  };

  const deleted = (r: Rec) => toast({ text: `${hhmm(r.at)} ${recLabel(r, family)} 기록을 지웠어요`, ms: 10000, undo: () => store.restore(r.id) });

  const toggleSleep = () => {
    const cur = store.running();
    if (cur) {
      const ended = store.update(cur.id, { end_at: new Date().toISOString() })!;
      toast({ text: toastText(ended), undo: () => store.update(cur.id, { end_at: null }) });
    } else {
      const r = store.add('sleep');
      toast({ text: toastText(r), undo: () => store.remove(r.id) });
    }
  };

  const tap = (k: Kind) => {
    switch (k) {
      case 'feed': return saved(store.add('feed', { amount_ml: family.feed_default_ml }), true);
      case 'food': case 'meal': return setSheet({ kind: k }); // 재료를 골라야 해서 시트로
      case 'diaper': return saved(store.add('diaper', { diaper: 'pee' }), true);
      case 'med':
        if (!family.med_default) return setSheet({ kind: 'med' });
        return saved(store.add('med', { med_name: family.med_default }), true);
      case 'sleep': return toggleSleep();
      case 'temp': return setSheet({ kind: 'temp' });
    }
  };

  const sub = (k: Kind): string => {
    if (k === 'sleep') return running ? '누르면 깬 시간 기록' : '누르면 수면 시작';
    if (k === 'med' && !family.med_default) return '약 이름을 처음 한 번 입력';
    if (k === 'med') return `${family.med_default} · 오늘 ${todayOf('med').length}회`;
    const r = last(k);
    if (!r) return k === 'food' || k === 'meal' ? '누르면 양·재료 기록' : '아직 기록 없음';
    if (k === 'food' || k === 'meal') return `${r.amount_g != null ? r.amount_g + 'g · ' : ''}${ago(r.at, now)}${r.ingredients?.length ? ' · ' + r.ingredients.join(', ') : ''}`;
    if (k === 'feed') return `${r.amount_ml}ml · ${ago(r.at, now)}`;
    if (k === 'diaper') return `${DIAPER_LABEL[r.diaper ?? 'pee']} · ${ago(r.at, now)}`;
    if (k === 'temp') return `${r.temp_c?.toFixed(1)}℃ · ${ago(r.at, now)}`;
    return ago(r.at, now);
  };

  const others = presence.filter((id) => id !== session.userId).map(name);
  const demo = store.backend.mode === 'demo';
  const sync = !online
    ? { dot: 'var(--offline)', text: '오프라인' }
    : demo ? { dot: 'var(--disabled)', text: '체험 모드' }
    : !live ? { dot: 'var(--disabled)', text: '연결 중' }
    : { dot: 'var(--ok)', text: others.length ? `실시간 · ${others.join(', ')} 접속 중` : '실시간 연결됨' };

  const recent = list.slice(0, 2);
  const age = babyAge(family.baby_birth, now);

  return (
    <main className="page">
      <div className="top">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.125rem', minWidth: 0 }}>
          <h1 style={{ fontSize: '1.75rem', lineHeight: 1.2 }}>{family.baby_name}</h1>
          <span className="small sub">{age ? age + ' · ' : ''}{dateLabel(now)}{night ? ' ' + hhmm(now) : ''}</span>
        </div>
        <div className="sync" role="status"><span className="dot" style={{ background: sync.dot }} />{sync.text}</div>
      </div>

      {!online && (
        <div role="status" className="warn" style={{ margin: '.5rem 1.25rem 0' }}>
          인터넷이 끊겼어요. 기록은 이 폰에 저장되고, 연결되면 가족에게 보내요.{pending > 0 && ` 보내지 않은 기록 ${pending}건`}
        </div>
      )}

      {running && (
        <div className="timer">
          <svg className="timer-sky" aria-hidden="true" viewBox="0 0 350 100" preserveAspectRatio="xMaxYMid slice" fill="currentColor">
            <circle cx="214" cy="18" r="1.6" opacity=".7" /><circle cx="238" cy="70" r="1.2" opacity=".5" /><circle cx="160" cy="84" r="1.4" opacity=".45" />
            <circle cx="186" cy="40" r="1" opacity=".6" /><circle cx="128" cy="14" r="1.1" opacity=".5" />
            <path d="M200 52l1.6 3.6 3.6 1.6-3.6 1.6-1.6 3.6-1.6-3.6-3.6-1.6 3.6-1.6z" opacity=".85" />
            <path d="M142 46l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2z" opacity=".6" />
          </svg>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.125rem' }}>
            <span className="small">수면 중 · {running.created_by === session.userId ? '내가' : josa(name(running.created_by), '이', '가')} {hhmm(running.at)}에 시작</span>
            <span className="timer-clock num" role="timer" aria-label={`잔 시간 ${clock((now.getTime() - Date.parse(running.at)) / 1000)}`}>{clock((now.getTime() - Date.parse(running.at)) / 1000)}</span>
          </div>
          <button className="timer-btn" onClick={toggleSleep}>깼어요</button>
        </div>
      )}

      <div className="tiles">
        {KINDS.map((k) => { const t = sub(k); return <Tile key={k} kind={k} on={k === 'sleep' && !!running} sub={t} faded={t === '아직 기록 없음' || t === '누르면 양·재료 기록'} onTap={() => tap(k)} wide={k === 'sleep'} onLong={() => setSheet({ kind: k })} />; })}
      </div>
      <p id="tile-hint" className="pad small sub" style={{ marginTop: '.625rem' }}>한 번 누르면 바로 기록돼요. 이유식·유아식·체온은 양을 고르는 창이 열려요. 길게 누르면 양과 시간을 바꿔요.</p>

      <div className="pad" style={{ marginTop: '.875rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ fontSize: '1.0625rem' }}>최근 기록</h2>
        <a className="link" href="#/timeline">오늘 전체 보기</a>
      </div>
      {recent.length > 0 ? (
        <>
          <ol className="pad" style={{ listStyle: 'none', margin: 0, display: 'flex', flexDirection: 'column' }}>
            {recent.map((r) => {
              const runningSleep = r.kind === 'sleep' && !r.end_at;
              const fixed = r.updated_by !== r.created_by ? `${josa(name(r.updated_by), '이', '가')} 고침` : '';
              return (
                <SwipeRow key={r.id} rec={r} time={hhmm(r.end_at ?? r.at)} live={runningSleep}
                  label={runningSleep ? '수면 중' : recLabel(r, family)} detail={fixed}
                  who={name(r.created_by)} hintId="home-swipe-hint"
                  open={openId === r.id} setOpen={(v) => setOpenId(v ? r.id : null)}
                  onEdit={() => setEditing({ rec: r })} onDelete={() => setEditing({ rec: r, del: true })} />
              );
            })}
          </ol>
          <p id="home-swipe-hint" className="tiny sub" style={{ textAlign: 'center', marginTop: '.5rem' }}>왼쪽으로 밀거나 길게 누르면 고치거나 지울 수 있어요<span className="sr-only">. 키보드는 Enter로 고쳐요</span></p>
        </>
      ) : (
        <p className="empty" style={{ margin: '.25rem 1.25rem 0' }}>아직 기록이 없어요. 위 타일을 한 번 누르면 첫 기록이 남고, 가족 모두에게 바로 보여요.</p>
      )}

      {editing && <EditSheet rec={store.getState().records[editing.rec.id] ?? editing.rec} startConfirm={editing.del} onClose={() => setEditing(null)} onDeleted={deleted} />}
      {sheet && <RecordSheet kind={sheet.kind} rec={sheet.rec} onClose={() => setSheet(null)} onSaved={saved} />}
    </main>
  );
}

function Tile({ kind, on, sub, faded, wide, onTap, onLong }: { kind: Kind; on: boolean; sub: string; faded: boolean; wide?: boolean; onTap: () => void; onLong: () => void }) {
  const lp = useLongPress(onLong, onTap);
  const label = kind === 'sleep' && on ? '자는 중' : KIND_LABEL[kind];
  return (
    <button className={`tile k-${kind}` + (on ? ' on' : '') + (wide ? ' wide' : '')} {...lp} aria-describedby="tile-hint">
      <span className="tile-name"><span className="badge"><KindIcon kind={kind} size={22} /></span>{label}</span>
      <span className={'tile-sub' + (faded ? ' none' : '')}>{sub}</span>
    </button>
  );
}
