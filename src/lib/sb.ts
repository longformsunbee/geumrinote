// Supabase 연결 (브라우저 전용, 금리 꿀팁). 아파트공감과 같은 프로젝트·같은 공개 키(anon)를 쓴다.
// 권한은 DB 의 RLS 가 막는다(supabase/rate_tips.sql). 주소·키가 없으면 READY=false 로 조용히 꺼진다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL_ = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;

export const READY = Boolean(URL_ && KEY);

let client: SupabaseClient | null = null;
export const sb = (): SupabaseClient => {
  if (!READY) throw new Error('NOT_READY');
  client ??= createClient(URL_!, KEY!, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } });
  return client;
};

export const currentUserId = async (): Promise<string | null> => {
  if (!READY) return null;
  const { data } = await sb().auth.getSession();
  return data.session?.user.id ?? null;
};

/** DB 오류를 사람이 읽을 문장으로 */
export const errText = (e: { message?: string; code?: string } | null | undefined): string => {
  if (!e) return '';
  const m = e.message ?? '';
  if (/[가-힣]/.test(m)) return m;
  if (e.code === '23505') return '이미 공감했어요.';
  if (e.code === '42501' || /row-level security|permission/i.test(m)) return '권한이 없어요. 로그인 상태를 확인해 주세요.';
  return '잠시 후 다시 시도해 주세요.';
};

/** 카카오 로그인 시작. 돌아올 곳은 /login/ (거기서 next 로 보낸다) */
export const loginKakao = (next: string) =>
  sb().auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: `${location.origin}/login/?next=${encodeURIComponent(next)}` } });

export const logout = () => sb().auth.signOut();

export interface MyProfile { id: string; nickname: string; role: string; banned_until: string | null }
/** 아파트공감과 같은 내 별명·역할(my_profile 함수) */
export const myProfile = async (): Promise<MyProfile | null> => {
  if (!(await currentUserId())) return null;
  const { data } = await sb().rpc('my_profile');
  return ((Array.isArray(data) ? data[0] : data) as MyProfile | undefined) ?? null;
};
