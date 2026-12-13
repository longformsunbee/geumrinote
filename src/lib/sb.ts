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
