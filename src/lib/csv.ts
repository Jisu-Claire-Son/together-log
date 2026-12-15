import type { Member, Rec } from './types';
import { DIAPER_LABEL, KIND_LABEL, SITE_LABEL, pad } from './format';

const local = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export function toCsv(recs: Rec[], members: Member[]) {
  const name = (id: string) => members.find((m) => m.user_id === id)?.display_name ?? '';
  const head = ['시각', '끝난 시각', '종류', '양(ml)', '남긴 양(ml)', '먹은 양(g)', '재료', '체온(℃)', '측정 부위', '기저귀', '약', '메모', '기록한 사람', '마지막으로 고친 사람'];
  const rows = recs.map((r) => [
    local(r.at), local(r.end_at), KIND_LABEL[r.kind], r.amount_ml, r.left_ml, r.amount_g, r.ingredients?.join(' / '),
    r.temp_c?.toFixed(1), r.temp_site ? SITE_LABEL[r.temp_site] : '', r.diaper ? DIAPER_LABEL[r.diaper] : '',
    r.med_name, r.memo, name(r.created_by), r.updated_by !== r.created_by ? name(r.updated_by) : ''
  ]);
  // 엑셀에서 한글이 깨지지 않게 BOM을 붙인다
  return '﻿' + [head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}

/** 폰에서는 공유 창(파일 저장·메일 등), 안 되면 내려받기 */
export async function saveCsv(text: string, filename: string) {
  const file = new File([text], filename, { type: 'text/csv' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
