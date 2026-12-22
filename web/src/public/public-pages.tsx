import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  Link,
  useNavigate,
  useParams,
} from 'react-router-dom';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  ChevronRightIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  EyeIcon,
  FlagIcon,
  InfoIcon,
  ListChecksIcon,
  LockIcon,
  MapPinIcon,
  ReceiptTextIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  TagsIcon,
  UploadIcon,
} from 'lucide-react';

import {
  formatCurrency,
  formatDateTime,
} from '@/app/format';
import { resolveProductImage } from '@/app/media';
import { getCityById, optimizationModes } from '@/app/mock-data';
import {
  fetchSharedShoppingList,
  mapShoppingList,
  requestCityInclusion,
  submitReceipt,
} from '@/app/api';
import { usePricely } from '@/app/pricely-context';
import { takeSignInNotice } from '@/app/sign-in-notice';
import type {
  OptimizationModeId,
  ShoppingList,
  ShoppingListItem,
  SupportedCity,
} from '@/app/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  ActionPlaceholder,
  InfoTooltip,
  MaskedMoney,
  PriceRow,
  PricelyBrandMark,
  StatusBadge,
  StickyActionBar,
} from '@/components/design-system';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

function CitySelectionDialog({
  cityId,
  cities,
  onOpenChange,
  onSelectCity,
  open,
}: {
  cityId: string | null;
  cities: SupportedCity[];
  onOpenChange: (open: boolean) => void;
  onSelectCity: (cityId: string) => unknown;
  open: boolean;
}) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="bg-background">
        <DialogHeader>
          <DialogTitle>Selecionar cidade</DialogTitle>
          <DialogDescription>
            Escolha a cidade aqui para atualizar ofertas, listas e lojas no
            header. A tela de cidades continua sendo apenas o catálogo de
            cobertura.
          </DialogDescription>
        </DialogHeader>
        <Select
          onValueChange={(value) => {
            void onSelectCity(value);
            onOpenChange(false);
          }}
          value={cityId ?? ''}
        >
          <SelectTrigger>
            <MapPinIcon />
            <SelectValue placeholder="Selecione uma cidade disponível" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {cities.map((city) => (
                <SelectItem key={city.id} value={city.id}>
                  {city.name} - {city.activeStoreCount} estabelecimentos
                  ativos
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button asChild variant="outline">
            <Link to="/cidades">Ver cidades e lojas</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function describeBrandRule(
  item: {
    brandPreferenceMode?: 'any' | 'preferred' | 'exact';
    preferredBrandNames?: string[];
  },
  exactVariantName?: string,
) {
  if (item.brandPreferenceMode === 'exact') {
    return exactVariantName
      ? `Variante exata: ${exactVariantName}`
      : 'Variante exata selecionada';
  }

  return 'Qualquer variante';
}

const optimizationModeCopy: Record<
  OptimizationModeId,
  { title: string; summary: string; tradeoff: string }
> = {
  local: {
    title: 'Uma loja perto de mim',
    summary:
      'Modo legado: usa a semantica de uma loja local quando houver localizacao salva.',
    tradeoff: 'Mantido apenas por compatibilidade com listas antigas.',
  },
  local_unique: {
    title: 'Uma loja perto de mim',
    summary:
      'Prepara a compra em uma unica loja dentro do raio local configurado.',
    tradeoff:
      'Exige localizacao salva e pode priorizar cobertura antes do menor preco total.',
  },
  global_unique: {
    title: 'Uma loja na cidade',
    summary: 'Procura a melhor loja unica para equilibrar cobertura e preco.',
    tradeoff: 'Modo legado mantido por compatibilidade com resultados antigos.',
  },
  local_multi: {
    title: 'Menor preco perto de mim',
    summary:
      'Escolhe item a item entre lojas dentro do raio local configurado.',
    tradeoff:
      'Pode dividir a compra em mais de uma loja dentro do raio escolhido.',
  },
  global_full: {
    title: 'Menor total na cidade',
    summary: 'Modo legado equivalente ao menor total na cidade.',
    tradeoff: 'Mantido por compatibilidade com listas antigas.',
  },
  global_multi: {
    title: 'Menor total na cidade',
    summary: 'Busca o menor custo total item a item na cidade selecionada.',
    tradeoff: 'Pode exigir mais de uma parada para capturar a melhor economia.',
  },
};

function NextBestActionStrip({
  eyebrow = 'Próximo passo',
  title,
  description,
  primaryAction,
  secondaryAction,
  steps,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  primaryAction: { label: string; to: string };
  secondaryAction?: { label: string; to: string };
  steps: Array<{
    label: string;
    status: 'done' | 'current' | 'pending';
  }>;
}) {
  const statusTone = {
    done: 'border-[var(--ds-savings-border)] bg-[var(--ds-savings-soft)] text-[var(--ds-savings)]',
    current:
      'border-[var(--ds-primary-border)] bg-[var(--ds-primary-soft)] text-[var(--ds-primary)]',
    pending:
      'border-[var(--ds-neutral-border)] bg-[var(--ds-neutral-soft)] text-muted-foreground',
  };

  return (
    <div className="rounded-lg border border-border/70 bg-card/95 p-4 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-2">
          <StatusBadge tone="primary" className="w-fit">
            {eyebrow}
          </StatusBadge>
          <div>
            <div className="font-heading text-lg font-semibold">{title}</div>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {steps.map((step) => (
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${statusTone[step.status]}`}
                key={step.label}
              >
                {step.status === 'done' ? (
                  <CheckCircle2Icon className="size-3.5" />
                ) : null}
                {step.label}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {secondaryAction ? (
            <Button asChild variant="outline">
              <Link to={secondaryAction.to}>{secondaryAction.label}</Link>
            </Button>
          ) : null}
          <Button asChild>
            <Link to={primaryAction.to}>{primaryAction.label}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function cityStatusBadge(city: SupportedCity) {
  if (city.status === 'supported') {
    return (
      <StatusBadge
        family="city"
        status="active"
        tooltip="Cidade disponível para ofertas, listas e otimização com cobertura local."
      >
        Disponível
      </StatusBadge>
    );
  }
  if (city.status === 'pilot') {
    return (
      <StatusBadge
        family="city"
        status="activating"
        tooltip="Cidade em piloto: parte dos dados ainda está sendo calibrada."
      >
        Piloto
      </StatusBadge>
    );
  }

  return (
    <StatusBadge
      family="city"
      status="hidden"
      tooltip="Ainda sem cobertura pública; você pode registrar interesse para priorização."
    >
      Em breve
    </StatusBadge>
  );
}

function RequireAuthentication({
  children,
  title,
  description,
}: {
  children: React.ReactNode;
  title: string;
  description: string;
}) {
  const { cityId, cities, isAuthenticated, isBootstrapping, setCityId } =
    usePricely();
  const [isCitySelectionOpen, setIsCitySelectionOpen] = useState(false);

  if (isBootstrapping) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Carregando sua conta</CardTitle>
          <CardDescription>
            Validando sessão e sincronizando listas.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!isAuthenticated) {
    const isReceiptRoute = title.toLowerCase().includes('nota');

    return (
      <section className="grid gap-5">
        <Alert className="border-[var(--ds-warning-border)] bg-[var(--ds-warning-soft)]">
          <MapPinIcon className="size-4" />
          <AlertTitle>Selecione uma cidade para continuar</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Voce pode escolher sua cidade para ver ofertas e lojas
              disponiveis.
            </span>
            <Button
              className="w-fit"
              onClick={() => setIsCitySelectionOpen(true)}
              size="sm"
              type="button"
              variant="outline"
            >
              Selecionar cidade
            </Button>
          </AlertDescription>
        </Alert>

        <Card className="overflow-hidden border-border/70 bg-card/95 shadow-sm">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.75fr)_minmax(0,0.95fr)]">
            <CardContent className="grid gap-4 p-5 lg:p-6">
              <span className="flex size-18 items-center justify-center rounded-full bg-primary/10 text-primary sm:size-20">
                <LockIcon className="size-9" />
              </span>
              <div className="grid gap-3">
                <h1 className="font-heading text-3xl font-semibold tracking-normal text-foreground">
                  {isReceiptRoute
                    ? 'Entre para enviar sua nota fiscal'
                    : 'Entre para salvar suas listas'}
                </h1>
                <p className="max-w-xl text-base text-muted-foreground">
                  {description}
                </p>
              </div>
              <div className="grid gap-4">
                {[
                  {
                    icon: ListChecksIcon,
                    title: isReceiptRoute
                      ? 'Acompanhe suas notas'
                      : 'Salve e organize suas listas',
                    copy: isReceiptRoute
                      ? 'Veja status, revisao e liberacao em tempo real.'
                      : 'Acesse suas listas quando quiser.',
                  },
                  {
                    icon: SmartphoneIcon,
                    title: 'Continue no celular',
                    copy: 'Suas listas e preferencias ficam sincronizadas no app.',
                  },
                  {
                    icon: MapPinIcon,
                    title: 'Compare preços por loja',
                    copy: 'Receba sugestoes das melhores lojas perto de voce.',
                  },
                ].map((item) => (
                  <div className="flex gap-3" key={item.title}>
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <item.icon className="size-5" />
                    </span>
                    <div className="grid gap-1">
                      <div className="font-medium text-primary">
                        {item.title}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {item.copy}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Alert className="border-primary/25 bg-primary/10">
                <InfoIcon className="size-4" />
                <AlertTitle>Dica</AlertTitle>
                <AlertDescription>
                  Sem uma conta, voce pode ver ofertas da cidade, mas nao
                  consegue salvar suas listas.
                </AlertDescription>
              </Alert>
            </CardContent>

              <CardContent className="grid content-center gap-3 border-y border-border/70 p-5 lg:border-x lg:border-y-0 lg:p-6">
              <div className="grid gap-2">
                <StatusBadge
                  icon={ShieldCheckIcon}
                  label="Acesso necessário"
                  tone="neutral"
                />
                <p className="text-sm text-muted-foreground">
                  Esta area e exclusiva para usuarios cadastrados. Escolha uma
                  opcao para continuar.
                </p>
              </div>
              <Button asChild className="w-full justify-between">
                <Link to="/entrar">
                  Entrar agora
                  <ChevronRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild className="w-full justify-between" variant="outline">
                <Link to="/criar-conta">
                  Criar conta
                  <ChevronRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <Separator className="flex-1" />
                ou
                <Separator className="flex-1" />
              </div>
              <Button asChild className="w-full justify-center gap-2" variant="outline">
                <Link to="/ofertas">
                  <MapPinIcon data-icon="inline-start" />
                  Ver ofertas da cidade
                </Link>
              </Button>
              <Button
                className="w-full justify-center gap-2"
                onClick={() => setIsCitySelectionOpen(true)}
                type="button"
                variant="outline"
              >
                <MapPinIcon data-icon="inline-start" />
                Selecionar cidade
              </Button>
              <div className="mt-6 grid gap-1 text-sm">
                <div className="flex items-center gap-2 font-medium text-primary">
                  <InfoIcon className="size-4" />
                  Saiba como funciona
                </div>
                <p className="text-muted-foreground">
                  Entenda como salvar listas e otimizar suas compras com o
                  Pricely.
                </p>
                <Button asChild className="w-fit px-0" size="sm" variant="link">
                  <Link to="/">
                    Saiba mais
                    <ArrowRightIcon data-icon="inline-end" />
                  </Link>
                </Button>
              </div>
            </CardContent>

              <CardContent className="grid gap-3 p-5 lg:p-6">
              <div>
                <h2 className="text-xl font-semibold">Depois que voce entrar</h2>
                <p className="text-sm text-muted-foreground">
                  Voce podera ver e gerenciar:
                </p>
              </div>
              {[
                {
                  icon: ListChecksIcon,
                  title: 'Minhas listas',
                  status: null,
                },
                {
                  icon: ReceiptTextIcon,
                  title: 'Notas fiscais',
                  status: 'Aguardando revisao',
                },
                {
                  icon: TagsIcon,
                  title: 'Ofertas personalizadas',
                  status: null,
                },
              ].map((preview) => (
                <div
                  className="grid gap-3 rounded-lg border border-border/70 bg-background/80 p-4 shadow-sm"
                  key={preview.title}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <preview.icon className="size-4" />
                    </span>
                    <div className="font-medium">{preview.title}</div>
                  </div>
                  <div className="grid gap-2">
                    <div className="h-3 w-28 rounded-full bg-muted" />
                    <div className="h-3 w-40 rounded-full bg-muted" />
                    <div className="h-3 w-24 rounded-full bg-muted" />
                  </div>
                  {preview.status ? (
                    <StatusBadge label={preview.status} tone="savings" />
                  ) : null}
                </div>
              ))}
              <Alert className="border-[var(--ds-info-border)] bg-[var(--ds-info-soft)]">
                <ShieldCheckIcon className="size-4" />
                <AlertTitle>Seus dados estao seguros</AlertTitle>
                <AlertDescription>
                  Usamos tecnologia para proteger suas informacoes e sua
                  privacidade.
                </AlertDescription>
              </Alert>
            </CardContent>
          </div>
        </Card>

        <Alert className="justify-center border-primary/25 bg-primary/10 text-center">
          <AlertDescription className="font-medium text-primary">
            Milhoes de brasileiros ja usam o Pricely para economizar tempo e
            dinheiro. Junte-se a eles!
          </AlertDescription>
        </Alert>
        <CitySelectionDialog
          cityId={cityId}
          cities={cities}
          onOpenChange={setIsCitySelectionOpen}
          onSelectCity={setCityId}
          open={isCitySelectionOpen}
        />
      </section>
    );
  }

  return <>{children}</>;
}

function AuthCard({
  initialMode,
  onSignIn,
  onSignUp,
}: {
  initialMode: 'sign-in' | 'sign-up';
  onSignIn: (values: { email: string; password: string }) => Promise<void>;
  onSignUp: (values: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<void>;
}) {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSignUp = initialMode === 'sign-up';
  const [notice] = useState(takeSignInNotice);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      if (isSignUp) {
        await onSignUp({
          displayName: displayName.trim() || 'Cliente Pricely',
          email,
          password,
        });
      } else {
        await onSignIn({ email, password });
      }
      navigate('/listas');
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Não foi possível concluir o acesso.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1120px]">
      <Card className="overflow-hidden border-border/70 bg-card/95 shadow-sm">
        <div className="grid lg:grid-cols-[0.82fr_1fr]">
          <CardContent className="grid content-start gap-6 border-b border-border/70 bg-[radial-gradient(circle_at_25%_10%,rgba(15,118,110,0.08),transparent_38%)] p-8 lg:border-b-0 lg:border-r lg:p-12">
            <PricelyBrandMark className="justify-center lg:justify-start" to="/" />
            <div className="grid gap-3">
              <h1 className="font-heading text-4xl font-semibold tracking-normal text-foreground">
                Sua conta para comprar melhor
              </h1>
              <p className="max-w-md text-base text-muted-foreground">
                Crie sua conta e aproveite tudo que o Pricely oferece para
                economizar tempo e dinheiro nas suas compras.
              </p>
            </div>
            <div className="grid gap-5">
              {[
                {
                  icon: ListChecksIcon,
                  title: 'Salvar listas',
                  copy: 'Crie listas, otimize e encontre os melhores preços sempre que quiser.',
                },
                {
                  icon: SmartphoneIcon,
                  title: 'Continuar no celular',
                  copy: 'Acesse suas listas e recibos pelo app, onde estiver.',
                },
                {
                  icon: ReceiptTextIcon,
                  title: 'Receber status de nota fiscal',
                  copy: 'Acompanhe a analise da sua nota fiscal em tempo real.',
                },
                {
                  icon: MapPinIcon,
                  title: 'Preservar cidade e localização',
                  copy: 'Mantenha suas preferencias para resultados mais precisos.',
                },
              ].map((benefit) => (
                <div className="flex gap-4" key={benefit.title}>
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <benefit.icon className="size-5" />
                  </span>
                  <div className="grid gap-1">
                    <div className="font-medium text-primary">
                      {benefit.title}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {benefit.copy}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-auto flex gap-3 text-sm text-muted-foreground">
              <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                Seus dados estao seguros. Usamos tecnologia para proteger suas
                informacoes e sua privacidade.
              </span>
            </div>
          </CardContent>

          <CardContent className="grid content-start gap-7 p-8 lg:p-12">
            {notice ? (
              <Alert>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            ) : null}
            <Tabs
              onValueChange={(value) =>
                navigate(value === 'sign-up' ? '/criar-conta' : '/entrar')
              }
              value={initialMode}
            >
              <TabsList className="h-12 w-full rounded-none bg-transparent p-0" variant="line">
                <TabsTrigger className="text-base" value="sign-in">
                  Entrar
                </TabsTrigger>
                <TabsTrigger className="text-base" value="sign-up">
                  Criar conta
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <form className="grid gap-5" onSubmit={handleSubmit}>
              <FieldGroup>
                {isSignUp ? (
                  <Field>
                    <FieldLabel htmlFor="displayName">Nome</FieldLabel>
                    <Input
                      autoComplete="name"
                      id="displayName"
                      onChange={(event) => setDisplayName(event.target.value)}
                      placeholder="Como você quer aparecer no Pricely"
                      required
                      value={displayName}
                    />
                  </Field>
                ) : null}
                <Field>
                  <FieldLabel htmlFor="email">E-mail</FieldLabel>
                  <Input
                    autoComplete="email"
                    id="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="seu@email.com"
                    required
                    type="email"
                    value={email}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="password">Senha</FieldLabel>
                  <div className="relative">
                    <Input
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                      className="pr-11"
                      id="password"
                      minLength={6}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Digite sua senha"
                      required
                      type={isPasswordVisible ? 'text' : 'password'}
                      value={password}
                    />
                    <Button
                      aria-label={
                        isPasswordVisible
                          ? 'Ocultar palavra secreta'
                          : 'Mostrar palavra secreta'
                      }
                      className="absolute right-1 top-1 h-8 w-8"
                      onClick={() => setIsPasswordVisible((current) => !current)}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <EyeIcon className="size-4" />
                    </Button>
                  </div>
                </Field>
              </FieldGroup>

              {!isSignUp ? (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <label className="flex items-center gap-2 text-muted-foreground">
                    <input
                      checked={rememberMe}
                      className="size-4 rounded border-border"
                      onChange={(event) => setRememberMe(event.target.checked)}
                      type="checkbox"
                    />
                    Lembrar de mim
                  </label>
                  <Button className="px-0" size="sm" type="button" variant="link">
                    Esqueci minha senha
                  </Button>
                </div>
              ) : null}

              {error ? (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertTitle>Falha no acesso</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}

              <Button className="h-12" disabled={isSubmitting} type="submit">
                {isSubmitting
                  ? 'Enviando...'
                  : isSignUp
                    ? 'Criar conta'
                    : 'Entrar'}
              </Button>
            </form>

            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <Separator className="flex-1" />
              ou
              <Separator className="flex-1" />
            </div>

            <Button className="h-12 gap-3" type="button" variant="outline">
              <span className="font-semibold text-blue-600">G</span>
              Continuar com Google
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              {isSignUp ? 'Já tem conta?' : 'Ainda não tem conta?'}{' '}
              <Link
                className="font-medium text-primary underline-offset-4 hover:underline"
                to={isSignUp ? '/entrar' : '/criar-conta'}
              >
                {isSignUp ? 'Entrar' : 'Criar conta'}
              </Link>
            </p>

            <Separator />

            <p className="text-center text-xs text-muted-foreground">
              Ao continuar, voce concorda com nossos{' '}
              <Link className="text-primary" to="/">
                Termos de Uso
              </Link>{' '}
              e{' '}
              <Link className="text-primary" to="/privacidade">
                Politica de Privacidade
              </Link>
              .
            </p>
          </CardContent>
        </div>
      </Card>
    </div>
  );
}

export function CitiesPage() {
  const { cities } = usePricely();
  const [requestForm, setRequestForm] = useState({
    cityName: '',
    stateCode: '',
    contactEmail: '',
    message: '',
  });
  const [requestStatus, setRequestStatus] = useState<
    'idle' | 'submitting' | 'submitted' | 'failed'
  >('idle');

  const handleCityRequestSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRequestStatus('submitting');

    try {
      await requestCityInclusion({
        cityName: requestForm.cityName,
        stateCode: requestForm.stateCode,
        contactEmail: requestForm.contactEmail || undefined,
        message: requestForm.message || undefined,
      });
      setRequestStatus('submitted');
      setRequestForm({
        cityName: '',
        stateCode: '',
        contactEmail: '',
        message: '',
      });
    } catch {
      setRequestStatus('failed');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          Cidades suportadas
        </h1>
        <p className="text-muted-foreground">
          Mostramos somente cidades ativas ou em ativação, com contagem
          explícita de estabelecimentos ativos.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {cities.map((city) => (
          <Card key={city.id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>
                    {city.name} · {city.stateCode}
                  </CardTitle>
                  <CardDescription>
                    {city.activeStoreCount > 0
                      ? `${city.activeStoreCount} estabelecimentos ativos`
                      : city.status === 'pilot'
                        ? 'Em ativação'
                        : 'Sem cobertura ativa'}
                  </CardDescription>
                </div>
                {cityStatusBadge(city)}
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              {city.stores.length > 0 ? (
                <div className="grid gap-2">
                  {city.stores.map((store) => (
                    <div
                      key={store.id ?? `${city.id}-${store.name}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border/70 p-3"
                    >
                      <div>
                        <div className="font-medium text-foreground">
                          {store.name}
                        </div>
                        <div className="text-muted-foreground">
                          {store.neighborhood ?? 'Bairro em validação'}
                        </div>
                      </div>
                      <StatusBadge
                        family="city"
                        status={store.offerCount ? 'active' : 'activating'}
                      >
                        {store.offerCount
                          ? `${store.offerCount} ofertas`
                          : 'Em ativação'}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border/80 bg-muted/30 p-3 text-muted-foreground">
                  {city.activeStoreCount > 0
                    ? 'Estabelecimentos ativos com ofertas públicas. Veja os nomes no filtro de ofertas.'
                    : city.status === 'pilot'
                      ? 'Cidade em ativação. As ofertas aparecem quando houver estabelecimentos e preços validados.'
                      : 'Ainda sem estabelecimentos ativos.'}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-border/70 bg-card/90 shadow-sm">
        <CardHeader>
          <CardTitle>Solicitar nova cidade</CardTitle>
          <CardDescription>
            A equipe analisa pedidos de cobertura. Somente admins conseguem
            ativar cidades e estabelecimentos no sistema.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 md:grid-cols-[1fr_120px] lg:grid-cols-[1fr_120px_1fr_auto]"
            onSubmit={handleCityRequestSubmit}
          >
            <Field>
              <FieldLabel htmlFor="city-request-name">Cidade</FieldLabel>
              <Input
                id="city-request-name"
                maxLength={80}
                minLength={2}
                onChange={(event) =>
                  setRequestForm((current) => ({
                    ...current,
                    cityName: event.target.value,
                  }))
                }
                placeholder="Campinas"
                required
                value={requestForm.cityName}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="city-request-state">UF</FieldLabel>
              <Input
                id="city-request-state"
                maxLength={2}
                minLength={2}
                onChange={(event) =>
                  setRequestForm((current) => ({
                    ...current,
                    stateCode: event.target.value.toUpperCase(),
                  }))
                }
                placeholder="SP"
                required
                value={requestForm.stateCode}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="city-request-email">Contato</FieldLabel>
              <Input
                id="city-request-email"
                onChange={(event) =>
                  setRequestForm((current) => ({
                    ...current,
                    contactEmail: event.target.value,
                  }))
                }
                placeholder="email opcional"
                type="email"
                value={requestForm.contactEmail}
              />
            </Field>
            <div className="flex items-end">
              <Button disabled={requestStatus === 'submitting'} type="submit">
                Solicitar
              </Button>
            </div>
            <Field className="md:col-span-2 lg:col-span-4">
              <FieldLabel htmlFor="city-request-message">
                Estabelecimentos importantes
              </FieldLabel>
              <Textarea
                id="city-request-message"
                maxLength={500}
                onChange={(event) =>
                  setRequestForm((current) => ({
                    ...current,
                    message: event.target.value,
                  }))
                }
                placeholder="Mercados ou bairros que deveriam entrar na cobertura"
                value={requestForm.message}
              />
            </Field>
          </form>
          {requestStatus === 'submitted' ? (
            <Alert className="mt-4">
              <BadgeCheckIcon />
              <AlertTitle>Pedido registrado</AlertTitle>
              <AlertDescription>
                Vamos avaliar a cidade e priorizar a ativação quando houver
                cobertura mínima de estabelecimentos e ofertas.
              </AlertDescription>
            </Alert>
          ) : null}
          {requestStatus === 'failed' ? (
            <Alert className="mt-4" variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>Não foi possível enviar</AlertTitle>
              <AlertDescription>
                Revise os campos e tente novamente em instantes.
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export function SignInPage() {
  const { signIn, signUp } = usePricely();

  return (
    <AuthCard
      initialMode="sign-in"
      onSignIn={({ email, password }) => signIn(email, password)}
      onSignUp={({ displayName, email, password }) =>
        signUp(email, password, displayName)
      }
    />
  );
}

export function SignUpPage() {
  const { signIn, signUp } = usePricely();

  return (
    <AuthCard
      initialMode="sign-up"
      onSignIn={({ email, password }) => signIn(email, password)}
      onSignUp={({ displayName, email, password }) =>
        signUp(email, password, displayName)
      }
    />
  );
}

export function ReceiptSubmissionPage() {
  const { accessToken } = usePricely();
  const [form, setForm] = useState({
    storeName: '',
    storeCnpj: '',
    purchaseDate: '',
    qrCodeUrl: '',
    rawProductName: '',
    ean: '',
    quantity: '1',
    unitPrice: '',
  });
  const [submission, setSubmission] = useState<{
    status: 'idle' | 'submitting' | 'submitted' | 'failed';
    message?: string;
    processingStatus?:
      | 'waiting_manual_release'
      | 'queued'
      | 'running'
      | 'completed'
      | 'failed'
      | 'retrying'
      | 'cancelled';
    rewardEligibilityStatus?:
      | 'disabled'
      | 'ineligible'
      | 'eligible_pending'
      | 'granted';
    rewardPoints?: number;
    rewardOptimizationTokens?: number;
  }>({ status: 'idle' });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken) {
      return;
    }

    setSubmission({ status: 'submitting' });
    try {
      const hasManualItem = form.rawProductName.trim() && form.unitPrice.trim();
      const response = await submitReceipt(accessToken, {
        storeName: form.storeName || undefined,
        storeCnpj: form.storeCnpj || undefined,
        purchaseDate: form.purchaseDate || undefined,
        qrCodeUrl: form.qrCodeUrl || undefined,
        items: hasManualItem
          ? [
              {
                rawProductName: form.rawProductName,
                ean: form.ean || undefined,
                quantity: Number(form.quantity || 1),
                unitPrice: Number(form.unitPrice),
              },
            ]
          : undefined,
      });

      setSubmission({
        status: 'submitted',
        message:
          response.processingStatus === 'waiting_manual_release'
            ? 'Nota recebida. Ela fica aguardando liberação manual antes do processamento.'
            : (response.rewardMessage ?? 'Nota enviada para processamento.'),
        processingStatus: response.processingStatus,
        rewardEligibilityStatus: response.rewardEligibilityStatus,
        rewardPoints: response.rewardPoints,
        rewardOptimizationTokens: response.rewardOptimizationTokens,
      });
      setForm({
        storeName: '',
        storeCnpj: '',
        purchaseDate: '',
        qrCodeUrl: '',
        rawProductName: '',
        ean: '',
        quantity: '1',
        unitPrice: '',
      });
    } catch (error) {
      setSubmission({
        status: 'failed',
        message:
          error instanceof Error
            ? error.message
            : 'Nao foi possivel enviar a nota fiscal.',
      });
    }
  };

  return (
    <RequireAuthentication
      description="Entre para contribuir com notas fiscais e acompanhar histórico, status e benefícios depois da validação."
      title="Envio de nota fiscal precisa da sua conta"
    >
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="border-border/70 bg-card/90 shadow-sm">
          <CardHeader>
            <CardTitle>Enviar nota fiscal</CardTitle>
            <CardDescription>
              O MVP recebe a nota agora e mantém em fila manual. Um admin libera
              o processamento antes de gerar ofertas e validar rewards.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={handleSubmit}>
              <Field>
                <FieldLabel htmlFor="receipt-qrcode">
                  QR code ou URL NFC-e
                </FieldLabel>
                <Textarea
                  id="receipt-qrcode"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      qrCodeUrl: event.target.value,
                    }))
                  }
                  placeholder="Cole a URL lida do QR code da NFC-e"
                  value={form.qrCodeUrl}
                />
              </Field>
              <div className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="receipt-store">
                    Estabelecimento
                  </FieldLabel>
                  <Input
                    id="receipt-store"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        storeName: event.target.value,
                      }))
                    }
                    placeholder="Mercado Centro"
                    value={form.storeName}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="receipt-date">Data da compra</FieldLabel>
                  <Input
                    id="receipt-date"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        purchaseDate: event.target.value,
                      }))
                    }
                    type="date"
                    value={form.purchaseDate}
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="receipt-cnpj">CNPJ</FieldLabel>
                <Input
                  id="receipt-cnpj"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      storeCnpj: event.target.value,
                    }))
                  }
                  placeholder="00.000.000/0001-00"
                  value={form.storeCnpj}
                />
              </Field>
              <div className="rounded-lg border border-border/70 bg-muted/30 p-4">
                <div className="mb-3 text-sm font-medium">
                  Item manual para MVP
                </div>
                <div className="grid gap-4 md:grid-cols-[1fr_120px_120px]">
                  <Field>
                    <FieldLabel htmlFor="receipt-item">Produto</FieldLabel>
                    <Input
                      id="receipt-item"
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          rawProductName: event.target.value,
                        }))
                      }
                      placeholder="Arroz tipo 1 5kg"
                      value={form.rawProductName}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-quantity">Qtd.</FieldLabel>
                    <Input
                      id="receipt-quantity"
                      min="0.001"
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          quantity: event.target.value,
                        }))
                      }
                      step="0.001"
                      type="number"
                      value={form.quantity}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-price">Preço</FieldLabel>
                    <Input
                      id="receipt-price"
                      min="0.01"
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          unitPrice: event.target.value,
                        }))
                      }
                      step="0.01"
                      type="number"
                      value={form.unitPrice}
                    />
                  </Field>
                </div>
              </div>
              <Button
                disabled={submission.status === 'submitting'}
                type="submit"
              >
                <UploadIcon className="size-4" />
                Enviar nota
              </Button>
            </form>
            {submission.status === 'submitted' ? (
              <div className="mt-4 grid gap-3">
                <Alert>
                  <BadgeCheckIcon />
                  <AlertTitle>Nota recebida</AlertTitle>
                  <AlertDescription>{submission.message}</AlertDescription>
                </Alert>
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                    <div className="text-sm font-medium">Fila</div>
                    <div className="mt-1">
                      <StatusBadge
                        family={
                          submission.processingStatus &&
                          submission.processingStatus !==
                            'waiting_manual_release'
                            ? 'queue'
                            : undefined
                        }
                        status={
                          submission.processingStatus ===
                          'waiting_manual_release'
                            ? undefined
                            : submission.processingStatus
                        }
                        tone={
                          submission.processingStatus ===
                          'waiting_manual_release'
                            ? 'warning'
                            : undefined
                        }
                        tooltip="Status da fila após o envio: a nota pode aguardar liberação manual, processamento ou nova tentativa."
                      >
                        {submission.processingStatus ===
                        'waiting_manual_release'
                          ? 'Aguardando liberação manual'
                          : submission.processingStatus === 'queued'
                            ? 'Liberada para processamento'
                            : submission.processingStatus === 'running'
                              ? 'Processando leitura'
                              : submission.processingStatus === 'completed'
                                ? 'Processada'
                                : submission.processingStatus === 'failed'
                                  ? 'Falhou'
                                  : submission.processingStatus === 'retrying'
                                    ? 'Tentando novamente'
                                    : 'Recebida'}
                      </StatusBadge>
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                    <div className="text-sm font-medium">Reward</div>
                    <div className="mt-1">
                      <StatusBadge
                        family="reward"
                        status={
                          submission.rewardEligibilityStatus === 'ineligible'
                            ? 'rejected'
                            : submission.rewardEligibilityStatus
                        }
                        tooltip="Reward depende da qualidade da nota, validação da evidência e regras antifraude."
                      >
                        {submission.rewardEligibilityStatus === 'granted'
                          ? 'Validado e concedido'
                          : submission.rewardEligibilityStatus ===
                              'eligible_pending'
                            ? 'Em processamento'
                            : submission.rewardEligibilityStatus ===
                                'ineligible'
                              ? 'Sem elegibilidade'
                              : 'Aguardando qualidade'}
                      </StatusBadge>
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                    <div className="text-sm font-medium">Próximo passo</div>
                    <div className="mt-1 text-sm text-muted-foreground">
                      {submission.processingStatus === 'waiting_manual_release'
                        ? 'Admin libera no dashboard'
                        : 'Acompanhar validação no histórico'}
                    </div>
                  </div>
                </div>
                {submission.rewardEligibilityStatus === 'eligible_pending' ||
                submission.rewardEligibilityStatus === 'granted' ? (
                  <div className="rounded-lg border border-[var(--ds-savings-border)] bg-[var(--ds-savings-soft)] p-3 text-sm text-[var(--ds-savings)]">
                    {submission.rewardEligibilityStatus === 'granted'
                      ? 'Reward validado: '
                      : 'Reward previsto após validação: '}
                    {submission.rewardPoints ?? 100} pontos e{' '}
                    {submission.rewardOptimizationTokens ?? 1} crédito de
                    otimização.
                  </div>
                ) : null}
              </div>
            ) : null}
            {submission.status === 'failed' ? (
              <Alert className="mt-4" variant="destructive">
                <AlertCircleIcon />
                <AlertTitle>Falha no envio</AlertTitle>
                <AlertDescription>{submission.message}</AlertDescription>
              </Alert>
            ) : null}
          </CardContent>
        </Card>

        <Card className="border-[var(--ds-savings-border)] bg-[var(--ds-savings-soft)]/70 shadow-sm">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CardTitle>Como o reward funciona</CardTitle>
              <InfoTooltip
                label="O reward só é concedido depois que a nota passa por liberação, processamento e validação de confiança."
                triggerLabel="Entender regras do reward"
              />
            </div>
            <CardDescription>
              Envio recebido, reward em processamento, nota validada e reward
              concedido depois da liberação/admin e processamento da fila.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {[
              'Nota enviada entra na fila manual.',
              'Admin libera o processamento no dashboard.',
              'Matcher compara itens com catálogo e cria ofertas quando aplicável.',
              'Reward sai de processamento para validado quando a nota é confiável.',
            ].map((step, index) => (
              <div
                className="flex items-center gap-3 rounded-lg border border-[var(--ds-savings-border)] bg-card/80 p-3"
                key={step}
              >
                <StatusBadge icon={null} tone="savings">
                  {index + 1}
                </StatusBadge>
                <span>{step}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </RequireAuthentication>
  );
}

export function ListsPage() {
  const { cityId, currentUser, lists, profile } = usePricely();
  const currentCity = cityId ? getCityById(cityId) : null;
  const nextList =
    lists.find((list) => list.latestOptimizationStatus !== 'completed') ??
    lists[0];
  const shopperAction = !nextList
    ? {
        title: 'Crie sua primeira lista de compra',
        description:
          'Comece pela cidade, adicione produtos comparáveis e salve a lista para otimizar em seguida.',
        primaryAction: { label: 'Nova lista', to: '/listas/nova' },
        secondaryAction: undefined,
        steps: [
          { label: 'Lista', status: 'current' as const },
          { label: 'Otimização', status: 'pending' as const },
          { label: 'Checklist', status: 'pending' as const },
          { label: 'Nota fiscal', status: 'pending' as const },
        ],
      }
    : {
        title:
          nextList.latestOptimizationStatus === 'completed'
            ? 'Use o checklist no mercado'
            : 'Otimize a lista antes de comprar',
        description:
          nextList.latestOptimizationStatus === 'completed'
            ? 'A lista já tem uma recomendação. Confira os itens no mercado, reporte divergências e finalize com a nota fiscal.'
            : 'Compare preços por cidade ou por raio local antes de abrir o checklist.',
        primaryAction: {
          label:
            nextList.latestOptimizationStatus === 'completed'
              ? 'Abrir checklist'
              : 'Otimizar lista',
          to:
            nextList.latestOptimizationStatus === 'completed'
              ? `/listas/${nextList.id}/checklist`
              : `/otimizacao/${nextList.id}`,
        },
        secondaryAction: {
          label: 'Editar lista',
          to: `/listas/${nextList.id}`,
        },
        steps: [
          { label: 'Lista', status: 'done' as const },
          {
            label: 'Otimização',
            status:
              nextList.latestOptimizationStatus === 'completed'
                ? ('done' as const)
                : ('current' as const),
          },
          {
            label: 'Checklist',
            status:
              nextList.latestOptimizationStatus === 'completed'
                ? ('current' as const)
                : ('pending' as const),
          },
          { label: 'Nota fiscal', status: 'pending' as const },
        ],
      };
  const isPremium = profile.entitlementPlan === 'premium';
  const billingEnabled = profile.billingEnabled && profile.checkoutEnabled;

  return (
    <RequireAuthentication
      description="Entre para salvar listas, reaproveitar compras mensais e otimizar quando quiser."
      title="Sua lista precisa da sua conta"
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-semibold tracking-tight">
              Minhas listas
            </h1>
            <p className="text-muted-foreground">
              Suas listas ficam sincronizadas entre web e mobile. Você pode
              salvar sem otimizar e processar depois.
            </p>
          </div>
          <Button asChild>
            <Link to="/listas/nova">Nova lista</Link>
          </Button>
        </div>

        <NextBestActionStrip {...shopperAction} />

        <div className="grid gap-4 lg:grid-cols-4">
          <Card className="border-border/70 bg-card/90 shadow-sm">
            <CardHeader>
              <CardDescription>Conta ativa</CardDescription>
              <CardTitle>{currentUser?.displayName ?? 'Minha conta'}</CardTitle>
              <div className="text-sm text-muted-foreground">
                {currentUser?.email}
              </div>
            </CardHeader>
          </Card>
          <Card className="border-border/70 bg-card/90 shadow-sm">
            <CardHeader>
              <CardDescription>Cidade salva</CardDescription>
              <CardTitle>
                {currentCity
                  ? `${currentCity.name} · ${currentCity.stateCode}`
                  : 'Cidade pendente'}
              </CardTitle>
              <div className="text-sm text-muted-foreground">
                {currentCity
                  ? `${currentCity.activeStoreCount} estabelecimentos ativos`
                  : 'Escolha a cidade para carregar cobertura e ofertas'}
              </div>
            </CardHeader>
          </Card>
          <Card className="border-border/70 bg-card/90 shadow-sm">
            <CardHeader>
              <CardDescription>Listas criadas</CardDescription>
              <CardTitle>{profile.listsCreated}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="border-border/70 bg-card/90 shadow-sm">
            <CardHeader>
              <CardDescription>Economia estimada acumulada</CardDescription>
              <CardTitle>
                <MaskedMoney
                  value={formatCurrency(profile.totalEstimatedSavings)}
                />
              </CardTitle>
              <div className="text-sm text-muted-foreground">
                Esse é o valor total que você economizou com listas otimizadas
                na sua conta.
              </div>
            </CardHeader>
          </Card>
        </div>

        <Card className="border-[var(--ds-savings-border)] bg-[var(--ds-savings-soft)]/70 shadow-sm">
          <CardHeader className="gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                family="reward"
                status={isPremium ? 'granted' : 'eligible_pending'}
              >
                {isPremium ? 'Premium ativo' : 'Plano gratuito'}
              </StatusBadge>
              <StatusBadge tone="neutral">
                {isPremium
                  ? 'Otimizações ilimitadas'
                  : `${profile.availableOptimizationTokens} de ${profile.monthlyFreeOptimizationTokens} listas no mês`}
              </StatusBadge>
            </div>
            <CardTitle>
              {isPremium ? 'Benefícios Premium' : 'Uso do plano gratuito'}
            </CardTitle>
            <CardDescription>
              {isPremium
                ? 'Sua conta Premium está ativa. Você pode otimizar listas sem limite e manter o histórico sincronizado na conta.'
                : billingEnabled
                  ? 'O plano gratuito inclui 2 listas otimizadas por mês. Você pode fazer upgrade quando quiser liberar uso ilimitado.'
                  : 'O plano gratuito inclui 2 listas otimizadas por mês. O upgrade Premium permanece temporariamente indisponível enquanto o billing é validado.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button disabled variant="outline">
              {isPremium
                ? 'Premium ativo'
                : billingEnabled
                  ? 'Comprar Premium'
                  : 'Premium indisponível'}
            </Button>
          </CardContent>
        </Card>

        {lists.length === 0 ? (
          <ActionPlaceholder
            icon={<BadgeCheckIcon className="size-5" />}
            title="Crie sua primeira lista"
            description="Salve a compra do mês, otimize quando os preços mudarem e acompanhe a economia estimada na sua conta."
            primaryAction={<Link to="/listas/nova">Criar lista</Link>}
            secondaryAction={<Link to="/ofertas">Explorar ofertas</Link>}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {lists.map((list) => (
              <Card
                key={list.id}
                className="border-2 border-border/80 bg-card/95 shadow-sm"
              >
                <CardHeader>
                  <CardTitle>{list.name}</CardTitle>
                  <CardDescription>
                    {getCityById(list.cityId).name} - {list.items.length} itens
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                  {list.items[0] ? (
                    <PriceRow
                      image={
                        list.items[0].imageUrl ? (
                          <img
                            alt={list.items[0].name}
                            className="size-full object-cover"
                            src={resolveProductImage(list.items[0].imageUrl)}
                          />
                        ) : null
                      }
                      title={list.items[0].name}
                      subtitle={
                        list.items.length > 1
                          ? `Mais ${list.items.length - 1} itens nesta lista`
                          : 'Item principal da lista'
                      }
                      price={
                        <MaskedMoney
                          value={formatCurrency(list.expectedSavings)}
                        />
                      }
                      comparison="economia estimada"
                      meta={
                        <>
                          <StatusBadge
                            family="queue"
                            status={
                              list.latestOptimizationStatus === 'completed'
                                ? 'completed'
                                : list.latestOptimizationStatus === 'running'
                                  ? 'running'
                                  : list.latestOptimizationStatus === 'failed'
                                    ? 'failed'
                                    : 'queued'
                            }
                          >
                            {list.latestOptimizationStatus === 'completed'
                              ? 'Otimizada'
                              : list.latestOptimizationStatus === 'running'
                                ? 'Processando'
                                : list.latestOptimizationStatus === 'failed'
                                  ? 'Falhou'
                                  : 'Pronta para otimizar'}
                          </StatusBadge>
                        </>
                      }
                    />
                  ) : null}
                  <div className="grid gap-2 text-sm text-muted-foreground">
                    <div>
                      Última atualização: {formatDateTime(list.updatedAt)}
                    </div>
                    <div>
                      Modo de otimização:{' '}
                      {
                        optimizationModes.find(
                          (mode) => mode.id === list.lastMode,
                        )?.label
                      }
                    </div>
                    <div>
                      Economia estimada desta lista:{' '}
                      <MaskedMoney
                        value={formatCurrency(list.expectedSavings)}
                      />
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="justify-between gap-3">
                  <Button
                    asChild
                    className="border-2 border-border/90"
                    size="sm"
                    variant="outline"
                  >
                    <Link to={`/listas/${list.id}`}>Editar</Link>
                  </Button>
                  <div className="flex gap-2">
                    <Button
                      asChild
                      className="border-2 border-border/90"
                      size="sm"
                      variant="outline"
                    >
                      <Link to={`/listas/${list.id}/checklist`}>Checklist</Link>
                    </Button>
                    <Button
                      asChild
                      className="border-2 border-primary/70"
                      size="sm"
                    >
                      <Link to={`/otimizacao/${list.id}`}>Otimizar</Link>
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </RequireAuthentication>
  );
}

export function SharedListPage() {
  const { shareToken = '' } = useParams();
  const sharedList = useQuery({
    queryKey: ['shared-list', shareToken],
    queryFn: () => fetchSharedShoppingList(shareToken),
    select: mapShoppingList,
    retry: false,
    meta: { warnLabel: 'lista compartilhada indisponível' },
  });
  const list: ShoppingList | null = sharedList.data ?? null;
  const isLoading = sharedList.isLoading;
  const error = sharedList.isError ? 'Esta lista não está mais disponível.' : null;

  const city = list ? getCityById(list.cityId) : undefined;

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Carregando lista compartilhada</CardTitle>
          <CardDescription>
            Validando o link público e preparando os itens.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (error || !list) {
    return (
      <ActionPlaceholder
        description="Peça um novo link para quem compartilhou ou crie sua própria lista para otimizar preços."
        primaryAction={<Link to="/listas/nova">Criar lista</Link>}
        title="Link de lista indisponível"
      />
    );
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{list.name}</CardTitle>
            <CardDescription>
              Lista pública somente leitura
              {city ? ` · ${city.name} - ${city.stateCode}` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {list.items.map((item) => (
              <div
                className="grid gap-2 rounded-lg border border-border/70 bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                key={item.id}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{item.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {item.quantity} {item.unitLabel}
                    {item.note ? ` · ${item.note}` : ''}
                  </div>
                </div>
                <StatusBadge
                  label={
                    item.status === 'resolved'
                      ? 'Catálogo encontrado'
                      : item.status === 'partial'
                        ? 'Revisar variante'
                        : 'Produto pendente'
                  }
                  tone={item.status === 'resolved' ? 'primary' : 'warning'}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <aside className="grid content-start gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Use no Pricely</CardTitle>
            <CardDescription>
              Entre para salvar esta compra, ajustar marcas e rodar uma otimização
              com preços da sua cidade.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            <Button asChild>
              <Link to="/criar-conta">Criar conta</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/listas/nova">Montar minha lista</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Resumo</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Itens</span>
              <span className="font-medium">{list.items.length}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Economia estimada</span>
              <MaskedMoney
                className="font-medium"
                value={formatCurrency(list.expectedSavings)}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Atualizada</span>
              <span className="font-medium">{formatDateTime(list.updatedAt)}</span>
            </div>
          </CardContent>
        </Card>
      </aside>
    </section>
  );
}

export function ChecklistPage() {
  const { listId = '' } = useParams();
  const {
    lists,
    completeListCheckout,
    loadLatestOptimization,
    optimizationResults,
    reportListItemPriceMismatch,
    updateListItemPurchaseStatus,
  } = usePricely();
  const [error, setError] = useState<string | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [paidTotal, setPaidTotal] = useState('');
  const [isCompleting, setIsCompleting] = useState(false);
  const [reportItem, setReportItem] = useState<ShoppingListItem | null>(null);
  const [reportedPrice, setReportedPrice] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);
  const list = lists.find((entry) => entry.id === listId);
  const optimizationResult = optimizationResults[listId];
  const purchasedCount =
    list?.items.filter((item) => item.purchaseStatus === 'purchased').length ??
    0;
  const allItemsPurchased = Boolean(
    list && list.items.length > 0 && purchasedCount === list.items.length,
  );
  const checklistProgress = list?.items.length
    ? Math.round((purchasedCount / list.items.length) * 100)
    : 0;
  const selectionByItemId = new Map(
    optimizationResult?.selections.map((selection) => [
      selection.shoppingListItemId,
      selection,
    ]) ?? [],
  );
  const expectedTotal =
    list?.items.reduce((total, item) => {
      const selection = selectionByItemId.get(item.id);
      return total + (selection?.priceAmount ?? 0) * Math.max(1, item.quantity);
    }, 0) ?? 0;
  const itemsWithExpectedPrice =
    list?.items.filter((item) => selectionByItemId.has(item.id)).length ?? 0;
  const groupedChecklist = Array.from(
    (list?.items ?? [])
      .reduce(
        (groups, item) => {
          const selection = selectionByItemId.get(item.id);
          const storeName =
            selection?.establishmentName ??
            (optimizationResult ? 'Sem loja definida' : 'Conferência manual');
          const current = groups.get(storeName) ?? {
            storeName,
            neighborhood: selection?.establishmentNeighborhood,
            items: [] as ShoppingListItem[],
          };

          current.items.push(item);
          groups.set(storeName, current);

          return groups;
        },
        new Map<
          string,
          {
            storeName: string;
            neighborhood?: string;
            items: ShoppingListItem[];
          }
        >(),
      )
      .values(),
  );

  useQuery({
    queryKey: ['latest-optimization', list?.id],
    queryFn: () => (list ? loadLatestOptimization(list.id) : null),
    enabled: Boolean(list) && !optimizationResult,
    meta: { warnLabel: 'resultado mais recente indisponível' },
  });

  const toggleItem = async (
    itemId: string,
    purchaseStatus: 'pending' | 'purchased',
  ) => {
    setError(null);
    setPendingItemId(itemId);

    try {
      await updateListItemPurchaseStatus(
        listId,
        itemId,
        purchaseStatus === 'purchased' ? 'pending' : 'purchased',
      );
    } catch (toggleError) {
      setError(
        toggleError instanceof Error
          ? toggleError.message
          : 'Não foi possível atualizar o checklist.',
      );
    } finally {
      setPendingItemId(null);
    }
  };

  const expectedPriceForItem = (itemId: string) =>
    optimizationResult?.selections.find(
      (selection) => selection.shoppingListItemId === itemId,
    )?.priceAmount;

  const completeChecklist = async () => {
    setError(null);
    setIsCompleting(true);

    try {
      await completeListCheckout(
        listId,
        paidTotal.trim() ? Number(paidTotal.replace(',', '.')) : undefined,
      );
    } catch (completionError) {
      setError(
        completionError instanceof Error
          ? completionError.message
          : 'Não foi possível concluir a lista.',
      );
    } finally {
      setIsCompleting(false);
    }
  };

  const submitPriceReport = async () => {
    if (!reportItem) {
      return;
    }

    setError(null);
    const expectedPrice = expectedPriceForItem(reportItem.id);

    try {
      await reportListItemPriceMismatch(listId, reportItem.id, {
        expectedPrice,
        reportedPrice: reportedPrice.trim()
          ? Number(reportedPrice.replace(',', '.'))
          : undefined,
        reason: reportReason,
      });
      setReportSuccess(`Reporte registrado para ${reportItem.name}.`);
      setReportItem(null);
      setReportedPrice('');
      setReportReason('');
    } catch (reportError) {
      setError(
        reportError instanceof Error
          ? reportError.message
          : 'Não foi possível registrar o reporte de preço.',
      );
    }
  };

  return (
    <RequireAuthentication
      description="Entre para usar o checklist sincronizado durante a compra."
      title="Checklist protegido"
    >
      {!list ? (
        <Alert variant="destructive">
          <ShieldAlertIcon />
          <AlertTitle>Lista não encontrada</AlertTitle>
          <AlertDescription>
            Escolha uma lista válida para abrir o checklist.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
          <div className="grid gap-4 border-b border-border/70 pb-4 lg:grid-cols-[auto_minmax(0,1fr)_200px] lg:items-center">
            <Button asChild className="w-fit px-0" size="sm" variant="link">
              <Link to={`/listas/${list.id}`}>
                <ChevronRightIcon className="size-4 rotate-180" />
                Voltar
              </Link>
            </Button>
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Checklist de compras
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {list.name} · Modo:{' '}
                {optimizationModeCopy[list.lastMode]?.title ??
                  'Menor total na cidade'}
              </p>
            </div>
            <div className="rounded-lg border border-border/70 bg-card p-4">
              <div className="text-xl font-semibold tabular-nums">
                {purchasedCount} de {list.items.length}
              </div>
              <div className="text-xs text-muted-foreground">
                itens comprados
              </div>
              <div className="mt-3 h-2 rounded-full bg-muted">
                <div
                  className="h-2 rounded-full bg-[var(--ds-savings)]"
                  style={{ width: `${Math.max(8, checklistProgress)}%` }}
                />
              </div>
            </div>
          </div>

          {error ? (
            <Alert variant="destructive">
              <ShieldAlertIcon />
              <AlertTitle>Falha no checklist</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {reportSuccess ? (
            <Alert>
              <BadgeCheckIcon />
              <AlertTitle>Reporte recebido</AlertTitle>
              <AlertDescription>{reportSuccess}</AlertDescription>
            </Alert>
          ) : null}

          <div className="rounded-lg border border-[var(--ds-location-border)] bg-[var(--ds-location-soft)]/45 p-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-full bg-[var(--ds-location-soft)] text-[var(--ds-location)]">
                  <MapPinIcon className="size-5" />
                </div>
                <div>
                  <div className="font-semibold">Plano de compras</div>
                  <div className="text-sm text-muted-foreground">
                    {groupedChecklist.length}{' '}
                    {groupedChecklist.length === 1 ? 'parada' : 'paradas'} ·{' '}
                    {getCityById(list.cityId).name} ·{' '}
                    {optimizationResult
                      ? 'preços esperados carregados'
                      : 'conferência manual'}
                  </div>
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link to={`/otimizacao/${list.id}`}>
                  Ver otimização
                  <ExternalLinkIcon className="size-4" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid gap-4">
            {groupedChecklist.map((group, groupIndex) => (
              <section
                className="overflow-hidden rounded-lg border border-border/70 bg-card shadow-sm"
                key={group.storeName}
              >
                <div className="flex items-center justify-between gap-3 border-b border-border/70 p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                      {groupIndex + 1}
                    </div>
                    <div>
                      <h2 className="font-semibold">{group.storeName}</h2>
                      <p className="text-sm text-muted-foreground">
                        {group.neighborhood ?? getCityById(list.cityId).name}
                      </p>
                    </div>
                  </div>
                  <StatusBadge tone="savings">
                    {group.items.length}{' '}
                    {group.items.length === 1 ? 'item' : 'itens'}
                  </StatusBadge>
                </div>

                <div className="divide-y divide-border/70">
                  {group.items.map((item) => {
                    const checked = item.purchaseStatus === 'purchased';
                    const optimizationSelection = selectionByItemId.get(
                      item.id,
                    );
                    const expectedPrice = optimizationSelection?.priceAmount;
                    const optimizedVariantLabel =
                      optimizationSelection?.selectedVariantName ??
                      (item.optimizedProductVariantId
                        ? 'variante definida pela otimização'
                        : undefined);
                    const isReporting = reportItem?.id === item.id;

                    return (
                      <div key={item.id} className="grid gap-0">
                        <div
                          className={`grid gap-3 p-4 sm:grid-cols-[36px_64px_minmax(0,1fr)_150px_auto] sm:items-center ${
                            checked
                              ? 'bg-[var(--ds-savings-soft)]/25'
                              : 'bg-card'
                          }`}
                        >
                          <input
                            aria-label={`Marcar ${item.name} como comprado`}
                            checked={checked}
                            className="size-6 rounded"
                            disabled={pendingItemId === item.id}
                            onChange={() =>
                              void toggleItem(
                                item.id,
                                item.purchaseStatus ?? 'pending',
                              )
                            }
                            type="checkbox"
                          />
                          <img
                            alt={item.name}
                            className="size-16 rounded-md border border-border/70 object-cover"
                            src={resolveProductImage(item.imageUrl)}
                          />
                          <div className="min-w-0">
                            <div className="font-medium">{item.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {optimizedVariantLabel ??
                                `${item.quantity} ${item.unitLabel}`}
                            </div>
                            {expectedPrice !== undefined ? (
                              <div className="text-xs text-muted-foreground">
                                Preço previsto:{' '}
                                <MaskedMoney
                                  value={formatCurrency(expectedPrice)}
                                />
                              </div>
                            ) : null}
                            <div className="mt-2 flex flex-wrap gap-2">
                              <StatusBadge
                                tone={
                                  item.brandPreferenceMode === 'preferred'
                                    ? 'warning'
                                    : 'savings'
                                }
                              >
                                {describeBrandRule(
                                  item,
                                  item.brandPreferenceMode === 'exact'
                                    ? item.name
                                    : undefined,
                                )}
                              </StatusBadge>
                              <StatusBadge
                                family="queue"
                                status={checked ? 'completed' : 'queued'}
                              >
                                {checked ? 'Comprado' : 'Pendente'}
                              </StatusBadge>
                            </div>
                          </div>
                          <div className="text-sm sm:text-right">
                            <div className="font-semibold">
                              {expectedPrice !== undefined ? (
                                <MaskedMoney
                                  value={formatCurrency(expectedPrice)}
                                />
                              ) : (
                                'Sem preço'
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              cada
                            </div>
                            {optimizationSelection?.trustFactor !==
                            undefined ? (
                              <StatusBadge
                                family="trust"
                                status={
                                  optimizationSelection.trustFactor >= 75
                                    ? 'high'
                                    : 'medium'
                                }
                                className="mt-2"
                              >
                                {optimizationSelection.trustFactor}/100
                              </StatusBadge>
                            ) : null}
                          </div>
                          <Button
                            aria-label={`Reportar preço de ${item.name}`}
                            onClick={() => {
                              setReportItem(isReporting ? null : item);
                              setReportedPrice(
                                expectedPrice !== undefined
                                  ? String(expectedPrice).replace('.', ',')
                                  : '',
                              );
                              setReportReason('');
                            }}
                            size="sm"
                            type="button"
                            variant={isReporting ? 'secondary' : 'ghost'}
                          >
                            Reportar preço
                          </Button>
                        </div>

                        {isReporting ? (
                          <div className="grid gap-3 border-t border-[var(--ds-warning-border)] bg-[var(--ds-warning-soft)]/55 p-4">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 font-medium text-[var(--ds-warning)]">
                                <FlagIcon className="size-4" />
                                Preço diferente na gôndola
                              </div>
                              <Button
                                onClick={() => {
                                  setReportItem(null);
                                  setReportedPrice('');
                                  setReportReason('');
                                }}
                                size="sm"
                                type="button"
                                variant="link"
                              >
                                Desfazer
                              </Button>
                            </div>
                            <div className="grid gap-3 md:grid-cols-[180px_1fr_auto]">
                              <Field>
                                <FieldLabel>Preço encontrado</FieldLabel>
                                <Input
                                  inputMode="decimal"
                                  onChange={(event) =>
                                    setReportedPrice(event.target.value)
                                  }
                                  placeholder="Ex.: 21,90"
                                  value={reportedPrice}
                                />
                              </Field>
                              <Field>
                                <FieldLabel>Observação opcional</FieldLabel>
                                <Textarea
                                  onChange={(event) =>
                                    setReportReason(event.target.value)
                                  }
                                  placeholder="Ex.: etiqueta mostrava outro valor ou item indisponível"
                                  value={reportReason}
                                />
                              </Field>
                              <div className="flex items-end">
                                <Button
                                  onClick={submitPriceReport}
                                  type="button"
                                >
                                  Enviar reporte
                                </Button>
                              </div>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Obrigado. Vamos verificar e atualizar se
                              confirmado.
                            </p>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <div className="rounded-lg border border-border/70 bg-card p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-semibold">Resumo da compra</h2>
              <StatusBadge
                family="severity"
                status={allItemsPurchased ? 'healthy' : 'warning'}
              >
                {allItemsPurchased ? 'Completa' : 'Parcial'}
              </StatusBadge>
            </div>
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <div className="text-xs text-muted-foreground">
                  Itens comprados
                </div>
                <div className="mt-1 text-2xl font-semibold text-primary">
                  {purchasedCount} / {list.items.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">
                  Economia estimada
                </div>
                <div className="mt-1 text-2xl font-semibold text-[var(--ds-savings)]">
                  <MaskedMoney
                    value={formatCurrency(list.expectedSavings ?? 0)}
                  />
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">
                  Total esperado
                </div>
                <div className="mt-1 text-2xl font-semibold">
                  <MaskedMoney value={formatCurrency(expectedTotal)} />
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">
                  Cobertura dos itens
                </div>
                <div className="mt-1 text-2xl font-semibold">
                  {itemsWithExpectedPrice} de {list.items.length}
                </div>
              </div>
            </div>
          </div>

          {list.completedAt ? (
            <ActionPlaceholder
              icon={<UploadIcon className="size-5" />}
              title={
                list.paidTotal === undefined
                  ? 'Envie a nota desta compra'
                  : 'Compra concluída'
              }
              description={
                list.paidTotal === undefined
                  ? 'A lista foi concluída, mas ainda falta uma nota fiscal para validar os preços encontrados e liberar o histórico confiável.'
                  : 'Use a nota fiscal para validar os preços encontrados e melhorar a cobertura da cidade.'
              }
              primaryAction={<Link to="/notas">Enviar nota fiscal</Link>}
              secondaryAction={<Link to={`/listas/${list.id}`}>Ver lista</Link>}
            >
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                  Lista concluída em {formatDateTime(list.completedAt)}
                  {list.paidTotal !== undefined ? (
                    <>
                      {' '}
                      · total pago{' '}
                      <MaskedMoney value={formatCurrency(list.paidTotal)} />
                    </>
                  ) : (
                    ''
                  )}
                </p>
                <div className="grid gap-2 text-sm sm:grid-cols-3">
                  <StatusBadge tone="neutral">Envio recebido</StatusBadge>
                  <StatusBadge family="reward" status="eligible_pending">
                    Reward em processamento
                  </StatusBadge>
                  <StatusBadge family="reward" status="granted">
                    Reward validado após nota confiável
                  </StatusBadge>
                </div>
              </div>
            </ActionPlaceholder>
          ) : null}

          <StickyActionBar id="checklist-actions">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <ReceiptTextIcon className="size-5" />
              </div>
              <div>
                <div className="font-medium">Total pago opcional</div>
                <div className="text-sm text-muted-foreground">
                  Ajuda a aumentar a precisão, sem prometer reward antes da
                  validação da nota.
                </div>
              </div>
            </div>
            {!list.completedAt ? (
              <div className="flex flex-col gap-2 sm:min-w-[420px] sm:flex-row">
                <Input
                  inputMode="decimal"
                  onChange={(event) => setPaidTotal(event.target.value)}
                  placeholder="R$ 0,00"
                  value={paidTotal}
                />
                <Button
                  disabled={isCompleting || !allItemsPurchased}
                  onClick={completeChecklist}
                  type="button"
                >
                  <CheckCircle2Icon className="size-4" />
                  Concluir lista
                </Button>
              </div>
            ) : (
              <Button asChild>
                <Link to="/notas">Enviar nota fiscal</Link>
              </Button>
            )}
          </StickyActionBar>
        </div>
      )}
    </RequireAuthentication>
  );
}
