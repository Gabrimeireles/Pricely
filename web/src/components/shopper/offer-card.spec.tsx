// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Offer } from '@/app/shopper-data';

import { OfferCard } from './offer-card';

const base: Offer = {
  id: 'arroz',
  title: 'Arroz Branco',
  pack: 'Camil · 5kg',
  image: '',
  store: 'Atacadão Mooca',
  distance: '2,1 km',
  price: 'R$ 24,89',
  save: 'R$ 3,20',
  trust: 'high',
  score: 95,
};

afterEach(cleanup);

describe('OfferCard', () => {
  it('mostra economia, rótulo neutro de preço e confiança sem número', () => {
    render(<OfferCard offer={base} />);
    expect(screen.getByText('Economize')).toBeTruthy();
    expect(screen.getByText('Preço na nota')).toBeTruthy();
    expect(screen.getByText('Confiança alta')).toBeTruthy();
    expect(screen.queryByText(/95/)).toBeNull();
  });

  it.each(['', 'R$ 0,00'])('esconde a caixa de economia quando vale %j', (save) => {
    render(<OfferCard offer={{ ...base, save }} />);
    expect(screen.queryByText('Economize')).toBeNull();
  });
});
