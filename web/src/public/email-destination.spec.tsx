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
import { resetPricely } from '@/test/pricely-mock';
import { TestQueryProvider } from '@/test/query-client';

const {
  fetchEmailDestination,
  requestEmailDestination,
  confirmEmailDestination,
} = vi.hoisted(() => ({
  fetchEmailDestination: vi.fn(),
  requestEmailDestination: vi.fn(),
  confirmEmailDestination: vi.fn(),
}));

vi.mock('@/app/api', () => ({
  fetchEmailDestination,
  requestEmailDestination,
  confirmEmailDestination,
}));
vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ConfirmEmailPage } from './confirm-email-page';
import { EmailDestinationSection } from './email-destination-section';

function renderAt(path: string) {
  return render(
    <TestQueryProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/configuracoes" element={<EmailDestinationSection />} />
          <Route path="/confirmar-email" element={<ConfirmEmailPage />} />
        </Routes>
      </MemoryRouter>
    </TestQueryProvider>,
  );
}

describe('e-mail de notificações', () => {
  beforeEach(() => resetPricely());
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('asks for the email, shows it pending and links the dev confirmation', async () => {
    fetchEmailDestination.mockResolvedValue(null);
    requestEmailDestination.mockResolvedValue({
      id: 'd1',
      email: 'ana@exemplo.com',
      status: 'pending',
      verificationToken: 'tok-123',
    });
    renderAt('/configuracoes');

    fireEvent.change(await screen.findByLabelText('E-mail para notificações'), {
      target: { value: 'ana@exemplo.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar confirmação' }));

    await waitFor(() =>
      expect(requestEmailDestination).toHaveBeenCalledWith(
        'tok',
        'ana@exemplo.com',
      ),
    );
    expect(await screen.findByText('ana@exemplo.com')).toBeTruthy();
    expect(screen.getByText('Aguardando confirmação')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: /link de confirmação/ })
        .getAttribute('href'),
    ).toBe('/confirmar-email?token=tok-123');
  });

  it('shows a verified email without the form', async () => {
    fetchEmailDestination.mockResolvedValue({
      id: 'd1',
      email: 'ana@exemplo.com',
      status: 'verified',
    });
    renderAt('/configuracoes');

    expect(await screen.findByText('Confirmado')).toBeTruthy();
    expect(screen.queryByLabelText('E-mail para notificações')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).toBeNull();
  });

  it('confirms only after the click and shows the confirmed email', async () => {
    confirmEmailDestination.mockResolvedValue({
      id: 'd1',
      email: 'ana@exemplo.com',
      status: 'verified',
    });
    renderAt('/confirmar-email?token=tok-123');

    expect(confirmEmailDestination).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e-mail' }));

    expect(await screen.findByText('E-mail confirmado')).toBeTruthy();
    expect(confirmEmailDestination).toHaveBeenCalledWith('tok-123');
    expect(screen.getByText(/ativas em ana@exemplo.com/)).toBeTruthy();
  });

  it('explains an invalid or used link', async () => {
    confirmEmailDestination.mockRejectedValue(
      Object.assign(new Error('Destino de email nao encontrado'), {
        status: 404,
      }),
    );
    renderAt('/confirmar-email?token=velho');

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e-mail' }));

    expect(await screen.findByText('Link inválido ou já usado')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Confirmar e-mail' }),
    ).toBeNull();
  });

  it('keeps the confirm button after a network or server failure', async () => {
    confirmEmailDestination.mockRejectedValue(
      Object.assign(new Error('Bad Gateway'), { status: 502 }),
    );
    renderAt('/confirmar-email?token=tok-123');

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e-mail' }));

    expect(await screen.findByText(/Tente de novo em instantes/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Confirmar e-mail' }),
    ).toBeTruthy();
    expect(screen.queryByText('Link inválido ou já usado')).toBeNull();
  });

  it('prefills the current email on resend and clears it to change', async () => {
    fetchEmailDestination.mockResolvedValue({
      id: 'd1',
      email: 'ana@exemplo.com',
      status: 'pending',
    });
    renderAt('/configuracoes');

    fireEvent.click(await screen.findByRole('button', { name: 'Reenviar' }));
    expect(
      (screen.getByLabelText('E-mail para notificações') as HTMLInputElement)
        .value,
    ).toBe('ana@exemplo.com');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Trocar e-mail' }),
    );
    expect(
      (screen.getByLabelText('E-mail para notificações') as HTMLInputElement)
        .value,
    ).toBe('');
  });

  it('does not offer the form when the email cannot be loaded', async () => {
    fetchEmailDestination.mockRejectedValue(new Error('offline'));
    renderAt('/configuracoes');

    expect(
      await screen.findByText(/Não foi possível carregar o e-mail/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('E-mail para notificações')).toBeNull();
  });

  it('treats a link without token as invalid', () => {
    renderAt('/confirmar-email');
    expect(screen.getByText('Link inválido ou já usado')).toBeTruthy();
  });
});
