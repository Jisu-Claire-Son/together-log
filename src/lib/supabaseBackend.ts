import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';
import {
  type Backend, type Family, type FamilyBundle, type FamilyPatch, type Handlers, type InviteInfo,
  type Member, type Rec, type Session, NetworkError, RunningTimerError
} from './types';

const hhmm = (t: string) => t.slice(0, 5);

function toFamily(row: Record<string, unknown>): Family {
  return {
    id: row.id as string,
    baby_name: row.baby_name as string,
    baby_birth: (row.baby_birth as string | null) ?? null,
    feed_default_ml: row.feed_default_ml as number,
    night_start: hhmm(row.night_start as string),
    night_end: hhmm(row.night_end as string),
    med_default: (row.med_default as string) ?? '',
    ingredients: (row.ingredients as string[] | null) ?? []
  };
}

function toRec(row: Record<string, unknown>): Rec {
  const r = row as unknown as Rec;
  return { ...r, temp_c: r.temp_c == null ? null : Number(r.temp_c), amount_g: r.amount_g ?? null, ingredients: r.ingredients ?? null };
}

/** fetch 실패·오프라인은 NetworkError로 바꿔 나중에 다시 보낸다 */
function fail(error: { message: string; code?: string } | null): never {
  if (!error) throw new Error('unknown');
  if (error.code === '23505') throw new RunningTimerError();
  const msg = error.message || '';
  if (!navigator.onLine || /fetch|network|Load failed/i.test(msg)) throw new NetworkError(msg);
  throw new Error(msg);
}

export class SupabaseBackend implements Backend {
  readonly mode = 'supabase' as const;
  private sb: SupabaseClient;

  constructor(url: string, key: string) {
    this.sb = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
    });
  }

  async getSession(): Promise<Session | null> {
    const { data } = await this.sb.auth.getSession();
    const u = data.session?.user;
    return u ? { userId: u.id, email: u.email ?? '' } : null;
  }

  onAuthChange(cb: (s: Session | null) => void) {
    const { data } = this.sb.auth.onAuthStateChange((_e, s) => {
      cb(s?.user ? { userId: s.user.id, email: s.user.email ?? '' } : null);
    });
    return () => data.subscription.unsubscribe();
  }

  async sendLoginLink(email: string, redirectTo: string) {
    const { error } = await this.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: true } });
    if (error) fail(error);
  }

  async verifyCode(email: string, code: string) {
    const { error } = await this.sb.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) fail(error);
  }

  async signOut() { await this.sb.auth.signOut(); }

  async loadMyFamily(): Promise<FamilyBundle | null> {
    const s = await this.getSession();
    if (!s) return null;
    const { data, error } = await this.sb.from('members').select('family_id, joined_at').eq('user_id', s.userId).order('joined_at').limit(1);
    if (error) fail(error);
    if (!data || data.length === 0) return null;
    const fid = data[0].family_id as string;
    const [fam, members] = await Promise.all([
      this.sb.from('families').select('*').eq('id', fid).single(),
      this.loadMembers(fid)
    ]);
    if (fam.error) fail(fam.error);
    return { family: toFamily(fam.data), members };
  }

  async loadMembers(familyId: string): Promise<Member[]> {
    const { data, error } = await this.sb.from('members').select('user_id, display_name, color, last_seen_at, joined_at').eq('family_id', familyId).order('joined_at');
    if (error) fail(error);
    return (data ?? []).map((m) => ({ user_id: m.user_id, display_name: m.display_name, color: m.color, last_seen_at: m.last_seen_at }));
  }

  async createFamily(babyName: string, babyBirth: string | null, displayName: string) {
    const { data, error } = await this.sb.rpc('create_family', { p_baby_name: babyName, p_baby_birth: babyBirth, p_display_name: displayName });
    if (error) fail(error);
    return data as string;
  }

  async updateFamily(id: string, patch: FamilyPatch) {
    const { data, error } = await this.sb.from('families').update(patch).eq('id', id).select('*').single();
    if (error) fail(error);
    return toFamily(data);
  }

  async updateMyName(familyId: string, name: string) {
    const s = await this.getSession();
    const { error } = await this.sb.from('members').update({ display_name: name }).eq('family_id', familyId).eq('user_id', s!.userId);
    if (error) fail(error);
  }

  async touch(familyId: string) {
    const s = await this.getSession();
    if (!s) return;
    await this.sb.from('members').update({ last_seen_at: new Date().toISOString() }).eq('family_id', familyId).eq('user_id', s.userId);
  }

  async createInvite(familyId: string) {
    const { data, error } = await this.sb.rpc('create_invite', { p_family: familyId });
    if (error) fail(error);
    const row = (data as { code: string; expires_at: string }[])[0];
    return { code: row.code, expiresAt: row.expires_at };
  }

  async inviteInfo(code: string): Promise<InviteInfo | null> {
    const { data, error } = await this.sb.rpc('invite_info', { p_code: code });
    if (error) fail(error);
    const row = (data as Record<string, unknown>[])[0];
    if (!row) return null;
    return {
      babyName: row.baby_name as string, babyBirth: (row.baby_birth as string) ?? null,
      inviter: (row.inviter as string) ?? '가족', memberCount: row.member_count as number, expired: !!row.expired
    };
  }

  async acceptInvite(code: string, displayName: string) {
    const { data, error } = await this.sb.rpc('accept_invite', { p_code: code, p_display_name: displayName });
    if (error) fail(error);
    return data as string;
  }

  async fetchRecords(familyId: string, fromIso: string, toIso: string) {
    const { data, error } = await this.sb.from('records').select('*').eq('family_id', familyId).gte('at', fromIso).lt('at', toIso).order('at', { ascending: false }).limit(2000);
    if (error) fail(error);
    return (data ?? []).map(toRec);
  }

  async fetchRunning(familyId: string) {
    const { data, error } = await this.sb.from('records').select('*').eq('family_id', familyId).eq('kind', 'sleep').is('end_at', null).is('deleted_at', null);
    if (error) fail(error);
    return (data ?? []).map(toRec);
  }

  async fetchAll(familyId: string) {
    const out: Rec[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.sb.from('records').select('*').eq('family_id', familyId).is('deleted_at', null).order('at').range(from, from + 999);
      if (error) fail(error);
      out.push(...(data ?? []).map(toRec));
      if (!data || data.length < 1000) break;
    }
    return out;
  }

  async upsertRecord(r: Rec) {
    const { data, error } = await this.sb.from('records').upsert(r, { onConflict: 'id' }).select('*').single();
    if (error) fail(error);
    return toRec(data);
  }

  subscribe(familyId: string, me: Session, h: Handlers) {
    const ch: RealtimeChannel = this.sb.channel('family:' + familyId, { config: { presence: { key: me.userId } } });
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: 'family_id=eq.' + familyId },
      (p) => { if (p.new && (p.new as Rec).id) h.record(toRec(p.new as Record<string, unknown>)); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'families', filter: 'id=eq.' + familyId },
        (p) => h.family(toFamily(p.new as Record<string, unknown>)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members', filter: 'family_id=eq.' + familyId },
        () => h.members())
      .on('presence', { event: 'sync' }, () => h.presence(Object.keys(ch.presenceState())))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') { h.connection(true); ch.track({ at: Date.now() }); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') h.connection(false);
      });
    return () => { this.sb.removeChannel(ch); };
  }

  /** Edge Function `recipe-search`(Claude + 웹 검색). 함수가 아직 없으면 404 */
  async searchRecipes(query: string, months: number | null, signal?: AbortSignal) {
    const { data, error } = await this.sb.functions.invoke('recipe-search', { body: { query, months }, signal });
    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      if (status === 404) throw new Error('not-deployed');
      if (status === 429) throw new Error('rate-limited');
      throw new Error('search-failed');
    }
    const d = data as { recipes?: unknown; searched?: boolean };
    return { data: d, searched: d?.searched !== false };
  }
}
