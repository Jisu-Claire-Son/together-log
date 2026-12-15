import { useEffect, useState } from 'react';
import { getStore, JOIN_KEY, JOIN_NAME_KEY } from '../lib/store';
import { babyAge } from '../lib/format';
import { familyOf } from '../lib/josa';
import type { InviteInfo } from '../lib/types';
import { LogoMark } from '../components/Icons';
import { RolePicker } from '../components/RolePicker';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Start() {
  const store = getStore();
  const demo = store.backend.mode === 'demo';
  const code = localStorage.getItem(JOIN_KEY);
  const [invite, setInvite] = useState<InviteInfo | null | 'missing'>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState(localStorage.getItem(JOIN_NAME_KEY) || '아빠');
  const [touched, setTouched] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [otp, setOtp] = useState('');

  useEffect(() => {
    if (code) store.backend.inviteInfo(code).then((i) => setInvite(i ?? 'missing')).catch(() => setInvite('missing'));
  }, [code, store]);

  const invited = !!code && invite !== 'missing';
  const expired = invite !== null && invite !== 'missing' && invite.expired;
  const emailBad = !EMAIL_RE.test(email.trim());

  const send = async () => {
    setTouched(true);
    if (emailBad || (invited && !name.trim())) return;
    if (invited) localStorage.setItem(JOIN_NAME_KEY, name.trim());
    setBusy(true); setErr('');
    try {
      if (demo) { await store.backend.verifyCode(email.trim(), ''); return; }
      await store.backend.sendLoginLink(email.trim(), location.origin + '/');
      setSent(true);
    } catch {
      setErr(navigator.onLine ? '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.' : '인터넷 연결을 확인해 주세요.');
    } finally { setBusy(false); }
  };

  const verify = async () => {
    setBusy(true); setErr('');
    try { await store.backend.verifyCode(email.trim(), otp.trim()); }
    catch { setErr('코드가 맞지 않거나 시간이 지났어요. 다시 보내 주세요.'); }
    finally { setBusy(false); }
  };

  return (
    <main className="page" style={{ padding: 'calc(3.5rem + var(--safe-t)) 1.5rem 2rem', gap: '1.5rem' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '.625rem' }}>
        <span aria-hidden="true" style={{ width: '3rem', height: '3rem', borderRadius: '.875rem', background: 'var(--primary)', color: 'var(--on-primary)', boxShadow: '0 3px 0 var(--primary-pop)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><LogoMark /></span>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, lineHeight: 1.3 }}>함께 기록</h1>
        <p className="sub" style={{ fontSize: '1rem', lineHeight: 1.6 }}>가족이 같은 육아 기록을 실시간으로 봐요. 광고는 없어요.</p>
      </div>

      {code && invite === 'missing' && <p className="warn" role="status">초대 링크를 찾지 못했어요. 링크 주소가 맞는지 확인해 주세요.</p>}
      {expired && <p className="warn" role="status">초대 링크가 만료됐어요. 초대한 사람에게 새 링크를 부탁하세요.</p>}
      {invite && typeof invite === 'object' && !invite.expired && (
        <div className="card">
          <p style={{ fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.5 }}>{invite.inviter}님이 {familyOf(invite.babyName)} 가족에 초대했어요</p>
          <span className="small sub">함께하는 사람 {invite.memberCount}명 · 아기 {invite.babyName}{invite.babyBirth ? ` (${babyAge(invite.babyBirth, new Date())})` : ''}</span>
          <p className="small sub">참여하면 지금까지의 기록을 보고, 새 기록을 남길 수 있어요. 초대 링크는 7일 동안 쓸 수 있어요.</p>
        </div>
      )}

      {!sent ? (
        <>
          {invited && !expired && <RolePicker value={name} onChange={setName} />}
          <div className="field">
            <label htmlFor="email" className="label">이메일</label>
            <input id="email" className="input" type="email" inputMode="email" autoComplete="email" placeholder="name@example.com"
              value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => email && setTouched(true)}
              onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
              aria-invalid={touched && emailBad} aria-describedby="email-help" />
            {touched && emailBad
              ? <p id="email-help" className="error">이메일 주소를 확인해 주세요. 예: name@example.com</p>
              : <p id="email-help" className="small sub">{demo ? '체험 모드라 메일 없이 바로 들어가요. 기록은 이 브라우저에만 저장돼요.' : '비밀번호 없이, 메일로 받은 로그인 링크를 누르면 들어와요.'}</p>}
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn btn-primary" onClick={send} disabled={busy || expired}>
            {demo ? '체험 모드로 시작하기' : invited ? '이메일로 참여하기' : '로그인 링크 받기'}
          </button>
        </>
      ) : (
        <>
          <div className="card-info" role="status">
            <p style={{ fontSize: '1.0625rem', fontWeight: 700 }}>메일함을 확인해 주세요</p>
            <p style={{ fontSize: '.875rem', lineHeight: 1.6, color: 'var(--accent-soft-ink)' }}>{email}로 로그인 링크를 보냈어요. 이 폰에서 링크를 누르면 바로 이어져요. 5분 안에 안 오면 스팸함을 보거나 다시 보내 주세요.</p>
          </div>
          <div className="field">
            <label htmlFor="otp" className="label">홈 화면 앱에서는 메일의 6자리 코드를 넣어요</label>
            <div style={{ display: 'flex', gap: '.5rem' }}>
              <input id="otp" className="input num" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
              <button className="btn btn-primary" style={{ minHeight: '3.25rem', flex: 'none' }} disabled={otp.length !== 6 || busy} onClick={verify}>들어가기</button>
            </div>
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn btn-ghost" style={{ minHeight: '3rem' }} onClick={() => { setSent(false); setOtp(''); }}>다시 보내기</button>
        </>
      )}
      <p className="tiny sub" style={{ marginTop: 'auto' }}>아기 기록은 가족 구성원만 볼 수 있어요. 광고·외부 분석 도구를 쓰지 않아요.</p>
    </main>
  );
}
