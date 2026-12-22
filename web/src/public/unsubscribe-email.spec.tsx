// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { unsubscribeEmail } = vi.hoisted(() => ({ unsubscribeEmail: vi.fn() }));
vi.mock('@/app/api', () => ({ unsubscribeEmail }));

import { UnsubscribeEmailPage } from './unsubscribe-email-page';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/descadastrar-email" element={<UnsubscribeEmailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('descadastro de e-mail', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('waits for a click and unsubscribes from everything by default', async () => {
    unsubscribeEmail.mockResolvedValue({ status: 'unsubscribed' });
    renderAt('/descadastrar-email?token=u1');

    expect(unsubscribeEmail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Parar de receber' }));

    expect(
      await screen.findByText('Você não vai mais receber e-mails do Pricely.'),
    ).toBeTruthy();
    expect(unsubscribeEmail).toHaveBeenCalledWith('u1', 'all');
  });

  it('unsubscribes from one category only', async () => {
    unsubscribeEmail.mockResolvedValue({ status: 'verified' });
    renderAt('/descadastrar-email?token=u1');

    fireEvent.click(screen.getByLabelText('Só os avisos de preço'));
    fireEvent.click(screen.getByRole('button', { name: 'Parar de receber' }));

    expect(
      await screen.findByText('Os avisos de preço não vão mais por e-mail.'),
    ).toBeTruthy();
    expect(unsubscribeEmail).toHaveBeenCalledWith('u1', 'price_drop');
  });

  it('explains an unknown link', async () => {
    unsubscribeEmail.mockRejectedValue(
      Object.assign(new Error('Not Found'), { status: 404 }),
    );
    renderAt('/descadastrar-email?token=velho');

    fireEvent.click(screen.getByRole('button', { name: 'Parar de receber' }));

    expect(
      await screen.findByRole('heading', { name: 'Link inválido' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Parar de receber' }),
    ).toBeNull();
  });

  it('keeps the button for a retry after a network failure', async () => {
    unsubscribeEmail.mockRejectedValue(
      Object.assign(new Error('Bad Gateway'), { status: 502 }),
    );
    renderAt('/descadastrar-email?token=u1');

    fireEvent.click(screen.getByRole('button', { name: 'Parar de receber' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Parar de receber' }),
    ).toBeTruthy();
  });

  it('treats a link without token as invalid', () => {
    renderAt('/descadastrar-email');

    expect(screen.getByRole('heading', { name: 'Link inválido' })).toBeTruthy();
  });
});
