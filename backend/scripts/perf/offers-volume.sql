-- Volume para medir /regions/:slug/offers (#518, #529): 50 lojas, 2000 variantes, 25 ofertas por variante = 50k
-- ofertas em sao-paulo-sp. Rode sobre um banco migrado e com seed, NUNCA no de produção:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/perf/offers-volume.sql
BEGIN;
INSERT INTO "Establishment"(id,"brandName","unitName",cnpj,"cityName",neighborhood,"regionId","isActive","updatedAt")
SELECT gen_random_uuid(),'Vol','Loja Vol '||g,'VOL'||lpad(g::text,11,'0'),'São Paulo','Bairro '||g,r.id,true,now()
FROM generate_series(1,50) g, (SELECT id FROM "Region" WHERE slug='sao-paulo-sp') r;
INSERT INTO "CatalogProduct"(id,slug,name,category,"defaultUnit","isActive","updatedAt")
SELECT gen_random_uuid(),'vol-p-'||g,'Produto Vol '||g,'Categoria '||(g%12),'un',true,now() FROM generate_series(1,500) g;
INSERT INTO "ProductVariant"(id,"catalogProductId",slug,"displayName","isActive","updatedAt")
SELECT gen_random_uuid(),p.id,p.slug||'-v'||v,p.name||' v'||v,true,now()
FROM "CatalogProduct" p, generate_series(1,4) v WHERE p.slug LIKE 'vol-p-%';
INSERT INTO "ProductOffer"(id,"catalogProductId","productVariantId","establishmentId","displayName","packageLabel","priceAmount","availabilityStatus","confidenceLevel","sourceType","observedAt","isActive","updatedAt")
SELECT gen_random_uuid(),pv."catalogProductId",pv.id,e.id,pv."displayName",'1 un',round((5+random()*95)::numeric,2),'available',
  (ARRAY['high','medium','low'])[1+floor(random()*3)]::"OfferConfidenceLevel",'volume',now()-(random()*interval '30 days'),true,now()
FROM "ProductVariant" pv
-- pv.id IS NOT NULL amarra o subselect a cada variante: sem isso o Postgres sorteia as 25 lojas uma vez só.
CROSS JOIN LATERAL (SELECT id FROM "Establishment" WHERE "brandName"='Vol' AND pv.id IS NOT NULL ORDER BY random() LIMIT 25) e
WHERE pv.slug LIKE 'vol-p-%';
COMMIT;
ANALYZE;
