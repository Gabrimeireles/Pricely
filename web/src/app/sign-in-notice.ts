// Aviso de uma tela para a de entrada, que sobrevive aos redirecionamentos de sessão.
export const SIGN_IN_NOTICE_KEY = 'pricely_sign_in_notice';

export function takeSignInNotice(): string | null {
  const notice = sessionStorage.getItem(SIGN_IN_NOTICE_KEY);
  if (notice) sessionStorage.removeItem(SIGN_IN_NOTICE_KEY);
  return notice;
}
