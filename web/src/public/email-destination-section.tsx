import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MailCheckIcon, MailIcon } from 'lucide-react';
import { toast } from 'sonner';

import {
  requestEmailDestination,
  type NotificationPreferencesResponse,
} from '@/app/api';
import { usePricely } from '@/app/pricely-context';
import {
  emailDestinationKey,
  notificationPreferencesKey,
  useEmailDestinationQuery,
} from '@/app/queries';
import { StatusBadge } from '@/components/design-system';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const STATUS_LABEL = {
  pending: 'Aguardando confirmação',
  verified: 'Confirmado',
  unsubscribed: 'Descadastrado',
} as const;

const STATUS_TONE = {
  pending: 'primary',
  verified: 'savings',
  unsubscribed: 'warning',
} as const;

export function EmailDestinationSection() {
  const { accessToken, currentUser } = usePricely();
  const queryClient = useQueryClient();
  const destinationQuery = useEmailDestinationQuery();
  const destination = destinationQuery.data ?? null;
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken) return;
    setSending(true);
    try {
      const { verificationToken, ...saved } = await requestEmailDestination(
        accessToken,
        email,
      );
      queryClient.setQueryData(emailDestinationKey(accessToken), saved);
      // O backend desliga o canal de e-mail até a confirmação.
      queryClient.setQueryData<NotificationPreferencesResponse>(
        notificationPreferencesKey(accessToken),
        (prefs) => prefs && { ...prefs, emailEnabled: false },
      );
      setDevToken(verificationToken ?? null);
      setEditing(false);
      toast.success(`Enviamos a confirmação para ${saved.email}`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o e-mail',
      );
    } finally {
      setSending(false);
    }
  }

  // Carregando ou com falha não é "sem e-mail": mostrar o formulário aí convidaria a sobrescrever um e-mail confirmado.
  const unknown = destinationQuery.isPending || destinationQuery.isError;
  const showForm = !unknown && (editing || !destination);
  const resend = () => {
    setDevToken(null);
    setEmail(destination?.email ?? '');
    setEditing(true);
  };

  return (
    <div className="py-3">
      <div className="mb-2 text-[14px] font-semibold">
        E-mail de notificações
      </div>
      {destinationQuery.isError ? (
        <div className="text-[12.5px] text-destructive">
          Não foi possível carregar o e-mail de notificações. Recarregue a
          página.
        </div>
      ) : null}
      {destination && !showForm ? (
        <div className="flex flex-wrap items-center gap-2.5">
          <MailIcon className="size-4 text-muted-foreground" />
          <span className="text-[14px]">{destination.email}</span>
          <StatusBadge tone={STATUS_TONE[destination.status]}>
            {STATUS_LABEL[destination.status]}
          </StatusBadge>
          <div className="ml-auto flex gap-2">
            {destination.status !== 'verified' ? (
              <Button variant="outline" size="sm" onClick={resend}>
                Reenviar
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDevToken(null);
                setEmail('');
                setEditing(true);
              }}
            >
              Trocar e-mail
            </Button>
          </div>
        </div>
      ) : null}
      {showForm ? (
        <form className="flex flex-wrap gap-2" onSubmit={submit}>
          <Input
            aria-label="E-mail para notificações"
            className="min-w-[220px] flex-1"
            type="email"
            required
            placeholder={currentUser?.email ?? 'seu@email.com'}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" disabled={sending}>
            Enviar confirmação
          </Button>
          {destination ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(false)}
            >
              Cancelar
            </Button>
          ) : null}
        </form>
      ) : null}
      {destination?.status === 'pending' && !showForm ? (
        <div className="mt-2 text-[12.5px] text-muted-foreground">
          Abra o link enviado para o e-mail para ativar as notificações por
          e-mail.
        </div>
      ) : null}
      {devToken ? (
        <Link
          className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary underline"
          to={`/confirmar-email?token=${encodeURIComponent(devToken)}`}
        >
          <MailCheckIcon className="size-3.5" /> Abrir o link de confirmação
          (ambiente de desenvolvimento)
        </Link>
      ) : null}
    </div>
  );
}
