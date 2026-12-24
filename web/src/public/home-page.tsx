import { useNavigate } from 'react-router-dom';
import {
  ArrowRightIcon,
  Clock3Icon,
  ListChecksIcon,
  MapPinIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
} from 'lucide-react';
import { StatusBadge } from '@/components/design-system';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { OfferCard } from '@/components/shopper/offer-card';
import { StoreMap } from '@/components/shopper/store-map';
import { SectionTitle } from '@/components/shopper/section';
import { StatCard } from '@/components/shopper/stat-card';
import { usePricely } from '@/app/pricely-context';
import { useCoveragePreview, useRegionOffers } from '@/app/queries';

import { useLocationCtx } from './shopper-shell';

export function HomePage() {
  const navigate = useNavigate();
  const { city, radius, openCoverage } = useLocationCtx();
  const { lists, cityId, locationPreferences } = usePricely();
  const { offers, isLoading: offersLoading } = useRegionOffers({ pageSize: 4, radius, useLocation: true });
  const coverage = useCoveragePreview({ radius });
  const mapEstablishments = coverage.establishments;
  const storeCount = coverage.storeCount ?? city.stores;

  const activeLocation = locationPreferences.find(
    (p) => p.isDefault && p.regionSlug === cityId,
  ) ?? null;
  const mapCenter = activeLocation?.latitude && activeLocation?.longitude
    ? { lat: activeLocation.latitude, lng: activeLocation.longitude }
    : null;



  const latestList = lists[0];
  const savings = latestList?.expectedSavings ?? 0;
  const itemCount = latestList?.items.length ?? 0;
  const optimizedCount = latestList?.items.filter((i) => i.optimizedProductVariantId).length ?? 0;

  return (
    <div className="grid items-start gap-5">
      <div className="stagger grid gap-5">
        {/* hero */}
        <div className="bg-brand-band overflow-hidden rounded-3xl px-7 py-6 text-white">
          <div className="flex flex-wrap items-center gap-6">
            <div className="min-w-60 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold opacity-85">
                <SparklesIcon className="size-3.5 text-[var(--ds-savings-border)]" /> Próximo melhor passo
              </div>
              <h1 className="mt-1.5 font-heading text-3xl font-bold tracking-tight text-balance">
                Continue sua lista e otimize preços
              </h1>
              <p className="mt-1.5 text-sm opacity-90">
                {latestList
                  ? `Sua lista "${latestList.name}" tem ${itemCount} ${itemCount === 1 ? 'item' : 'itens'}. A última otimização economizou R$ ${savings.toFixed(2).replace('.', ',')}.`
                  : 'Crie sua primeira lista e descubra quanto você pode economizar.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {latestList ? (
                  <Button
                    onClick={() => navigate(`/otimizacao/${latestList.id}`)}
                    className="h-11 rounded-xl bg-white px-5 font-bold text-primary hover:bg-white/90"
                  >
                    Otimizar agora <ArrowRightIcon className="size-4" />
                  </Button>
                ) : (
                  <Button
                    onClick={() => navigate('/listas/nova')}
                    className="h-11 rounded-xl bg-white px-5 font-bold text-primary hover:bg-white/90"
                  >
                    Criar lista <ArrowRightIcon className="size-4" />
                  </Button>
                )}
                <Button
                  onClick={() => navigate('/listas')}
                  variant="outline"
                  className="h-11 rounded-xl border-white/40 bg-transparent font-semibold text-white hover:bg-white/10 hover:text-white"
                >
                  Ver minhas listas
                </Button>
              </div>
            </div>
            {savings > 0 && (
              <div className="px-1.5 text-center">
                <div className="text-xs opacity-80">Economia estimada</div>
                <div className="font-heading text-4xl font-extrabold leading-tight text-[var(--ds-savings-border)]">
                  R$ {savings.toFixed(2).replace('.', ',')}
                </div>
                <div className="text-xs opacity-80">última lista otimizada</div>
              </div>
            )}
          </div>
        </div>

        {/* stats: só com lista ativa; as lojas por perto já aparecem no cartão do mapa */}
        {latestList && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <StatCard
                icon={<ListChecksIcon />}
                label="Itens na lista"
                value={`${optimizedCount} de ${itemCount}`}
                sub="lista ativa"
                deltaTone="neutral"
              />
              <StatCard
                icon={<ShieldCheckIcon />}
                label="Status"
                value={latestList.latestOptimizationStatus === 'completed' ? 'Otimizada' : 'Pendente'}
                delta={latestList.latestOptimizationStatus === 'completed' ? 'pronta' : undefined}
              />
          </div>
        )}

        {/* list + coverage */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="rounded-2xl p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--ds-neutral-soft)] text-primary">
                <ListChecksIcon className="size-[19px]" />
              </span>
              <div className="flex-1">
                <div className="text-xs text-muted-foreground">Lista ativa</div>
                <div className="font-heading text-lg font-bold">
                  {latestList?.name ?? 'Nenhuma lista'}
                </div>
              </div>
              {latestList && (
                <StatusBadge
                  family="queue"
                  status={latestList.latestOptimizationStatus ?? 'queued'}
                  icon={Clock3Icon}
                  tone="savings"
                />
              )}
            </div>
            {latestList && (
              <>
                <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[var(--ds-neutral-soft)]">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: itemCount ? `${(optimizedCount / itemCount) * 100}%` : '0%' }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-xs">
                  <span className="text-primary">{itemCount} {itemCount === 1 ? 'item' : 'itens'} na lista</span>
                  <span className="text-muted-foreground">
                    {latestList.latestOptimizationStatus === 'completed' ? 'Otimizada' : 'Pronta para otimizar'}
                  </span>
                </div>
              </>
            )}
            {latestList && (
              <div className="mt-4 flex gap-2.5">
                <Button variant="secondary" onClick={() => navigate('/listas')}>Ver lista</Button>
                <Button variant="ghost" onClick={() => navigate(`/listas/${latestList.id}`)}>Editar itens</Button>
              </div>
            )}
          </Card>

          <Card className="rounded-2xl p-5">
            <div className="mb-3.5 flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--ds-location-soft)] text-[var(--ds-location)]">
                <MapPinIcon className="size-[19px]" />
              </span>
              <div className="flex-1">
                <div className="text-xs text-muted-foreground">Lojas perto de você</div>
                <div className="font-heading text-lg font-bold">{storeCount} {storeCount === 1 ? 'loja' : 'lojas'} em até {radius} km</div>
              </div>
              <StatusBadge tone="location">Até {radius} km</StatusBadge>
            </div>
            <StoreMap height={150} center={mapCenter} radiusKm={radius} establishments={mapEstablishments} />
            <Button variant="outline" onClick={openCoverage} className="mt-3 w-full rounded-xl text-primary">
              <MapPinIcon className="size-[15px]" /> Ver mapa completo
            </Button>
          </Card>
        </div>

        {/* offers */}
        <div>
          <SectionTitle action="Ver todas as ofertas" onAction={() => navigate('/ofertas')}>
            {activeLocation?.latitude ? `Ofertas próximas (${radius} km)` : 'Ofertas recomendadas para você'}
          </SectionTitle>
          {offersLoading && offers.length === 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-40 rounded-2xl" />
              ))}
            </div>
          ) : offers.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center text-muted-foreground">
              <StoreIcon className="size-8 opacity-30" />
              <p className="text-sm">
                {activeLocation?.latitude
                  ? `Nenhuma oferta encontrada no raio de ${radius} km`
                  : 'Nenhuma oferta disponível no momento'}
              </p>
              {!activeLocation?.latitude && (
                <p className="text-xs opacity-70">Configure sua localização para ver ofertas próximas</p>
              )}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {offers.map((o) => (
                <OfferCard key={o.id} offer={o} onClick={() => navigate('/ofertas')} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
