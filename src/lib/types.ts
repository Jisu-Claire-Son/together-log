export type Kind = 'feed' | 'food' | 'meal' | 'sleep' | 'diaper' | 'med' | 'temp';
export type Diaper = 'pee' | 'poo' | 'both';
export type TempSite = 'ear' | 'armpit' | 'forehead';

export interface Rec {
  id: string;
  family_id: string;
  kind: Kind;
  at: string;              // ISO. 수면은 시작 시각
  end_at: string | null;   // 수면 끝. null이면 진행 중
  amount_ml: number | null;
  amount_g: number | null;   // 이유식·유아식 먹은 양
  ingredients: string[] | null; // 이유식·유아식 재료
  left_ml: number | null;
  temp_c: number | null;
  temp_site: TempSite | null;
  diaper: Diaper | null;
  med_name: string | null;
  memo: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Family {
  id: string;
  baby_name: string;
  baby_birth: string | null; // YYYY-MM-DD
  feed_default_ml: number;
  night_start: string;       // HH:MM
  night_end: string;         // HH:MM
  med_default: string;
  ingredients: string[];     // 가족이 직접 추가한 재료
}

export interface Member {
  user_id: string;
  display_name: string;
  color: string;
  last_seen_at: string;
}

export interface Session {
  userId: string;
  email: string;
}

export interface InviteInfo {
  babyName: string;
  babyBirth: string | null;
  inviter: string;
  memberCount: number;
  expired: boolean;
}

export interface FamilyBundle {
  family: Family;
  members: Member[];
}

export type FamilyPatch = Partial<Omit<Family, 'id'>>;

/** 진행 중 수면이 이미 있을 때(가족당 1개) */
export class RunningTimerError extends Error {
  constructor() { super('running timer exists'); }
}
/** 네트워크 문제(나중에 다시 보내면 되는 오류) */
export class NetworkError extends Error {}

export interface Handlers {
  record(r: Rec): void;
  family(f: Family): void;
  members(): void;
  presence(userIds: string[]): void;
  connection(ok: boolean): void;
}

export interface Backend {
  readonly mode: 'demo' | 'supabase';
  getSession(): Promise<Session | null>;
  onAuthChange(cb: (s: Session | null) => void): () => void;
  sendLoginLink(email: string, redirectTo: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;

  loadMyFamily(): Promise<FamilyBundle | null>;
  loadMembers(familyId: string): Promise<Member[]>;
  createFamily(babyName: string, babyBirth: string | null, displayName: string): Promise<string>;
  updateFamily(id: string, patch: FamilyPatch): Promise<Family>;
  updateMyName(familyId: string, name: string): Promise<void>;
  touch(familyId: string): Promise<void>;

  createInvite(familyId: string): Promise<{ code: string; expiresAt: string }>;
  inviteInfo(code: string): Promise<InviteInfo | null>;
  acceptInvite(code: string, displayName: string): Promise<string>;

  /** from 이상 to 미만 기록(지운 것 포함) */
  fetchRecords(familyId: string, fromIso: string, toIso: string): Promise<Rec[]>;
  fetchRunning(familyId: string): Promise<Rec[]>;
  fetchAll(familyId: string): Promise<Rec[]>;
  /** 전체 행을 보낸다. 서버가 기록자·시각을 정해 돌려준다. */
  upsertRecord(r: Rec): Promise<Rec>;

  subscribe(familyId: string, me: Session, h: Handlers): () => void;

  /** 웹에서 레시피 찾기(서버 함수). 없으면 이 백엔드는 웹 검색을 못 한다. 답은 모델이 준 JSON 그대로 */
  searchRecipes?(query: string, months: number | null, signal?: AbortSignal): Promise<{ data: unknown; searched: boolean }>;
}
