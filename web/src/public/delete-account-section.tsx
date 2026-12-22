import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { deleteAccount } from '@/app/api';
import { usePricely } from '@/app/pricely-context';
import { SIGN_IN_NOTICE_KEY } from '@/app/sign-in-notice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function DeleteAccountSection() {
  const { accessToken, signOut } = usePricely();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    setSending(true);
    setError('');
    try {
      await deleteAccount(accessToken, password);
      leaveTo('Sua conta foi excluída.');
    } catch (failure) {
      const status = (failure as { status?: number }).status;
      // O token de acesso dura 15 min e a web só o renova ao carregar: repetir nunca daria certo.
      if (status === 401) {
        leaveTo('Sua sessão expirou. Entre de novo para excluir a conta.');
        return;
      }
      setError(
        // 403: senha errada ou admin; 429: muitas tentativas, com o tempo de espera.
        status === 403 || status === 429
          ? (failure as Error).message
          : 'Não deu para excluir agora. Tente de novo em instantes.',
      );
      setSending(false);
    }
  }

  // A rota protegida leva para /entrar; o aviso vai pelo sessionStorage porque esse
  // redirecionamento descarta o state da navegação.
  function leaveTo(notice: string) {
    sessionStorage.setItem(SIGN_IN_NOTICE_KEY, notice);
    signOut();
    navigate('/entrar', { replace: true });
  }

  if (!open) {
    return (
      <div className="flex items-center gap-3.5 py-3">
        <div className="flex-1">
          <div className="text-[14px] font-semibold">Excluir conta</div>
          <div className="text-[12.5px] text-muted-foreground">
            Apaga a conta, as listas, as notas e as preferências. Não dá para
            desfazer.
          </div>
        </div>
        <Button
          variant="outline"
          className="text-destructive"
          onClick={() => setOpen(true)}
        >
          Excluir
        </Button>
      </div>
    );
  }

  return (
    <form className="grid gap-3 py-3" onSubmit={submit}>
      <div className="text-[14px] font-semibold">Excluir conta</div>
      <p className="text-[12.5px] text-muted-foreground">
        Isso apaga a sua conta, listas, notas enviadas, localizações,
        preferências e aparelhos cadastrados. Os preços das notas continuam nas
        ofertas, sem o seu nome. Para confirmar, digite a sua senha.
      </p>
      <Input
        aria-label="Senha atual"
        autoComplete="current-password"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />
      {error ? (
        <p role="alert" className="text-[12.5px] text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setPassword('');
            setError('');
          }}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="destructive"
          disabled={sending || !password}
        >
          {sending ? 'Excluindo…' : 'Excluir minha conta'}
        </Button>
      </div>
    </form>
  );
}
