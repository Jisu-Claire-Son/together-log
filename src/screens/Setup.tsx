import { useState } from 'react';
import { getStore } from '../lib/store';
import { familyOf } from '../lib/josa';
import { RolePicker } from '../components/RolePicker';
import { InviteCard } from '../components/InviteCard';

export function Setup({ onDone }: { onDone: () => void }) {
  const store = getStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [baby, setBaby] = useState('');
  const [birth, setBirth] = useState('');
  const [role, setRole] = useState('엄마');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [familyId, setFamilyId] = useState('');

  const create = async () => {
    setBusy(true); setErr('');
    try {
      const id = await store.backend.createFamily(baby.trim(), birth || null, role.trim());
      setFamilyId(id);
      setStep(2);
    } catch {
      setErr(navigator.onLine ? '가족을 만들지 못했어요. 다시 시도해 주세요.' : '인터넷이 연결되면 가족을 만들 수 있어요.');
    } finally { setBusy(false); }
  };

  return (
    <main className="page" style={{ padding: 'calc(2.5rem + var(--safe-t)) 1.5rem 2rem', gap: '1.25rem' }}>
      <span className="small sub">{step === 1 ? '1/2 · 가족 만들기' : '2/2 · 초대'}</span>
      {step === 1 ? (
        <>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.4 }}>아기와 나를 알려 주세요</h1>
          <div className="field">
            <label htmlFor="baby" className="label">아기 이름 (애칭도 괜찮아요)</label>
            <input id="baby" className="input" maxLength={40} value={baby} onChange={(e) => setBaby(e.target.value)} placeholder="예: 하율" />
          </div>
          <div className="field">
            <label htmlFor="birth" className="label">태어난 날</label>
            <input id="birth" className="input" type="date" value={birth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setBirth(e.target.value)} aria-describedby="birth-help" />
            <span id="birth-help" className="small sub">월령 표시에만 써요.</span>
          </div>
          <RolePicker value={role} onChange={setRole} />
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn btn-primary" style={{ marginTop: 'auto' }} disabled={!baby.trim() || !role.trim() || busy} onClick={create}>가족 만들기</button>
        </>
      ) : (
        <>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.4 }}>함께 기록할 사람을 초대해요</h1>
          <p className="sub" style={{ fontSize: '.9375rem', lineHeight: 1.6 }}>링크를 받은 사람은 이메일만 넣으면 {familyOf(baby.trim())} 가족에 들어와요. 인원 제한은 없어요.</p>
          <InviteCard familyId={familyId} babyName={baby.trim()} />
          <p className="small sub" style={{ lineHeight: 1.6 }}>공유하기는 폰의 공유 창(카카오톡, 문자 등)을 열어요. 초대는 나중에 가족 탭에서도 할 수 있어요.</p>
          <button className="btn btn-dark" style={{ marginTop: 'auto' }} onClick={onDone}>기록 시작하기</button>
        </>
      )}
    </main>
  );
}
