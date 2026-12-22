// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pricely, resetPricely } from '@/test/pricely-mock';

const deleteAccount = vi.fn();

vi.mock('@/app/api', () => ({
  deleteAccount: (...args: unknown[]) => deleteAccount(...args),
}));
vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));

import { DeleteAccountSection } from './delete-account-section';
import { DeleteAccountPage } from './delete-account-page';

function renderSection() {
  render(
    <MemoryRouter initialEntries={['/configuracoes']}>
      <Routes>
        <Route path="/configuracoes" element={<DeleteAccountSection />} />
        <Route path="/entrar" element={<p>entrar</p>} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
  fireEvent.change(screen.getByLabelText('Senha atual'), {
    target: { value: 'minha-senha-1' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));
}

describe('exclusão de conta', () => {
  beforeEach(() => {
    deleteAccount.mockReset();
    resetPricely({ accessToken: 'token-1' });
  });
  afterEach(cleanup);

  it('exclui com a senha, desconecta e leva para a entrada', async () => {
    deleteAccount.mockResolvedValue(null);
    renderSection();

    await screen.findByText('entrar');
    expect(deleteAccount).toHaveBeenCalledWith('token-1', 'minha-senha-1');
    expect(pricely.signOut).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('pricely_sign_in_notice')).toBe(
      'Sua conta foi excluída.',
    );
  });

  it('senha errada mostra o erro e mantém a pessoa conectada', async () => {
    deleteAccount.mockRejectedValue(
      Object.assign(new Error('Senha incorreta.'), { status: 403 }),
    );
    renderSection();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Senha incorreta.',
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Excluir minha conta' }),
      ).toHaveProperty('disabled', false),
    );
    expect(pricely.signOut).not.toHaveBeenCalled();
  });

  it('muitas tentativas mostra a espera do servidor', async () => {
    deleteAccount.mockRejectedValue(
      Object.assign(
        new Error(
          'Muitas tentativas com senha errada. Tente de novo em 15 min.',
        ),
        {
          status: 429,
        },
      ),
    );
    renderSection();

    expect((await screen.findByRole('alert')).textContent).toContain('15 min');
    expect(pricely.signOut).not.toHaveBeenCalled();
  });

  it('sessão expirada desconecta e pede para entrar de novo', async () => {
    deleteAccount.mockRejectedValue(
      Object.assign(new Error('Unauthorized'), { status: 401 }),
    );
    renderSection();

    await screen.findByText('entrar');
    expect(pricely.signOut).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('pricely_sign_in_notice')).toBe(
      'Sua sessão expirou. Entre de novo para excluir a conta.',
    );
  });

  it('a página pública explica o caminho sem exigir login', () => {
    render(
      <MemoryRouter>
        <DeleteAccountPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Excluir a sua conta do Pricely',
    );
    expect(
      screen
        .getByRole('link', { name: 'Entre na sua conta' })
        .getAttribute('href'),
    ).toBe('/entrar');
  });
});
