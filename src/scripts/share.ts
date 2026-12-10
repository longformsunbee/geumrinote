// 결과 공유: 휴대폰은 기기 공유창(카카오톡·문자 등), PC는 링크 복사.
export type ShareResult = 'shared' | 'copied' | 'cancel' | 'fail';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

const isPhone = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export async function shareLink(o: { title: string; text: string; url: string }): Promise<ShareResult> {
  if (typeof navigator.share === 'function' && isPhone()) {
    try {
      await navigator.share({ title: o.title, text: o.text, url: o.url });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancel';
      // 공유창을 못 띄우면 복사로 넘어감
    }
  }
  return (await copyText(o.url)) ? 'copied' : 'fail';
}

export function shareMessage(r: ShareResult): string {
  if (r === 'shared') return '공유했습니다. 받는 분이 링크를 열면 같은 조건의 결과가 나와요.';
  if (r === 'copied') return '링크를 복사했습니다. 카카오톡이나 문자에 붙여 넣으면 같은 조건의 결과가 나와요.';
  if (r === 'cancel') return '';
  return '복사하지 못했습니다. 주소창의 주소를 복사해 주세요.';
}
