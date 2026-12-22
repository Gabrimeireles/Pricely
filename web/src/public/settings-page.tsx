import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { MapPinIcon, MoonStarIcon, ShieldCheckIcon } from 'lucide-react';
import { toast } from 'sonner';

import { StatusBadge } from '@/components/design-system';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { PageHead } from '@/components/shopper/section';
import { updateNotificationPreferences } from '@/app/api';
import { usePricely } from '@/app/pricely-context';
import { notificationPreferencesKey, useNotificationPreferencesQuery } from '@/app/queries';
import { DeleteAccountSection } from './delete-account-section';
import { EmailDestinationSection } from './email-destination-section';
import { useLocationCtx } from './shopper-shell';

const QUIET_WINDOWS = ['1320-420', '1260-480', '0-420'];
const DEFAULT_QUIET_WINDOW = QUIET_WINDOWS[0];
const TIMEZONES: Record<string, string> = {
  'America/Sao_Paulo': 'São Paulo',
  'America/Recife': 'Recife',
  'America/Manaus': 'Manaus',
  'America/Rio_Branco': 'Rio Branco',
  UTC: 'UTC',
};

const hhmm = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const windowLabel = (value: string) => {
  const [start, end] = value.split('-').map(Number);
  return `${hhmm(start)} até ${hhmm(end)}`;
};
// Valor salvo fora da lista (outro cliente, API) vira opção: salvar a página não pode trocá-lo.
const withOption = (options: string[], value: string) =>
  options.includes(value) ? options : [...options, value];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="rounded-2xl p-5">
      <div className="mb-3.5 font-heading text-[16px] font-bold">{title}</div>
      {children}
    </Card>
  );
}

function Row({
  label,
  desc,
  top,
  children,
}: {
  label: string;
  desc?: string;
  top?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3.5 py-3 ${top ? 'border-t border-border' : ''}`}>
      <div className="flex-1">
        <div className="text-[14px] font-semibold">{label}</div>
        {desc ? <div className="text-[12.5px] text-muted-foreground">{desc}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function SettingsPage() {
  const { city, openCity, openCoverage } = useLocationCtx();
  const { currentUser, accessToken } = usePricely();

  const [priv, setPriv] = useState(false);
  const [push, setPush] = useState(false);
  const [price, setPrice] = useState(false);
  const [receipts, setReceipts] = useState(false);
  const [email, setEmail] = useState(false);
  const [mobilePush, setMobilePush] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [quietWindow, setQuietWindow] = useState(DEFAULT_QUIET_WINDOW);
  const [timezone, setTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
  );
  // O backend grava e-mail/push desligados sem e-mail confirmado ou celular cadastrado.
  const [refused, setRefused] = useState({ email: false, push: false });
  const queryClient = useQueryClient();
  const prefsQuery = useNotificationPreferencesQuery(true);
  const prefsLoaded = prefsQuery.isFetched;
  const [syncedPrefs, setSyncedPrefs] = useState(prefsQuery.data);
  if (prefsQuery.data && prefsQuery.data !== syncedPrefs) {
    const next = prefsQuery.data;
    // Só o que o servidor mudou: um refetch (ex.: ao cadastrar o e-mail) não apaga o que não foi salvo.
    // Depois de salvar, syncedPrefs vira undefined e tudo vem do que o servidor gravou.
    const changed = (key: keyof typeof next) => !syncedPrefs || syncedPrefs[key] !== next[key];
    setSyncedPrefs(next);
    if (changed('inAppEnabled')) setPush(next.inAppEnabled);
    if (changed('priceDropsEnabled')) setPrice(next.priceDropsEnabled);
    if (changed('receiptOutcomesEnabled')) setReceipts(next.receiptOutcomesEnabled);
    if (changed('emailEnabled')) setEmail(next.emailEnabled);
    if (changed('pushEnabled')) setMobilePush(next.pushEnabled);
    if (changed('quietHoursEnabled')) setQuiet(next.quietHoursEnabled);
    const { quietHoursStartMinute: start, quietHoursEndMinute: end } = next;
    if ((changed('quietHoursStartMinute') || changed('quietHoursEndMinute')) && start != null && end != null) {
      setQuietWindow(`${start}-${end}`);
    }
    if (changed('quietHoursTimezone') && next.quietHoursTimezone) setTimezone(next.quietHoursTimezone);
  }

  async function savePrefs() {
    if (!accessToken) return;
    const [quietStart, quietEnd] = quietWindow.split('-').map(Number);
    try {
      const saved = await updateNotificationPreferences(accessToken, {
        inAppEnabled: push,
        priceDropsEnabled: price,
        receiptOutcomesEnabled: receipts,
        emailEnabled: email,
        pushEnabled: mobilePush,
        quietHoursEnabled: quiet,
        quietHoursStartMinute: quietStart,
        quietHoursEndMinute: quietEnd,
        quietHoursTimezone: timezone,
      });
      setSyncedPrefs(undefined);
      queryClient.setQueryData(notificationPreferencesKey(accessToken), saved);
      const nextRefused = {
        email: email && !saved.emailEnabled,
        push: mobilePush && !saved.pushEnabled,
      };
      setRefused(nextRefused);
      if (nextRefused.email || nextRefused.push) {
        toast.warning('Configurações salvas, mas alguns canais continuam desligados');
      } else {
        toast.success('Configurações salvas');
      }
    } catch {
      toast.error('Erro ao salvar configurações');
    }
  }

  const initials = currentUser?.displayName
    ? currentUser.displayName.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
    : 'U';

  return (
    <div>
      <PageHead title="Configurações" subtitle="Conta, localização, privacidade e notificações" />

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Perfil">
          <div className="flex items-center gap-3.5">
            <Avatar className="size-14">
              <AvatarFallback className="bg-[var(--ds-primary-soft)] text-lg font-bold text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <div className="text-[16px] font-bold">{currentUser?.displayName ?? 'Usuário'}</div>
              <div className="text-[13px] text-muted-foreground">{currentUser?.email ?? ''}</div>
            </div>
          </div>
          <div className="mt-3.5">
            <StatusBadge tone="primary" icon={ShieldCheckIcon}>Conta verificada</StatusBadge>
          </div>
          <div className="mt-3.5 border-t border-border">
            <DeleteAccountSection />
          </div>
        </Section>

        <Section title="Localização">
          <Row label="Cidade ativa" desc={city.name}>
            <Button variant="outline" onClick={openCity}>Trocar</Button>
          </Row>
          <Row label="Raio de busca" desc="Ver mapa de cobertura" top>
            <Button variant="outline" onClick={openCoverage}>
              <MapPinIcon className="size-[15px]" /> Mapa
            </Button>
          </Row>
        </Section>

        <Section title="Privacidade">
          <Row label="Ocultar valores" desc="Esconde preços e totais na tela">
            <Switch
              checked={priv}
              onCheckedChange={(v) => {
                setPriv(v);
                toast.info(v ? 'Valores ocultos' : 'Valores visíveis');
              }}
            />
          </Row>
          <Row label="Dados de compra" desc="Usados só para melhorar suas ofertas" top>
            <StatusBadge tone="savings" icon={ShieldCheckIcon}>Protegidos</StatusBadge>
          </Row>
        </Section>

        <Section title="Notificações">
          <Row label="Notificações in-app" desc="Status de otimização e notas">
            <Switch
              aria-label="Notificações in-app"
              checked={push}
              onCheckedChange={setPush}
              className={!prefsLoaded ? 'pointer-events-none opacity-40' : ''}
            />
          </Row>
          <Row label="Alertas de preço" desc="Quando um item da lista baixar de preço" top>
            <Switch
              aria-label="Alertas de preço"
              checked={price}
              onCheckedChange={setPrice}
              className={!prefsLoaded ? 'pointer-events-none opacity-40' : ''}
            />
          </Row>
          <Row label="Resultado de notas fiscais" desc="Quando uma nota for processada" top>
            <Switch
              aria-label="Resultado de notas fiscais"
              checked={receipts}
              onCheckedChange={setReceipts}
              className={!prefsLoaded ? 'pointer-events-none opacity-40' : ''}
            />
          </Row>
          <div className="border-t border-border">
            <EmailDestinationSection />
          </div>
          <Row
            label="E-mail"
            desc={
              refused.email
                ? 'Confirme um e-mail para receber notificações por e-mail.'
                : 'Avisos no e-mail de notificações confirmado'
            }
            top
          >
            <Switch
              aria-label="E-mail"
              checked={email}
              onCheckedChange={setEmail}
              className={!prefsLoaded ? 'pointer-events-none opacity-40' : ''}
            />
          </Row>
          <Row
            label="Push no celular"
            desc={
              refused.push
                ? 'Entre no app Pricely no celular para cadastrar o aparelho.'
                : 'Avisos no app Pricely do celular'
            }
            top
          >
            <Switch
              aria-label="Push no celular"
              checked={mobilePush}
              onCheckedChange={setMobilePush}
              className={!prefsLoaded ? 'pointer-events-none opacity-40' : ''}
            />
          </Row>
          <Row label="Horário silencioso" desc="Segura e-mail e push até o fim da janela" top>
            <Switch
              aria-label="Horário silencioso"
              checked={quiet}
              onCheckedChange={setQuiet}
              className={!prefsLoaded ? 'pointer-events-none opacity-40' : ''}
            />
          </Row>
          <div className="grid gap-2 pb-1 sm:grid-cols-2">
            <Select value={quietWindow} onValueChange={setQuietWindow} disabled={!quiet}>
              <SelectTrigger aria-label="Janela do horário silencioso">
                <MoonStarIcon className="size-4" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {withOption(QUIET_WINDOWS, quietWindow).map((w) => (
                  <SelectItem key={w} value={w}>
                    {windowLabel(w)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={timezone} onValueChange={setTimezone} disabled={!quiet}>
              <SelectTrigger aria-label="Fuso do horário silencioso">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {withOption(Object.keys(TIMEZONES), timezone).map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {TIMEZONES[tz] ?? tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Section>
      </div>

      <div className="mt-4 flex justify-end">
        <Button onClick={savePrefs}>
          Salvar alterações
        </Button>
      </div>
    </div>
  );
}
