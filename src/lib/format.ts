import type { Family, Kind, Rec } from './types';

export const pad = (n: number) => String(n).padStart(2, '0');
const WD = ['일', '월', '화', '수', '목', '금', '토'];

export const KIND_LABEL: Record<Kind, string> = {
  feed: '분유', food: '이유식', meal: '유아식', sleep: '수면', diaper: '기저귀', med: '약', temp: '체온'
};
export const KIND_DOT: Record<Kind, string> = {
  feed: '#2F5D8C', food: '#A35418', meal: '#7A5600', sleep: '#5B4E8C', diaper: '#2E7D4F', med: '#7A3E72', temp: '#B3261E'
};
export const DIAPER_LABEL = { pee: '소변', poo: '대변', both: '소변+대변' } as const;
export const SITE_LABEL = { ear: '귀', armpit: '겨드랑이', forehead: '이마' } as const;

export function hhmm(d: Date | string) {
  const x = typeof d === 'string' ? new Date(d) : d;
  return pad(x.getHours()) + ':' + pad(x.getMinutes());
}

export function dateLabel(d: Date) {
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;
}

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "HH:MM"을 그 날짜의 시각으로 */
export function atTime(day: Date, t: string) {
  const [h, m] = t.split(':').map(Number);
  const x = new Date(day);
  x.setHours(h, m, 0, 0);
  return x;
}

export function duration(min: number) {
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60), m = min % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

export function clock(sec: number) {
  sec = Math.max(0, Math.floor(sec));
  return `${Math.floor(sec / 3600)}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
}

/** 마지막 기록이 얼마나 지났는지 */
export function ago(iso: string, now: Date) {
  const d = new Date(iso);
  const min = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (min < 1) return '방금';
  if (min < 60 * 12) return duration(min) + ' 전';
  if (sameDay(d, now)) return '오늘 ' + hhmm(d);
  if (sameDay(d, addDays(now, -1))) return '어제 ' + hhmm(d);
  return `${d.getMonth() + 1}/${d.getDate()} ${hhmm(d)}`;
}

export function babyAge(birth: string | null, now: Date) {
  if (!birth) return '';
  const b = new Date(birth + 'T00:00:00');
  const days = Math.floor((startOfDay(now).getTime() - b.getTime()) / 864e5);
  if (days < 0) return '';
  if (days < 31) return `생후 ${days}일`;
  let months = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth();
  if (now.getDate() < b.getDate()) months -= 1;
  return `생후 ${months}개월`;
}

/** 밤잠 기준 시간 안의 시각인지 */
export function inWindow(d: Date, start: string, end: string) {
  const t = d.getHours() * 60 + d.getMinutes();
  const [sh, sm] = start.split(':').map(Number), [eh, em] = end.split(':').map(Number);
  const s = sh * 60 + sm, e = eh * 60 + em;
  return s <= e ? t >= s && t < e : t >= s || t < e;
}

export function isNightMode(now: Date) {
  return inWindow(now, '21:00', '07:00');
}

/** 기록 한 줄 이름 */
export function recLabel(r: Rec, f?: Family) {
  switch (r.kind) {
    case 'feed': return `분유 ${r.amount_ml ?? 0}ml`;
    case 'food': case 'meal': return mealLabel(r);
    case 'diaper': return `기저귀 · ${DIAPER_LABEL[r.diaper ?? 'pee']}`;
    case 'med': return `약 · ${r.med_name || '이름 없음'}`;
    case 'temp': return `체온 ${r.temp_c?.toFixed(1) ?? '-'}℃`;
    case 'sleep': {
      if (!r.end_at) return '수면 중';
      const min = (Date.parse(r.end_at) - Date.parse(r.at)) / 60000;
      const night = f ? inWindow(new Date(r.at), f.night_start, f.night_end) : false;
      return `${night ? '밤잠' : '낮잠'} ${duration(min)}`;
    }
  }
}

const firstLine = (s: string) => s.split('\n')[0].slice(0, 20);

/** 이유식·유아식: "이유식 80g · 소고기, 당근" */
export function mealLabel(r: Rec) {
  const amt = r.amount_g != null ? ` ${r.amount_g}g` : '';
  const ing = r.ingredients?.length ? r.ingredients.join(', ') : r.memo ? firstLine(r.memo) : '';
  return `${KIND_LABEL[r.kind]}${amt}${ing ? ' · ' + ing : ''}`;
}

/** 생후 개월 수(모르면 null) */
export function ageMonths(birth: string | null, now: Date) {
  if (!birth) return null;
  const b = new Date(birth + 'T00:00:00');
  let m = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth();
  if (now.getDate() < b.getDate()) m -= 1;
  return m < 0 ? null : m;
}

export function toastText(r: Rec) {
  switch (r.kind) {
    case 'feed': return `분유 ${r.amount_ml}ml 기록했어요`;
    case 'diaper': return `기저귀(${DIAPER_LABEL[r.diaper ?? 'pee']}) 기록했어요`;
    case 'med': return `${r.med_name || '약'} 기록했어요`;
    case 'temp': return `체온 ${r.temp_c?.toFixed(1)}℃ 기록했어요`;
    case 'food': case 'meal': return `${mealLabel(r)} 기록했어요`;
    case 'sleep': return r.end_at ? `수면 ${duration((Date.parse(r.end_at) - Date.parse(r.at)) / 60000)} 기록했어요` : '수면 시작했어요. 가족에게도 보여요';
  }
}

/** <input type="datetime-local"> 값 */
export function toLocalInput(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${hhmm(d)}`;
}
export function fromLocalInput(v: string) {
  return new Date(v).toISOString();
}
