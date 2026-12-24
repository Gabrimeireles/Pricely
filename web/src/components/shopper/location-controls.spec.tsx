// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { City } from '@/app/shopper-data';

import { CityDialog, RadiusSelect } from './location-controls';

const cities: City[] = [
  {
    id: 'sp',
    name: 'São Paulo · SP',
    status: 'active',
    stores: 5,
    district: '',
  },
  {
    id: 'cps',
    name: 'Campinas · SP',
    status: 'active',
    stores: 0,
    district: '',
  },
  {
    id: 'bh',
    name: 'Belo Horizonte · MG',
    status: 'activating',
    stores: 0,
    district: '',
  },
];

afterEach(cleanup);

function row(name: string) {
  const button = screen.getByText(name).closest('button');
  if (!button) throw new Error(`linha ${name} não encontrada`);
  return button;
}

describe('CityDialog', () => {
  it('não repete "Cidade ativa" em toda linha e marca só a escolhida', () => {
    render(
      <CityDialog
        open
        onOpenChange={() => {}}
        current={cities[0]}
        onPick={() => {}}
        items={cities}
      />,
    );

    expect(screen.queryByText('Cidade ativa')).toBeNull();
    expect(row('São Paulo · SP').getAttribute('aria-current')).toBe('true');
    expect(row('Campinas · SP').getAttribute('aria-current')).toBeNull();
    expect(
      within(row('Campinas · SP')).getByText('Sem lojas cadastradas ainda'),
    ).toBeTruthy();
    expect(
      within(row('São Paulo · SP')).getByText('5 lojas ativas'),
    ).toBeTruthy();
    expect(
      within(row('Belo Horizonte · MG')).getByText('Em ativação'),
    ).toBeTruthy();
  });
});

describe('RadiusSelect', () => {
  it('usa linguagem de comprador no gatilho', () => {
    render(<RadiusSelect radius={5} onChange={() => {}} />);
    const trigger = screen.getByRole('combobox', { name: 'Distância das lojas' });
    expect(trigger.textContent).toContain('Até 5 km');
  });
});
