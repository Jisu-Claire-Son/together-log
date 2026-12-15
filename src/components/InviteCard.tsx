import { useCallback, useEffect, useState } from 'react';
import { getStore } from '../lib/store';

/** 초대 링크 만들기 + 복사 + 공유(Web Share API, 없으면 복사만) */
export function InviteCard({ familyId, babyName }: { familyId: string; babyName: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const make = useCallback(() => {
    setFailed(false);
    getStore().backend.createInvite(familyId)
      .then(({ code }) => setLink(`${location.origin}/?join=${code}`))
      .catch(() => setFailed(true));
  }, [familyId]);
  useEffect(make, [make]);

  const copy = async () => {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); }
  };
  const share = async () => {
    if (!link) return;
    try { await navigator.share({ title: '함께 기록', text: `${babyName} 육아 기록을 같이 남겨요.`, url: link }); } catch { /* 취소 */ }
  };
  const canShare = typeof navigator.share === 'function';

  if (failed) {
    return (
      <div className="card">
        <p className="error" role="alert">링크를 만들지 못했어요.</p>
        <button className="btn btn-outline" onClick={make}>다시 시도</button>
      </div>
    );
  }
  return (
    <div className="card" style={{ padding: '1rem' }}>
      <span className="small sub">초대 링크 · 7일 동안 쓸 수 있어요</span>
      <span style={{ fontSize: '.9375rem', fontFamily: 'ui-monospace, monospace', wordBreak: 'break-all' }} aria-live="polite">{link ?? '링크를 만드는 중…'}</span>
      <div style={{ display: 'grid', gridTemplateColumns: canShare ? 'repeat(2, minmax(0, 1fr))' : '1fr', gap: '.5rem' }}>
        <button className="btn btn-outline" onClick={copy} disabled={!link}>{copied ? '복사했어요' : '링크 복사'}</button>
        {canShare && <button className="btn btn-primary" style={{ minHeight: '3rem', borderRadius: '.75rem', fontSize: '.9375rem' }} onClick={share} disabled={!link}>공유하기</button>}
      </div>
    </div>
  );
}
