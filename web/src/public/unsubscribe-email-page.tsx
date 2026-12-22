import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailMinusIcon, MailWarningIcon } from 'lucide-react';

import { unsubscribeEmail, type EmailUnsubscribeCategory } from '@/app/api';
import { Button } from '@/components/ui/button';

type Option = { value: EmailUnsubscribeCategory; label: string; done: string };

const OPTIONS: Option[] = [
  {
    value: 'all',
    label: 'Todos os e-mails do Pricely',
    done: 'Você não vai mais receber e-mails do Pricely.',
  },
  {
    value: 'price_drop',
    label: 'Só os avisos de preço',
    done: 'Os avisos de preço não vão mais por e-mail.',
  },
  {
    value: 'receipt_outcome',
    label: 'Só os avisos de notas fiscais',
    done: 'Os avisos de notas fiscais não vão mais por e-mail.',
  },
  {
    value: 'optimization',
    label: 'Só os avisos de listas otimizadas',
    done: 'Os avisos de listas otimizadas não vão mais por e-mail.',
  },
];

type State =
  | { kind: 'idle' | 'sending' | 'error' | 'retry' }
  | { kind: 'done'; message: string };

// Descadastrar exige um clique, como a confirmação: leitores de link abrem a URL sozinhos.
export function UnsubscribeEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [choice, setChoice] = useState<Option>(OPTIONS[0]);
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function unsubscribe() {
    if (!token) return;
    setState({ kind: 'sending' });
    try {
      await unsubscribeEmail(token, choice.value);
      setState({ kind: 'done', message: choice.done });
    } catch (error) {
      const status = (error as { status?: number }).status;
      setState({ kind: status === 404 || status === 400 ? 'error' : 'retry' });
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
              <MailMinusIcon className="size-5" />
            )}
          </div>
          <h1 className="font-heading text-xl font-bold">
            {state.kind === 'done'
              ? 'Pronto'
              : invalid
                ? 'Link inválido'
                : 'Parar de receber e-mails'}
          </h1>
        </div>
        {state.kind === 'done' ? (
          <p className="text-sm text-muted-foreground">{state.message}</p>
        ) : invalid ? (
          <p className="text-sm text-muted-foreground">
            Este link não é mais válido. Ajuste os e-mails em Configurações →
            Notificações.
          </p>
        ) : (
          <fieldset className="grid gap-2" disabled={state.kind === 'sending'}>
            <legend className="mb-2 text-sm text-muted-foreground">
              O que você quer parar de receber?
            </legend>
            {OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex items-center gap-2 text-sm"
              >
                <input
                  type="radio"
                  name="category"
                  value={option.value}
                  checked={choice.value === option.value}
                  onChange={() => setChoice(option)}
                />
                {option.label}
              </label>
            ))}
            {state.kind === 'retry' ? (
              <p role="alert" className="text-sm text-destructive">
                Não foi possível concluir agora. Tente de novo em instantes.
              </p>
            ) : null}
          </fieldset>
        )}
        <div className="flex flex-wrap gap-2">
          {!invalid && state.kind !== 'done' ? (
            <Button onClick={unsubscribe} disabled={state.kind === 'sending'}>
              Parar de receber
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
