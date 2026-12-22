import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailCheckIcon, MailWarningIcon } from 'lucide-react';

import { confirmEmailDestination } from '@/app/api';
import { Button } from '@/components/ui/button';

type State =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'done'; email: string }
  | { kind: 'error' };

// Confirmar exige um clique: leitores de link de e-mail abrem a URL sozinhos.
export function ConfirmEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function confirm() {
    if (!token) return;
    setState({ kind: 'sending' });
    try {
      const confirmed = await confirmEmailDestination(token);
      await queryClient.invalidateQueries({ queryKey: ['email-destination'] });
      await queryClient.invalidateQueries({
        queryKey: ['notification-preferences'],
      });
      setState({ kind: 'done', email: confirmed.email });
    } catch {
      setState({ kind: 'error' });
    }
  }

  const invalid = !token || state.kind === 'error';
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section className="grid w-full max-w-md gap-5 rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-[var(--ds-primary-soft)] text-primary">
            {invalid ? (
              <MailWarningIcon className="size-5" />
            ) : (
              <MailCheckIcon className="size-5" />
            )}
          </div>
          <h1 className="font-heading text-xl font-bold">
            {state.kind === 'done'
              ? 'E-mail confirmado'
              : invalid
                ? 'Link inválido ou já usado'
                : 'Confirmar e-mail de notificações'}
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          {state.kind === 'done'
            ? `As notificações por e-mail estão ativas em ${state.email}.`
            : invalid
              ? 'Peça um novo link em Configurações → Notificações.'
              : 'Confirme para receber avisos de preço, notas e listas neste e-mail.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {!invalid && state.kind !== 'done' ? (
            <Button onClick={confirm} disabled={state.kind === 'sending'}>
              Confirmar e-mail
            </Button>
          ) : null}
          <Button
            asChild
            variant={invalid || state.kind === 'done' ? 'default' : 'outline'}
          >
            <Link to="/configuracoes">Ir para Configurações</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
