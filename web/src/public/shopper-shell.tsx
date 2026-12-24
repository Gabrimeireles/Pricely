import { createContext, useCallback, useContext, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BellIcon,
  CheckCheck,
  ChevronDownIcon,
  CheckCircle2Icon,
  ClockIcon,
  CoinsIcon,
  HomeIcon,
  ListChecksIcon,
  LogOutIcon,
  MenuIcon,
  MapPinIcon,
  MoonIcon,
  ReceiptTextIcon,
  SettingsIcon,
  SparklesIcon,
  StoreIcon,
  SunIcon,
  TagsIcon,
  ZapIcon,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';

import pricelyIcon from '@/assets/pricely-icon.png';
import { StatusBadge } from '@/components/design-system';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { CITIES, type City } from '@/app/shopper-data';
import {
  markAllNotificationsRead,
  type UserNotificationResponse,
} from '@/app/api';
import { usePricely } from '@/app/pricely-context';
import { useMountEffect } from '@/hooks/use-mount-effect';
import { notificationsKey, useNotifications } from '@/app/queries';
import { useTheme } from '@/app/theme-context';

import { CityDialog, CoverageDialog, RadiusSelect } from '@/components/shopper/location-controls';

type LocationSource = 'browser_geolocation' | 'postal_code_fallback' | 'manual' | null;

type LocationCtx = {
  city: City;
  radius: number;
  locationSource: LocationSource;
  postalCode: string | null | undefined;
  locationLabel: string | null;
  storeCount: number | null;
  setCity: (c: City) => void;
  setRadius: (km: number) => void;
  openCity: () => void;
  openCoverage: () => void;
  openLocationPrompt: () => void;
};
const Ctx = createContext<LocationCtx | null>(null);
export function useLocationCtx() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLocationCtx must be used within ShopperShell');
  return v;
}

const NAV = [
  { to: '/', label: 'Início', icon: HomeIcon, end: true },
  { to: '/listas', label: 'Minha lista', icon: ListChecksIcon },
  { to: '/ofertas', label: 'Ofertas', icon: TagsIcon },
  { to: '/lojas', label: 'Lojas', icon: StoreIcon },
  { to: '/cupons', label: 'Cupons', icon: CoinsIcon },
  { to: '/notas', label: 'Notas fiscais', icon: ReceiptTextIcon },
  { to: '/historico', label: 'Histórico', icon: ClockIcon },
  { to: '/configuracoes', label: 'Configurações', icon: SettingsIcon },
];

function SidebarFooter() {
  const { profile, isAuthenticated } = usePricely();
  const isPremium = isAuthenticated && profile.entitlementPlan === 'premium';
  const credits = profile.availableOptimizationTokens;

  if (isPremium) {
    return (
      <div data-slot="sidebar-footer" className="mt-auto rounded-2xl border border-[var(--ds-primary-soft)] bg-[var(--ds-primary-soft)]/40 p-4">
        <div className="flex items-center gap-2">
          <SparklesIcon className="size-4 text-primary" />
          <span className="font-heading text-sm font-bold text-primary">Pricely Plus ativo</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ZapIcon className="size-3.5 text-primary" />
          <span>{credits} {credits === 1 ? 'crédito' : 'créditos'} de lista</span>
        </div>
      </div>
    );
  }

  // Sem promo enquanto o Premium não estiver à venda: o botão não levava a lugar nenhum.
  return null;
}

function Sidebar() {
  return (
    <aside data-slot="sidebar" className="hidden w-[236px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-card p-3.5 lg:flex">
      <div data-slot="sidebar-header" className="px-2 pb-4 pt-1">
        <img src={pricelyIcon} alt="Pricely" className="h-7" />
      </div>
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          data-sidebar="menu-button"
          className={({ isActive }) =>
            cn(
              'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-[var(--ds-primary-soft)] font-semibold text-primary before:absolute before:-left-3.5 before:top-1/2 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded before:bg-primary'
                : 'text-foreground hover:bg-muted',
            )
          }
        >
          <n.icon className="size-[19px]" />
          <span>{n.label}</span>
        </NavLink>
      ))}
      <SidebarFooter />
    </aside>
  );
}

const MOBILE_NAV = [
  { to: '/', label: 'Início', icon: HomeIcon, end: true },
  { to: '/listas', label: 'Lista', icon: ListChecksIcon },
  { to: '/ofertas', label: 'Ofertas', icon: TagsIcon },
  { to: '/notas', label: 'Notas', icon: ReceiptTextIcon },
];
// O que não cabe na barra inferior: tudo do NAV que não está nela.
const MORE_NAV = NAV.filter((n) => !MOBILE_NAV.some((m) => m.to === n.to));

function MobileNav() {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {MOBILE_NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          className={({ isActive }) =>
            cn(
              'flex min-h-[56px] min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors',
              isActive ? 'font-semibold text-primary' : 'text-muted-foreground hover:text-foreground',
            )
          }
        >
          <n.icon className="size-[22px]" />
          <span>{n.label}</span>
        </NavLink>
      ))}
      <MoreMenu />
    </nav>
  );
}

function MoreMenu() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const active = MORE_NAV.some((n) => pathname.startsWith(n.to));
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className={cn(
          'flex min-h-[56px] min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors',
          active ? 'font-semibold text-primary' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <MenuIcon className="size-[22px]" />
        <span>Mais</span>
      </SheetTrigger>
      <SheetContent side="bottom" className="pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <SheetHeader>
          <SheetTitle>Mais</SheetTitle>
        </SheetHeader>
        <div className="grid gap-1 px-4">
          {MORE_NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 items-center gap-3 rounded-xl px-3 text-base font-medium',
                  isActive ? 'bg-[var(--ds-primary-soft)] text-primary' : 'text-foreground hover:bg-muted',
                )
              }
            >
              <n.icon className="size-5" />
              {n.label}
            </NavLink>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const DESKTOP_QUERY = '(min-width: 1024px)';
function subscribeDesktop(onChange: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}
// Abaixo de lg a barra inferior ocupa o canto de baixo: o aviso sobe para o topo.
function useIsDesktop() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => true);
}

function CloseOnOutsideClick({ containerRef, onClose }: { containerRef: RefObject<HTMLElement | null>; onClose: () => void }) {
  useMountEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  });
  return null;
}

function SilentGpsSync({ onPosition }: { onPosition: (coords: GeolocationCoordinates) => void }) {
  useMountEffect(() => {
    if (gpsSyncedThisPageLoad || !navigator.geolocation || !navigator.permissions) return;
    gpsSyncedThisPageLoad = true;
    void navigator.permissions.query({ name: 'geolocation' }).then((status) => {
      if (status.state !== 'granted') return;
      navigator.geolocation.getCurrentPosition(
        (pos) => onPosition(pos.coords),
        (error) => console.warn('GPS silencioso indisponível', error.message),
        { enableHighAccuracy: false, maximumAge: 60_000, timeout: 5_000 },
      );
    });
  });
  return null;
}

let gpsSyncedThisPageLoad = false;

function NotificationBell({ accessToken }: { accessToken: string | null }) {
  const notifications = useNotifications();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);


  const unread = notifications.filter((n) => !n.readAt).length;
  const markAllRead = () =>
    queryClient.setQueryData<UserNotificationResponse[]>(notificationsKey(accessToken), (ns) =>
      ns?.map((n) => ({ ...n, readAt: new Date().toISOString() })),
    );

  function handleOpen() {
    setOpen((v) => !v);
    if (!open && unread > 0 && accessToken) {
      markAllNotificationsRead(accessToken)
        .then(markAllRead)
        .catch(() => toast.error('Não foi possível marcar as notificações como lidas.'));
    }
  }

  return (
    <div className="relative" ref={panelRef}>
      <Button variant="ghost" size="icon" aria-label="Notificações" className="relative" onClick={handleOpen}>
        <BellIcon className="size-5" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full border-2 border-card bg-[var(--ds-critical)] text-xs font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Button>

      {open && <CloseOnOutsideClick containerRef={panelRef} onClose={() => setOpen(false)} />}
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="font-heading text-sm font-bold">Notificações</span>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (accessToken) {
                    markAllNotificationsRead(accessToken)
                      .then(markAllRead)
                      .catch(() => toast.error('Não foi possível marcar as notificações como lidas.'));
                  }
                }}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <CheckCheck className="size-3.5" /> Marcar todas como lidas
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhuma notificação ainda.
              </div>
            ) : (
              notifications.slice(0, 10).map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'border-b border-border px-4 py-3 last:border-0',
                    !n.readAt && 'bg-[var(--ds-primary-soft)]/40',
                  )}
                >
                  <div className="flex items-start gap-2">
                    {!n.readAt && (
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                    )}
                    <div className={cn('min-w-0', n.readAt && 'pl-3.5')}>
                      <div className="text-sm font-semibold">{n.title}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{n.message}</div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function formatCEPDisplay(cep: string | null | undefined) {
  if (!cep) return null;
  const d = cep.replace(/\D/g, '');
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function LocationStatusLabel({
  source,
  postalCode,
  onAdd,
}: {
  source: LocationSource;
  postalCode?: string | null;
  onAdd: () => void;
}) {
  const cepLabel = formatCEPDisplay(postalCode);

  if (source) {
    const label = cepLabel ? `CEP ${cepLabel}` : 'Localização ativa';
    return (
      <button
        type="button"
        onClick={onAdd}
        className="hidden items-center gap-1.5 text-sm text-[var(--ds-savings)] underline-offset-2 hover:underline md:inline-flex"
      >
        <MapPinIcon className="size-3.5" />
        {label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onAdd}
      className="hidden text-sm font-medium text-primary underline-offset-2 hover:underline md:inline"
    >
      Adicionar localização
    </button>
  );
}

function Topbar() {
  const navigate = useNavigate();
  const { city, radius, setRadius, locationSource, postalCode, locationLabel, storeCount, openCity, openLocationPrompt } = useLocationCtx();
  const { signOut, currentUser, isAuthenticated, accessToken } = usePricely();
  const { theme, toggleTheme } = useTheme();

  const initials = currentUser?.displayName
    ? currentUser.displayName.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
    : 'U';

  const cityDisplay = locationLabel ?? city.name;

  function handleSignOut() {
    signOut();
    navigate('/entrar');
  }

  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-card px-3 py-2 md:flex-wrap md:gap-3.5 md:px-7 md:py-3">
      <Button variant="outline" onClick={openCity} className="h-[42px] min-w-0 max-w-[55%] gap-2 rounded-xl text-base font-semibold md:max-w-none">
        <MapPinIcon className="size-[17px] shrink-0 text-primary" />
        <span className="min-w-0 truncate">{cityDisplay}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </Button>
      <div className="hidden md:block">
        <RadiusSelect radius={radius} onChange={setRadius} />
      </div>
      <LocationStatusLabel source={locationSource} postalCode={postalCode} onAdd={openLocationPrompt} />
      {locationSource && storeCount !== null && storeCount > 0 && (
        <StatusBadge tone="savings" icon={CheckCircle2Icon} label={`${storeCount} loja${storeCount !== 1 ? 's' : ''} próxima${storeCount !== 1 ? 's' : ''}`} />
      )}
      {locationSource && storeCount === 0 && (
        <StatusBadge tone="warning" icon={CheckCircle2Icon} label="Sem lojas próximas" />
      )}

      <div className="ml-auto flex shrink-0 items-center gap-1 md:gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
          className="size-9 rounded-xl text-muted-foreground"
        >
          {theme === 'dark' ? <SunIcon className="size-[18px]" /> : <MoonIcon className="size-[18px]" />}
        </Button>
        {isAuthenticated && <NotificationBell accessToken={accessToken} />}
        {isAuthenticated ? (
          <div className="flex items-center gap-1 md:gap-2.5">
            <Avatar className="size-9">
              <AvatarImage src="" alt={currentUser?.displayName ?? 'Usuário'} />
              <AvatarFallback className="bg-[var(--ds-primary-soft)] text-primary">{initials}</AvatarFallback>
            </Avatar>
            <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sair" className="size-9 text-muted-foreground md:hidden">
              <LogOutIcon className="size-[18px]" />
            </Button>
            <Button variant="ghost" size="sm" onClick={handleSignOut} className="hidden text-muted-foreground md:inline-flex">
              Sair
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => navigate('/entrar')}>
            Entrar
          </Button>
        )}
      </div>
    </header>
  );
}

const PROTECTED_PREFIXES = ['/listas', '/notas', '/historico', '/configuracoes'];

function regionToCity(r: { id: string; name: string; stateCode: string; activeStoreCount: number }): City {
  return {
    id: r.id,
    name: `${r.name} · ${r.stateCode}`,
    stores: r.activeStoreCount,
    status: 'active',
    district: 'Centro',
  };
}

function CEPInput({ onConfirm, onCancel }: { onConfirm: (cep: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState('');

  function formatCEP(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
  }

  const digits = value.replace(/\D/g, '');
  const valid = digits.length === 8;

  return (
    <div className="mt-2 flex flex-col gap-3">
      <input
        autoFocus
        type="text"
        inputMode="numeric"
        placeholder="00000-000"
        value={value}
        onChange={(e) => setValue(formatCEP(e.target.value))}
        onKeyDown={(e) => e.key === 'Enter' && valid && onConfirm(digits)}
        className="h-[44px] rounded-xl border border-border bg-background px-4 text-center text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-primary/30"
      />
      <Button onClick={() => onConfirm(digits)} disabled={!valid} className="w-full">
        Confirmar CEP
      </Button>
      <button type="button" onClick={onCancel} className="text-sm text-muted-foreground hover:text-foreground">
        Voltar
      </button>
    </div>
  );
}

export function ShopperShell() {
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const {
    isAuthenticated,
    isBootstrapping,
    cityId,
    cities,
    locationPreferences,
    locationPreferencesLoaded,
    saveBrowserLocation,
    savePostalCodeLocation,
    setCityId,
  } = usePricely();

  const mustSignIn =
    !isBootstrapping && !isAuthenticated && PROTECTED_PREFIXES.some((p) => location.pathname.startsWith(p));

  const activeRegion = cities.find((c) => c.id === (cityId ?? cities[0]?.id)) ?? cities[0];
  const defaultCity = activeRegion ? regionToCity(activeRegion) : CITIES[0];
  const city = defaultCity;
  const [radius, setRadius] = useState(5);

  const activeLocation = locationPreferences.find(
    (p) => p.isDefault && p.regionSlug === cityId,
  ) ?? null;

  const savedRadius = activeLocation?.coverageRadiusKm;
  const [syncedRadius, setSyncedRadius] = useState(savedRadius);
  if (savedRadius !== syncedRadius) {
    setSyncedRadius(savedRadius);
    if (savedRadius) setRadius(savedRadius);
  }

  const [cityOpen, setCityOpen] = useState(false);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [locationPromptOpen, setLocationPromptOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [cepMode, setCepMode] = useState(false);
  const [dismissedForCity, setDismissedForCity] = useState<string | null>(() => {
    try { return sessionStorage.getItem('pricely_dismissed_loc_city'); } catch { return null; }
  });

  function rememberLocationDismissed(forCityId: string) {
    setDismissedForCity(forCityId);
    try { sessionStorage.setItem('pricely_dismissed_loc_city', forCityId); } catch { /* ignore */ }
  }

  // Diálogos abrem quando a condição passa a valer (abrir de novo depende de ela cair e voltar).
  const shouldPromptCity = !isBootstrapping && isAuthenticated && !cityId && cities.length > 0;
  const [promptedCity, setPromptedCity] = useState(false);
  if (shouldPromptCity !== promptedCity) {
    setPromptedCity(shouldPromptCity);
    if (shouldPromptCity) setCityOpen(true);
  }

  const shouldPromptLocation =
    locationPreferencesLoaded && isAuthenticated && Boolean(cityId) && !activeLocation && dismissedForCity !== cityId;
  const [promptedLocation, setPromptedLocation] = useState(false);
  if (shouldPromptLocation !== promptedLocation) {
    setPromptedLocation(shouldPromptLocation);
    if (shouldPromptLocation) setLocationPromptOpen(true);
  }

  const canSyncGps = isAuthenticated && !isBootstrapping && Boolean(cityId);
  const syncGpsPosition = (coords: GeolocationCoordinates) =>
    void saveBrowserLocation({
      latitude: coords.latitude,
      longitude: coords.longitude,
      coverageRadiusKm: activeLocation?.coverageRadiusKm ?? radius,
    });

  // Boas-vindas em um único diálogo: quem escolhe a primeira cidade não recebe o prompt de localização em seguida.
  // A localização continua disponível depois pelo "Adicionar localização" do cabeçalho.
  const handleCityPick = useCallback((c: City) => {
    if (!cityId) rememberLocationDismissed(c.id);
    void setCityId(c.id);
  }, [cityId, setCityId]);

  const handleRadiusChange = useCallback((km: number) => {
    setRadius(km);
    if (!activeLocation) return;
    if (activeLocation.locationSource === 'browser_geolocation' &&
        activeLocation.latitude && activeLocation.longitude) {
      void saveBrowserLocation({ latitude: activeLocation.latitude, longitude: activeLocation.longitude, coverageRadiusKm: km });
    } else if (activeLocation.locationSource === 'postal_code_fallback' && activeLocation.postalCode) {
      void savePostalCodeLocation({ postalCode: activeLocation.postalCode, coverageRadiusKm: km });
    }
  }, [activeLocation, saveBrowserLocation, savePostalCodeLocation]);

  const requestBrowserLocation = () => {
    if (!navigator.geolocation) {
      setLocationPromptOpen(false);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void saveBrowserLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          coverageRadiusKm: radius,
        }).finally(() => {
          setLocating(false);
          setLocationPromptOpen(false);
        });
      },
      () => {
        setLocating(false);
        setLocationPromptOpen(false);
      },
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 8_000 },
    );
  };

  const handleCEPConfirm = (postalCode: string) => {
    setCepMode(false);
    setLocating(true);
    void savePostalCodeLocation({ postalCode, coverageRadiusKm: radius }).finally(() => {
      setLocating(false);
      setLocationPromptOpen(false);
    });
  };

  function closeLocationPrompt() {
    setLocationPromptOpen(false);
    setCepMode(false);
  }

  function dismissLocationPrompt() {
    setLocationPromptOpen(false);
    setCepMode(false);
    if (cityId) rememberLocationDismissed(cityId);
  }

  const cityItems = cities.map(regionToCity);
  const locationSource: LocationSource = activeLocation?.locationSource ?? null;
  const postalCode = activeLocation?.postalCode ?? null;
  const locationLabel = activeLocation?.label && activeLocation.label !== 'Local atual' ? activeLocation.label : null;
  const storeCount = activeLocation?.activeEstablishmentCount ?? null;

  const ctx = useMemo<LocationCtx>(
    () => ({
      city,
      radius,
      locationSource,
      postalCode,
      locationLabel,
      storeCount,
      setCity: handleCityPick,
      setRadius: handleRadiusChange,
      openCity: () => setCityOpen(true),
      openCoverage: () => setCoverageOpen(true),
      openLocationPrompt: () => { setCepMode(false); setLocationPromptOpen(true); },
    }),
    [city, radius, locationSource, postalCode, locationLabel, storeCount, handleCityPick, handleRadiusChange],
  );

  if (mustSignIn) return <Navigate to="/entrar" replace />;

  return (
    <Ctx.Provider value={ctx}>
      {canSyncGps && <SilentGpsSync onPosition={syncGpsPosition} />}
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow"
      >
        Pular para o conteúdo
      </a>
      <div className="flex h-screen overflow-hidden bg-background text-foreground">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar />
          <main id="conteudo" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
            <div className="mx-auto max-w-[1280px] px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-7 lg:pb-14">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
      <MobileNav />

      <Dialog open={locationPromptOpen} onOpenChange={closeLocationPrompt}>
        <DialogContent className="max-w-sm rounded-3xl text-center">
          <DialogHeader className="items-center">
            <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-[var(--ds-primary-soft)]">
              <MapPinIcon className="size-6 text-primary" />
            </div>
            <DialogTitle className="font-heading text-lg">
              {cepMode ? 'Informe seu CEP' : activeLocation ? 'Atualizar localização' : 'Encontrar lojas próximas'}
            </DialogTitle>
            {!cepMode && (
              <DialogDescription>
                {activeLocation
                  ? 'Você pode atualizar sua localização a qualquer momento.'
                  : 'Informe onde você está para ver preços e lojas perto de você.'}
              </DialogDescription>
            )}
          </DialogHeader>

          {cepMode ? (
            <CEPInput
              onConfirm={handleCEPConfirm}
              onCancel={() => setCepMode(false)}
            />
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              <Button onClick={requestBrowserLocation} disabled={locating} className="w-full">
                {locating ? 'Detectando…' : 'Detectar localização automaticamente'}
              </Button>
              <Button
                variant="outline"
                className="w-full"
                disabled={locating}
                onClick={() => setCepMode(true)}
              >
                Informar CEP
              </Button>
              <Button
                variant="ghost"
                className="w-full text-muted-foreground"
                onClick={() => { closeLocationPrompt(); setCityOpen(true); }}
              >
                Escolher cidade manualmente
              </Button>
              {!activeLocation && (
                <button
                  type="button"
                  onClick={dismissLocationPrompt}
                  className="text-sm text-muted-foreground hover:text-foreground"
                >
                  Agora não
                </button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <CityDialog open={cityOpen} onOpenChange={setCityOpen} current={city} onPick={handleCityPick} items={cityItems} />
      <CoverageDialog open={coverageOpen} onOpenChange={setCoverageOpen} city={city} radius={radius} />
      <Toaster position={isDesktop ? 'bottom-right' : 'top-center'} richColors />
    </Ctx.Provider>
  );
}
