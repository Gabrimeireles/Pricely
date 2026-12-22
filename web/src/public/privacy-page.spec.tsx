// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { PrivacyPage } from './privacy-page';

describe('PrivacyPage', () => {
  it('lista os dados sensíveis que as lojas exigem declarar', () => {
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Política de Privacidade',
      }),
    ).toBeTruthy();
    for (const item of [
      'Localização:',
      'Câmera:',
      'Notificações:',
      'Notas fiscais:',
    ]) {
      expect(screen.getByText(item)).toBeTruthy();
    }
    expect(
      screen.getByRole('link', { name: 'Configurações' }).getAttribute('href'),
    ).toBe('/configuracoes');
  });
});
