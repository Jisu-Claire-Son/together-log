// 3-3 가족 설정: 구성원, 초대, 가족 공통 기준, 이 폰 설정, CSV
import { useEffect, useState } from 'react';
import { getStore, useStore } from '../lib/store';
import { ago, babyAge } from '../lib/format';
import { familyOf } from '../lib/josa';
import { toCsv, saveCsv } from '../lib/csv';
import { ChevronRight, PlusIcon } from '../components/Icons';
import { Sheet } from '../components/Sheet';
import { InviteCard } from '../components/InviteCard';
import { RolePicker } from '../components/RolePicker';
import { BirthPicker } from '../components/BirthPicker';
import { CloseIcon } from '../components/Icons';
import { useTheme, useToast } from '../App';

type Open = null | 'invite' | 'feed' | 'night' | 'med' | 'ing' | 'baby' | 'me';

export function Family({ arg }: { arg: string }) {
  const store = getStore();
  const toast = useToast();
  const { auto, setAuto } = useTheme();
  const family = useStore((s) => s.family)!;
  const members = useStore((s) => s.members);
  const presence = useStore((s) => s.presence);
  const session = useStore((s) => s.session)!;
  const records = useStore((s) => s.records);
  const [open, setOpen] = useState<Open>(arg === 'night' ? 'night' : null);
  const [csv, setCsv] = useState<'idle' | 'busy' | 'done'>('idle');

  useEffect(() => { if (arg === 'night') setOpen('night'); }, [arg]);
  useEffect(() => { store.reloadMembers().catch(() => {}); }, [store]);
  const close = () => { setOpen(null); if (arg) history.replaceState(null, '', '#/family'); };

  const exportCsv = async () => {
    setCsv('busy');
    let recs;
    try { recs = await store.backend.fetchAll(family.id); }
    catch { recs = Object.values(records).filter((r) => !r.deleted_at).sort((a, b) => a.at.localeCompare(b.at)); toast({ text: '오프라인이라 이 폰에 있는 기록만 담았어요' }); }
    const d = new Date();
    await saveCsv(toCsv(recs, members), `함께기록_${family.baby_name}_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.csv`);
    setCsv('done');
  };

  const rules = [
    { key: 'feed' as const, label: '분유 기본량', value: `${family.feed_default_ml}ml` },
    { key: 'night' as const, label: '밤잠 기준 시간', value: `${family.night_start}–${family.night_end}` },
    { key: 'med' as const, label: '자주 쓰는 약', value: family.med_default || '없음' },
    { key: 'ing' as const, label: '우리 집 재료', value: family.ingredients.length ? `${family.ingredients.length}개` : '없음' }
  ];

  return (
    <main className="page" style={{ padding: 'calc(1rem + var(--safe-t)) 1.25rem calc(var(--tab-h) + var(--safe-b) + 1.5rem)', gap: '.875rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ fontSize: '1.75rem', lineHeight: 1.2 }}>{familyOf(family.baby_name)} 가족</h1>
        <button className="link" onClick={() => setOpen('baby')}>아기 정보</button>
      </div>

      <section aria-labelledby="h-members" style={{ display: 'flex', flexDirection: 'column', gap: '.375rem' }}>
        <h2 id="h-members" className="section-h">함께 기록하는 사람 {members.length}명</h2>
        <div className="group">
          {members.map((m) => {
            const mine = m.user_id === session.userId;
            const on = mine || presence.includes(m.user_id);
            const inner = (
              <>
                <span className="avatar" aria-hidden="true" style={{ background: m.color }}>{m.display_name.slice(0, 1)}</span>
                <span style={{ flex: 1, fontSize: '.9375rem' }}>{m.display_name}{mine ? ' (나)' : ''}</span>
                <span className="tiny sub" style={{ display: 'flex', alignItems: 'center', gap: '.375rem' }}>
                  <span className="dot" style={{ background: on ? 'var(--ok)' : 'var(--disabled)', width: '.4375rem', height: '.4375rem' }} />
                  {on ? '접속 중' : ago(m.last_seen_at, new Date())}
                </span>
              </>
            );
            return mine
              ? <button key={m.user_id} className="set-row" style={{ gap: '.75rem' }} onClick={() => setOpen('me')}>{inner}<span className="sr-only">, 내 이름 바꾸기</span></button>
              : <div key={m.user_id} className="set-row" style={{ gap: '.75rem' }}>{inner}</div>;
          })}
          <button className="set-row" style={{ color: 'var(--accent-text)', fontWeight: 700 }} onClick={() => setOpen('invite')}><PlusIcon />초대 링크 보내기</button>
        </div>
      </section>

      <section aria-labelledby="h-rules" style={{ display: 'flex', flexDirection: 'column', gap: '.375rem' }}>
        <h2 id="h-rules" className="section-h">기록 기준 · 가족 모두 같이 적용</h2>
        <div className="group">
          {rules.map((r) => (
            <button key={r.key} className="set-row" onClick={() => setOpen(r.key)}>
              <span style={{ flex: 1, fontSize: '.9375rem' }}>{r.label}</span>
              <span className="sub" style={{ fontSize: '.9375rem' }}>{r.value}</span>
              <span className="sub" aria-hidden="true"><ChevronRight size={18} /></span>
            </button>
          ))}
        </div>
        <p className="tiny sub">바꾸면 그 뒤 기록부터 적용돼요. 지난 기록과 합계는 그대로예요.</p>
      </section>

      <section aria-labelledby="h-device" style={{ display: 'flex', flexDirection: 'column', gap: '.375rem' }}>
        <h2 id="h-device" className="section-h">이 폰에서만</h2>
        <div className="group">
          <button role="switch" aria-checked={auto} className="set-row" style={{ minHeight: '3.5rem', gap: '.75rem' }} onClick={() => setAuto(!auto)}>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: '.9375rem' }}>밤 모드 자동</span><span className="tiny sub">21:00–07:00 어두운 화면</span></span>
            <span aria-hidden="true" className="switch-track" style={{ background: auto ? 'var(--accent)' : 'var(--key)' }}><span className="switch-knob" style={{ left: auto ? '1.375rem' : '.125rem' }} /></span>
          </button>
          <button className="set-row" onClick={() => { if (confirm('이 폰에서 로그아웃할까요? 기록은 가족 모두에게 그대로 남아요.')) store.signOut(); }}>
            <span style={{ flex: 1, fontSize: '.9375rem' }}>로그아웃</span>
            <span className="tiny sub">{session.email}</span>
          </button>
        </div>
      </section>

      <section aria-labelledby="h-data" style={{ display: 'flex', flexDirection: 'column', gap: '.375rem' }}>
        <h2 id="h-data" className="section-h">데이터</h2>
        <div className="group">
          <button className="set-row" onClick={exportCsv} disabled={csv === 'busy'}>
            <span style={{ flex: 1, fontSize: '.9375rem' }}>CSV로 내보내기</span>
            <span className="small" role="status" style={{ color: csv === 'done' ? 'var(--ok)' : 'var(--sub)' }}>{csv === 'busy' ? '만드는 중…' : csv === 'done' ? '파일을 만들었어요' : '전체 기간'}</span>
          </button>
        </div>
        {store.backend.mode === 'demo' && <p className="tiny sub">체험 모드예요. 기록이 이 브라우저에만 저장되고 가족과 공유되지 않아요.</p>}
      </section>

      {open === 'invite' && (
        <Sheet title="함께 기록할 사람 초대" onClose={close}>
          <p className="sub" style={{ fontSize: '.9375rem', lineHeight: 1.6 }}>링크를 받은 사람은 이메일만 넣으면 {familyOf(family.baby_name)} 가족에 들어와요. 인원 제한은 없어요.</p>
          <InviteCard familyId={family.id} babyName={family.baby_name} />
          <button className="btn btn-ghost" onClick={close}>닫기</button>
        </Sheet>
      )}
      {open === 'feed' && <FeedDefaultSheet onClose={close} />}
      {open === 'night' && <NightSheet onClose={close} />}
      {open === 'med' && <MedSheet onClose={close} />}
      {open === 'ing' && <IngSheet onClose={close} />}
      {open === 'baby' && <BabySheet onClose={close} />}
      {open === 'me' && <MeSheet onClose={close} />}
    </main>
  );
}

function Actions({ onClose, onSave, disabled }: { onClose: () => void; onSave: () => void; disabled?: boolean }) {
  return (
    <div className="sheet-actions">
      <button className="btn btn-ghost" onClick={onClose}>닫기</button>
      <button className="btn btn-primary" disabled={disabled} onClick={onSave}>저장</button>
    </div>
  );
}

const SHARED_NOTE = <p className="small sub">가족 모두에게 같이 바뀌고, 이미 남긴 기록에는 적용되지 않아요.</p>;

function FeedDefaultSheet({ onClose }: { onClose: () => void }) {
  const store = getStore();
  const family = useStore((s) => s.family)!;
  const [v, setV] = useState(family.feed_default_ml);
  return (
    <Sheet title="분유 기본량" onClose={onClose}>
      <div className="stepper">
        <button className="step-btn" aria-label="10ml 줄이기" onClick={() => setV(Math.max(10, v - 10))}>−</button>
        <span className="big num" aria-live="polite">{v}<small>ml</small></span>
        <button className="step-btn" aria-label="10ml 늘리기" onClick={() => setV(Math.min(400, v + 10))}>+</button>
      </div>
      <p className="small sub">분유 타일을 한 번 누르면 이 양으로 기록돼요.</p>
      {SHARED_NOTE}
      <Actions onClose={onClose} onSave={async () => { if (await store.updateFamily({ feed_default_ml: v })) onClose(); }} />
    </Sheet>
  );
}

function NightSheet({ onClose }: { onClose: () => void }) {
  const store = getStore();
  const family = useStore((s) => s.family)!;
  const [s, setS] = useState(family.night_start);
  const [e, setE] = useState(family.night_end);
  return (
    <Sheet title="밤잠 기준 시간" onClose={onClose}>
      <p className="small sub" style={{ lineHeight: 1.6 }}>이 시간에 시작한 잠은 밤잠으로 표시돼요. 타임라인의 '잔 시간'은 전날 {s}부터 그날 {s} 전까지 잔 시간을 더해요.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.75rem' }}>
        <div className="field"><label htmlFor="ns" className="label">시작</label><input id="ns" className="input num" type="time" value={s} onChange={(x) => x.target.value && setS(x.target.value)} /></div>
        <div className="field"><label htmlFor="ne" className="label">끝</label><input id="ne" className="input num" type="time" value={e} onChange={(x) => x.target.value && setE(x.target.value)} /></div>
      </div>
      {SHARED_NOTE}
      <Actions onClose={onClose} disabled={s === e} onSave={async () => { if (await store.updateFamily({ night_start: s, night_end: e })) onClose(); }} />
    </Sheet>
  );
}

function MedSheet({ onClose }: { onClose: () => void }) {
  const store = getStore();
  const family = useStore((s) => s.family)!;
  const [v, setV] = useState(family.med_default);
  return (
    <Sheet title="자주 쓰는 약" onClose={onClose}>
      <div className="field">
        <label htmlFor="md" className="label">약 이름과 양</label>
        <input id="md" className="input" maxLength={40} placeholder="예: 해열제 5ml" value={v} onChange={(x) => setV(x.target.value)} />
        <span className="small sub">약 타일을 한 번 누르면 이 약으로 기록돼요. 비우면 누를 때마다 이름을 물어봐요.</span>
      </div>
      {SHARED_NOTE}
      <Actions onClose={onClose} onSave={async () => { if (await store.updateFamily({ med_default: v.trim() })) onClose(); }} />
    </Sheet>
  );
}

function IngSheet({ onClose }: { onClose: () => void }) {
  const store = getStore();
  const family = useStore((s) => s.family)!;
  const [msg, setMsg] = useState('');
  const remove = async (n: string) => {
    if (await store.updateFamily({ ingredients: family.ingredients.filter((x) => x !== n) })) setMsg(`${n} 재료를 뺐어요`);
  };
  return (
    <Sheet title="우리 집 재료" onClose={onClose}>
      <p className="small sub" style={{ lineHeight: 1.6 }}>이유식·유아식을 기록할 때 직접 추가한 재료예요. 빼도 이미 남긴 기록은 그대로예요.</p>
      {family.ingredients.length ? (
        <ul className="chips" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {family.ingredients.map((n) => (
            <li key={n}><button type="button" className="chip ing-del" aria-label={`${n} 빼기`} onClick={() => remove(n)}>{n}<CloseIcon /></button></li>
          ))}
        </ul>
      ) : <p className="empty">아직 추가한 재료가 없어요. 이유식을 기록할 때 '재료 직접 추가'로 넣을 수 있어요.</p>}
      <p className="sr-only" role="status">{msg}</p>
      {SHARED_NOTE}
      <button className="btn btn-ghost" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

function BabySheet({ onClose }: { onClose: () => void }) {
  const store = getStore();
  const family = useStore((s) => s.family)!;
  const [name, setName] = useState(family.baby_name);
  const [birth, setBirth] = useState(family.baby_birth ?? '');
  return (
    <Sheet title="아기 정보" onClose={onClose}>
      <div className="field"><label htmlFor="bn" className="label">아기 이름</label><input id="bn" className="input" maxLength={40} value={name} onChange={(x) => setName(x.target.value)} /></div>
      <div className="field">
        <BirthPicker value={birth} onChange={setBirth} describedBy="bb-help" />
        <span id="bb-help" className="small sub">{birth ? babyAge(birth, new Date()) + ' · ' : ''}월령 표시와 레시피 추천에 써요.</span>
      </div>
      <Actions onClose={onClose} disabled={!name.trim()} onSave={async () => { if (await store.updateFamily({ baby_name: name.trim(), baby_birth: birth || null })) onClose(); }} />
    </Sheet>
  );
}

function MeSheet({ onClose }: { onClose: () => void }) {
  const store = getStore();
  const family = useStore((s) => s.family)!;
  const me = useStore((s) => s.session)!;
  const [v, setV] = useState(store.memberName(me.userId));
  const save = async () => {
    try { await store.backend.updateMyName(family.id, v.trim()); await store.reloadMembers(); onClose(); }
    catch { store.notify('인터넷이 연결되면 바꿀 수 있어요'); }
  };
  return (
    <Sheet title="내 이름" onClose={onClose}>
      <RolePicker value={v} onChange={setV} />
      <Actions onClose={onClose} disabled={!v.trim()} onSave={save} />
    </Sheet>
  );
}
