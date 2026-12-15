// 체험 모드: Supabase 없이 이 브라우저에만 저장한다.
// 같은 브라우저의 다른 탭끼리는 BroadcastChannel로 실시간 반영을 흉내 낸다.
import {
  type Backend, type Family, type FamilyBundle, type FamilyPatch, type Handlers, type InviteInfo,
  type Member, type Rec, type Session, NetworkError, RunningTimerError
} from './types';

/** 체험 모드도 인터넷이 끊기면 서버에 못 보내는 것처럼 동작해 오프라인 흐름을 그대로 확인할 수 있게 한다 */
const net = () => { if (!navigator.onLine) throw new NetworkError('offline'); };

interface DB {
  users: Record<string, string>; // email → userId
  families: (Family & { created_by: string })[];
  members: (Member & { family_id: string; joined_at: string })[];
  invites: { code: string; family_id: string; created_by: string; expires_at: string }[];
  records: Rec[];
}

const DB_KEY = 'hk-demo-db';
const SESSION_KEY = 'hk-demo-session';
const COLORS = ['#2F5D8C', '#A35418', '#5B4E8C', '#2E7D4F', '#7A3E72', '#8C4A2F'];

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

function load(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* 깨진 값은 새로 만든다 */ }
  return { users: {}, families: [], members: [], invites: [], records: [] };
}

export class DemoBackend implements Backend {
  readonly mode = 'demo' as const;
  private bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hk-demo') : null;
  private authCbs = new Set<(s: Session | null) => void>();

  private save(db: DB, msg?: unknown) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    if (msg) this.bc?.postMessage(msg);
  }

  // 탭마다 다른 사람으로 들어갈 수 있게 sessionStorage를 먼저 본다(새 탭은 마지막 로그인으로 시작)
  private session(): Session | null {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
  }

  private me(): Session {
    const s = this.session();
    if (!s) throw new Error('not signed in');
    return s;
  }

  async getSession() { return this.session(); }

  onAuthChange(cb: (s: Session | null) => void) {
    this.authCbs.add(cb);
    return () => { this.authCbs.delete(cb); };
  }

  async sendLoginLink() { /* 체험 모드에서는 메일을 보내지 않는다 */ }

  async verifyCode(email: string) {
    const db = load();
    const key = email.trim().toLowerCase();
    if (!db.users[key]) db.users[key] = uid();
    this.save(db);
    const s: Session = { userId: db.users[key], email: key };
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    this.authCbs.forEach((cb) => cb(s));
  }

  async signOut() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    this.authCbs.forEach((cb) => cb(null));
  }

  async loadMyFamily(): Promise<FamilyBundle | null> {
    const s = this.session();
    if (!s) return null;
    const db = load();
    const m = db.members.find((x) => x.user_id === s.userId);
    if (!m) return null;
    const f = db.families.find((x) => x.id === m.family_id)!;
    return { family: strip(f), members: await this.loadMembers(f.id) };
  }

  async loadMembers(familyId: string): Promise<Member[]> {
    return load().members.filter((m) => m.family_id === familyId)
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      .map(({ user_id, display_name, color, last_seen_at }) => ({ user_id, display_name, color, last_seen_at }));
  }

  async createFamily(babyName: string, babyBirth: string | null, displayName: string) {
    const s = this.me();
    const db = load();
    const id = uid();
    db.families.push({ id, baby_name: babyName.trim(), baby_birth: babyBirth, feed_default_ml: 160, night_start: '19:00', night_end: '07:00', med_default: '', ingredients: [], created_by: s.userId });
    db.members.push({ family_id: id, user_id: s.userId, display_name: displayName.trim(), color: COLORS[0], joined_at: now(), last_seen_at: now() });
    this.save(db);
    return id;
  }

  async updateFamily(id: string, patch: FamilyPatch) {
    net();
    const db = load();
    const f = db.families.find((x) => x.id === id)!;
    Object.assign(f, patch);
    this.save(db, { t: 'family', family: strip(f) });
    return strip(f);
  }

  async updateMyName(familyId: string, name: string) {
    const s = this.me();
    const db = load();
    const m = db.members.find((x) => x.family_id === familyId && x.user_id === s.userId);
    if (m) m.display_name = name;
    this.save(db, { t: 'members' });
  }

  async touch(familyId: string) {
    const s = this.session();
    if (!s) return;
    const db = load();
    const m = db.members.find((x) => x.family_id === familyId && x.user_id === s.userId);
    if (m) { m.last_seen_at = now(); this.save(db); }
  }

  async createInvite(familyId: string) {
    net();
    const s = this.me();
    const db = load();
    const code = Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    const expiresAt = new Date(Date.now() + 7 * 864e5).toISOString();
    db.invites.push({ code, family_id: familyId, created_by: s.userId, expires_at: expiresAt });
    this.save(db);
    return { code, expiresAt };
  }

  async inviteInfo(code: string): Promise<InviteInfo | null> {
    const db = load();
    const inv = db.invites.find((i) => i.code === code.toUpperCase());
    if (!inv) return null;
    const f = db.families.find((x) => x.id === inv.family_id)!;
    const ms = db.members.filter((m) => m.family_id === inv.family_id);
    return {
      babyName: f.baby_name, babyBirth: f.baby_birth,
      inviter: ms.find((m) => m.user_id === inv.created_by)?.display_name ?? '가족',
      memberCount: ms.length, expired: inv.expires_at < now()
    };
  }

  async acceptInvite(code: string, displayName: string) {
    const s = this.me();
    const db = load();
    const inv = db.invites.find((i) => i.code === code.toUpperCase());
    if (!inv) throw new Error('invite not found');
    if (inv.expires_at < now()) throw new Error('invite expired');
    if (!db.members.some((m) => m.family_id === inv.family_id && m.user_id === s.userId)) {
      const n = db.members.filter((m) => m.family_id === inv.family_id).length;
      db.members.push({ family_id: inv.family_id, user_id: s.userId, display_name: displayName.trim(), color: COLORS[n % COLORS.length], joined_at: now(), last_seen_at: now() });
    }
    this.save(db, { t: 'members' });
    return inv.family_id;
  }

  async fetchRecords(familyId: string, fromIso: string, toIso: string) {
    net();
    const from = Date.parse(fromIso), to = Date.parse(toIso);
    return load().records.filter((r) => r.family_id === familyId && Date.parse(r.at) >= from && Date.parse(r.at) < to);
  }

  async fetchRunning(familyId: string) {
    return load().records.filter((r) => r.family_id === familyId && r.kind === 'sleep' && !r.end_at && !r.deleted_at);
  }

  async fetchAll(familyId: string) {
    net();
    return load().records.filter((r) => r.family_id === familyId && !r.deleted_at).sort((a, b) => a.at.localeCompare(b.at));
  }

  async upsertRecord(r: Rec) {
    net();
    const s = this.me();
    const db = load();
    const i = db.records.findIndex((x) => x.id === r.id);
    const running = r.kind === 'sleep' && !r.end_at && !r.deleted_at;
    if (running && db.records.some((x) => x.id !== r.id && x.family_id === r.family_id && x.kind === 'sleep' && !x.end_at && !x.deleted_at)) {
      throw new RunningTimerError();
    }
    let saved: Rec;
    if (i < 0) {
      saved = { ...r, created_by: s.userId, updated_by: s.userId, created_at: now(), updated_at: now() };
      db.records.push(saved);
    } else {
      const old = db.records[i];
      saved = { ...r, created_by: old.created_by, created_at: old.created_at, updated_by: s.userId, updated_at: now() };
      db.records[i] = saved;
    }
    this.save(db, { t: 'record', record: saved });
    return saved;
  }

  subscribe(familyId: string, me: Session, h: Handlers) {
    const seen = new Map<string, number>([[me.userId, Date.now()]]);
    const emitPresence = () => {
      const cut = Date.now() - 25000;
      h.presence([...seen.entries()].filter(([, t]) => t > cut).map(([id]) => id));
    };
    const onMsg = (e: MessageEvent) => {
      const m = e.data;
      if (m.t === 'record' && m.record.family_id === familyId) h.record(m.record);
      else if (m.t === 'family' && m.family.id === familyId) h.family(m.family);
      else if (m.t === 'members') h.members();
      else if (m.t === 'hello' && m.familyId === familyId) { seen.set(m.userId, Date.now()); emitPresence(); }
    };
    this.bc?.addEventListener('message', onMsg);
    const beat = () => { seen.set(me.userId, Date.now()); this.bc?.postMessage({ t: 'hello', familyId, userId: me.userId }); emitPresence(); };
    beat();
    const timer = setInterval(beat, 10000);
    h.connection(true);
    return () => { clearInterval(timer); this.bc?.removeEventListener('message', onMsg); };
  }
}

function strip(f: Family & { created_by?: string }): Family {
  const { id, baby_name, baby_birth, feed_default_ml, night_start, night_end, med_default } = f;
  return { id, baby_name, baby_birth, feed_default_ml, night_start, night_end, med_default, ingredients: f.ingredients ?? [] };
}
