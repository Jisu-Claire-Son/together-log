// 앱 상태: 로그인, 가족, 기록 캐시, 오프라인 보낼 목록(outbox), 실시간 연결.
// 기록은 먼저 이 폰에 반영하고 outbox에 넣은 뒤 서버로 보낸다. 끊겨 있으면 연결될 때 보낸다.
import { useSyncExternalStore } from 'react';
import {
  type Backend, type Family, type FamilyPatch, type Kind, type Member, type Rec, type Session,
  NetworkError, RunningTimerError
} from './types';
import { addDays, atTime, hhmm, startOfDay } from './format';

export type Phase = 'loading' | 'signedOut' | 'noFamily' | 'ready';

export interface State {
  phase: Phase;
  session: Session | null;
  family: Family | null;
  members: Member[];
  records: Record<string, Rec>;
  pending: number;        // 아직 못 보낸 기록 수
  online: boolean;        // 브라우저 네트워크
  live: boolean;          // 실시간 채널 연결
  presence: string[];     // 지금 앱을 열어 둔 구성원 user_id
  notice: { id: number; text: string } | null;
}

const CACHE_KEY = 'hk-cache';
const outboxKey = (userId: string) => 'hk-outbox:' + userId; // 계정마다 따로(같은 폰에서 계정을 바꿔도 남의 기록을 보내지 않게)
export const JOIN_KEY = 'hk-join';         // 초대 코드
export const JOIN_NAME_KEY = 'hk-join-name'; // 초대받은 사람의 호칭

type Listener = () => void;
type RecListener = (r: Rec) => void;

export class Store {
  private state: State;
  private listeners = new Set<Listener>();
  private recListeners = new Set<RecListener>();
  private outbox = new Map<string, Rec>();
  private unsub: (() => void) | null = null;
  private flushing = false;
  private loadedFrom = Infinity; // 불러온 기록의 가장 이른 시각(ms)
  private noticeSeq = 0;

  constructor(readonly backend: Backend) {
    this.state = {
      phase: 'loading', session: null, family: null, members: [], records: {}, pending: 0,
      online: navigator.onLine, live: false, presence: [], notice: null
    };
    window.addEventListener('online', () => { this.set({ online: true }); this.flush(); this.refresh(); });
    window.addEventListener('offline', () => this.set({ online: false, live: false }));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.state.phase === 'ready') { this.refresh(); this.flush(); }
    });
    backend.onAuthChange((s) => {
      if (s && !this.state.session) this.init();
      if (!s && this.state.session) { this.teardown(); this.set({ phase: 'signedOut', session: null, family: null }); }
    });
  }

  // ---- 구독 ----
  getState = () => this.state;
  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  onRemoteRecord(l: RecListener) { this.recListeners.add(l); return () => { this.recListeners.delete(l); }; }
  private set(p: Partial<State>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((l) => l());
  }
  notify(text: string) { this.set({ notice: { id: ++this.noticeSeq, text } }); }

  // ---- 시작 ----
  async init() {
    const session = await this.backend.getSession();
    if (!session) { this.set({ phase: 'signedOut', session: null }); return; }
    this.outbox.clear();
    try {
      for (const r of JSON.parse(localStorage.getItem(outboxKey(session.userId)) || '[]') as Rec[]) this.outbox.set(r.id, r);
    } catch { /* 무시 */ }
    this.set({ session });
    await this.loadFamily();
  }

  async loadFamily() {
    const session = this.state.session!;
    let bundle;
    try {
      bundle = await this.backend.loadMyFamily();
      if (!bundle) {
        const code = localStorage.getItem(JOIN_KEY);
        if (code) {
          try {
            await this.backend.acceptInvite(code, localStorage.getItem(JOIN_NAME_KEY) || '가족');
            bundle = await this.backend.loadMyFamily();
          } catch (e) {
            this.notify(/expired/.test(String(e)) ? '초대 링크가 만료됐어요. 초대한 사람에게 새 링크를 부탁하세요.' : '초대 링크를 확인하지 못했어요.');
          }
          localStorage.removeItem(JOIN_KEY);
          localStorage.removeItem(JOIN_NAME_KEY);
        }
      }
    } catch (e) {
      if (!(e instanceof NetworkError) && navigator.onLine) throw e;
      const cached = this.readCache(session.userId);
      if (cached) bundle = { family: cached.family, members: cached.members };
      if (cached) this.set({ records: cached.records });
    }
    if (!bundle) { this.set({ phase: 'noFamily' }); return; }
    const cached = this.readCache(session.userId);
    const records = cached && cached.family.id === bundle.family.id ? cached.records : {};
    for (const r of this.outbox.values()) records[r.id] = r;
    this.set({ phase: 'ready', family: bundle.family, members: bundle.members, records, pending: this.outbox.size });
    this.connect();
    await this.refresh();
    this.flush();
  }

  private connect() {
    this.unsub?.();
    const { family, session } = this.state;
    if (!family || !session) return;
    this.unsub = this.backend.subscribe(family.id, session, {
      record: (r) => { this.merge([r]); this.recListeners.forEach((l) => l(r)); },
      family: (f) => { this.set({ family: f }); this.saveCache(); },
      members: () => { this.backend.loadMembers(family.id).then((members) => { this.set({ members }); this.saveCache(); }).catch(() => {}); },
      presence: (ids) => this.set({ presence: ids }),
      connection: (ok) => this.set({ live: ok })
    });
    this.backend.touch(family.id).catch(() => {});
  }

  private teardown() {
    this.unsub?.();
    this.unsub = null;
    this.loadedFrom = Infinity;
  }

  /** 최근 8일 기록과 진행 중 수면을 다시 불러온다 */
  async refresh() {
    const f = this.state.family;
    if (!f) return;
    const from = addDays(startOfDay(new Date()), -8);
    try {
      const [recs, running] = await Promise.all([
        this.backend.fetchRecords(f.id, from.toISOString(), addDays(new Date(), 2).toISOString()),
        this.backend.fetchRunning(f.id)
      ]);
      this.loadedFrom = Math.min(this.loadedFrom, from.getTime());
      // 서버에 없는 진행 중 수면(다른 폰에서 끝낸 것)은 캐시에서 정리한다
      const runningIds = new Set(running.map((r) => r.id));
      const records = { ...this.state.records };
      for (const r of Object.values(records)) {
        if (r.kind === 'sleep' && !r.end_at && !r.deleted_at && !runningIds.has(r.id) && !this.outbox.has(r.id) && Date.parse(r.at) < from.getTime()) delete records[r.id];
      }
      this.state = { ...this.state, records };
      this.merge([...recs, ...running]);
      this.backend.touch(f.id).catch(() => {});
    } catch { /* 오프라인이면 캐시로 보여 준다 */ }
  }

  /** 타임라인에서 지난 날을 볼 때 그 날 기록을 불러온다 */
  async ensureDay(day: Date) {
    const f = this.state.family;
    if (!f) return;
    const from = atTime(addDays(startOfDay(day), -1), f.night_start).getTime();
    if (from >= this.loadedFrom) return;
    try {
      const recs = await this.backend.fetchRecords(f.id, new Date(from).toISOString(), new Date(this.loadedFrom).toISOString());
      this.loadedFrom = from;
      this.merge(recs);
    } catch { /* 오프라인 */ }
  }

  private merge(incoming: Rec[]) {
    if (incoming.length === 0) return;
    const records = { ...this.state.records };
    for (const r of incoming) {
      if (this.outbox.has(r.id)) continue; // 내가 아직 보내는 중인 값이 이긴다
      const old = records[r.id];
      if (!old || old.updated_at <= r.updated_at) records[r.id] = r;
    }
    this.set({ records });
    this.saveCache();
  }

  // ---- 기록 쓰기 ----
  private put(r: Rec) {
    const me = this.state.session!.userId;
    const t = new Date().toISOString();
    const rec: Rec = { ...r, updated_by: me, updated_at: t };
    this.outbox.set(rec.id, rec);
    this.persistOutbox();
    this.set({ records: { ...this.state.records, [rec.id]: rec }, pending: this.outbox.size });
    this.saveCache();
    this.flush();
    return rec;
  }

  add(kind: Kind, fields: Partial<Rec> = {}): Rec {
    const { family, session } = this.state;
    const t = new Date().toISOString();
    return this.put({
      id: crypto.randomUUID(), family_id: family!.id, kind, at: t, end_at: null,
      amount_ml: null, amount_g: null, ingredients: null, left_ml: null, temp_c: null, temp_site: null, diaper: null, med_name: null, memo: null,
      created_by: session!.userId, updated_by: session!.userId, created_at: t, updated_at: t, deleted_at: null,
      ...fields
    });
  }

  update(id: string, patch: Partial<Rec>) {
    const old = this.state.records[id];
    if (!old) return null;
    return this.put({ ...old, ...patch });
  }

  remove(id: string) { return this.update(id, { deleted_at: new Date().toISOString() }); }
  restore(id: string) { return this.update(id, { deleted_at: null }); }

  running(): Rec | null {
    return Object.values(this.state.records).find((r) => r.kind === 'sleep' && !r.end_at && !r.deleted_at) ?? null;
  }

  async flush() {
    if (this.flushing || this.outbox.size === 0 || !this.state.session) return;
    this.flushing = true;
    try {
      for (const r of [...this.outbox.values()]) {
        try {
          const saved = await this.backend.upsertRecord(r);
          if (this.outbox.get(r.id) === r) this.outbox.delete(r.id);
          this.persistOutbox();
          this.set({ pending: this.outbox.size });
          this.merge([saved]);
        } catch (e) {
          if (e instanceof NetworkError) break;
          this.outbox.delete(r.id);
          this.persistOutbox();
          const records = { ...this.state.records };
          delete records[r.id];
          this.set({ records, pending: this.outbox.size });
          if (e instanceof RunningTimerError) {
            const running = await this.backend.fetchRunning(r.family_id).catch(() => []);
            this.merge(running);
            const other = running[0];
            const who = other ? this.memberName(other.created_by) : '다른 가족';
            this.notify(other ? `${who}가 ${hhmm(other.at)}에 이미 시작했어요` : '이미 수면이 진행 중이에요');
          } else {
            this.notify('기록을 저장하지 못했어요. 다시 시도해 주세요.');
          }
        }
      }
    } finally {
      this.flushing = false;
    }
  }

  // ---- 가족 ----
  async updateFamily(patch: FamilyPatch) {
    const f = this.state.family!;
    try {
      const family = await this.backend.updateFamily(f.id, patch);
      this.set({ family });
      this.saveCache();
      return true;
    } catch {
      this.notify('인터넷이 연결되면 바꿀 수 있어요');
      return false;
    }
  }

  async reloadMembers() {
    const f = this.state.family;
    if (!f) return;
    const members = await this.backend.loadMembers(f.id);
    this.set({ members });
  }

  memberName(userId: string) {
    return this.state.members.find((m) => m.user_id === userId)?.display_name ?? '가족';
  }

  async signOut() {
    this.teardown();
    localStorage.removeItem(CACHE_KEY);
    await this.backend.signOut();
    this.outbox.clear();
    this.set({ phase: 'signedOut', session: null, family: null, members: [], records: {}, pending: 0 });
  }

  // ---- 캐시 ----
  private persistOutbox() {
    const s = this.state.session;
    if (s) localStorage.setItem(outboxKey(s.userId), JSON.stringify([...this.outbox.values()]));
  }

  private saveCache() {
    const { family, members, records, session } = this.state;
    if (!family || !session) return;
    const keepFrom = Date.now() - 31 * 864e5;
    const keep: Record<string, Rec> = {};
    for (const r of Object.values(records)) {
      if (Date.parse(r.at) >= keepFrom || (r.kind === 'sleep' && !r.end_at)) keep[r.id] = r;
    }
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ userId: session.userId, family, members, records: keep }));
    } catch { /* 저장 공간 부족 */ }
  }

  private readCache(userId: string): { family: Family; members: Member[]; records: Record<string, Rec> } | null {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      return c && c.userId === userId ? c : null;
    } catch { return null; }
  }
}

let store: Store;
export function setStore(s: Store) { store = s; }
export function getStore() { return store; }
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => sel(store.getState()));
}
