// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationPreferencesResponse } from '@/app/api';
import { resetPricely } from '@/test/pricely-mock';
import { TestQueryProvider } from '@/test/query-client';

const {
  fetchNotificationPreferences,
  updateNotificationPreferences,
  requestEmailDestination,
  toast,
} = vi.hoisted(() => ({
  fetchNotificationPreferences: vi.fn(),
  updateNotificationPreferences: vi.fn(),
  requestEmailDestination: vi.fn(),
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/app/api', () => ({
  fetchNotificationPreferences,
  updateNotificationPreferences,
  fetchEmailDestination: vi.fn().mockResolvedValue(null),
  requestEmailDestination,
}));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/app/pricely-context', () => import('@/test/pricely-mock'));
vi.mock('./shopper-shell', () => ({
  useLocationCtx: () => ({
    city: {
      id: 'sp',
      name: 'São Paulo, SP',
      status: 'active',
      stores: 6,
      district: 'Centro',
    },
    openCity: vi.fn(),
    openCoverage: vi.fn(),
  }),
}));

import { SettingsPage } from './settings-page';

const prefs: NotificationPreferencesResponse = {
  inAppEnabled: true,
  priceDropsEnabled: true,
  receiptOutcomesEnabled: true,
  optimizationReadyEnabled: true,
  emailEnabled: false,
  pushEnabled: false,
  quietHoursEnabled: false,
  quietHoursStartMinute: null,
  quietHoursEndMinute: null,
  quietHoursTimezone: null,
};

// Radix Select abre pelo teclado no jsdom (o ponteiro precisa de APIs que o jsdom não tem)
// e rola até a opção marcada, que o jsdom não implementa.
Element.prototype.scrollIntoView = vi.fn();
async function pick(trigger: string, option: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name: trigger }), {
    key: 'Enter',
  });
  fireEvent.click(await screen.findByRole('option', { name: option }));
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>,
    { wrapper: TestQueryProvider },
  );

describe('SettingsPage notification channels', () => {
  beforeEach(() => {
    resetPricely();
    fetchNotificationPreferences.mockResolvedValue(prefs);
    updateNotificationPreferences.mockImplementation(async (_token, input) => ({
      ...prefs,
      ...input,
    }));
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('dá nome acessível ao interruptor de ocultar valores e rotula o mapa', async () => {
    renderPage();
    expect(
      await screen.findByRole('switch', { name: 'Ocultar valores' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver mapa/ })).toBeTruthy();
    expect(screen.queryByText('Protegidos')).toBeNull();
  });

  it('saves the quiet hours window and timezone chosen by the shopper', async () => {
    renderPage();
    await waitFor(() =>
      expect(fetchNotificationPreferences).toHaveBeenCalled(),
    );

    fireEvent.click(
      await screen.findByRole('switch', { name: 'Horário silencioso' }),
    );
    await pick('Janela do horário silencioso', '21:00 até 08:00');
    await pick('Fuso do horário silencioso', 'Manaus');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() =>
      expect(updateNotificationPreferences).toHaveBeenCalledWith(
        'tok',
        expect.objectContaining({
          quietHoursEnabled: true,
          quietHoursStartMinute: 1260,
          quietHoursEndMinute: 480,
          quietHoursTimezone: 'America/Manaus',
        }),
      ),
    );
    expect(toast.success).toHaveBeenCalled();
  });

  it('explains when the server keeps email off because no email is confirmed', async () => {
    updateNotificationPreferences.mockImplementation(async (_token, input) => ({
      ...prefs,
      ...input,
      emailEnabled: false,
    }));
    renderPage();
    await waitFor(() =>
      expect(fetchNotificationPreferences).toHaveBeenCalled(),
    );

    const emailSwitch = await screen.findByRole('switch', { name: 'E-mail' });
    fireEvent.click(emailSwitch);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByText(
        'Confirme um e-mail para receber notificações por e-mail.',
      ),
    ).toBeTruthy();
    expect(toast.warning).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(emailSwitch.getAttribute('aria-checked')).toBe('false'),
    );
  });

  it('sends mobile push separately from in-app and explains a refused push', async () => {
    updateNotificationPreferences.mockImplementation(async (_token, input) => ({
      ...prefs,
      ...input,
      pushEnabled: false,
    }));
    fetchNotificationPreferences.mockResolvedValue({
      ...prefs,
      inAppEnabled: false,
    });
    renderPage();
    await waitFor(() =>
      expect(fetchNotificationPreferences).toHaveBeenCalled(),
    );

    fireEvent.click(
      await screen.findByRole('switch', { name: 'Push no celular' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() =>
      expect(updateNotificationPreferences).toHaveBeenCalledWith(
        'tok',
        expect.objectContaining({
          inAppEnabled: false,
          pushEnabled: true,
          emailEnabled: false,
        }),
      ),
    );
    expect(
      await screen.findByText(
        'Entre no app Pricely no celular para cadastrar o aparelho.',
      ),
    ).toBeTruthy();
  });

  it('keeps a saved window and timezone that are not in the list when saving', async () => {
    fetchNotificationPreferences.mockResolvedValue({
      ...prefs,
      quietHoursEnabled: false,
      quietHoursStartMinute: 1380,
      quietHoursEndMinute: 360,
      quietHoursTimezone: 'America/Cuiaba',
    });
    renderPage();
    expect(
      await screen.findByText('23:00 até 06:00', { selector: 'span' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() =>
      expect(updateNotificationPreferences).toHaveBeenCalledWith(
        'tok',
        expect.objectContaining({
          quietHoursStartMinute: 1380,
          quietHoursEndMinute: 360,
          quietHoursTimezone: 'America/Cuiaba',
        }),
      ),
    );
  });

  it('keeps unsaved toggles when the notification email changes', async () => {
    // E-mail já confirmado: trocar o e-mail faz o servidor desligar o canal, e a página recebe dados novos.
    fetchNotificationPreferences.mockResolvedValue({
      ...prefs,
      emailEnabled: true,
    });
    requestEmailDestination.mockResolvedValue({
      id: 'd1',
      email: 'ana@exemplo.com',
      status: 'pending',
    });
    renderPage();
    await waitFor(() =>
      expect(
        screen
          .getByRole('switch', { name: 'E-mail' })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Alertas de preço' }));
    fireEvent.change(await screen.findByLabelText('E-mail para notificações'), {
      target: { value: 'ana@exemplo.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar confirmação' }));
    await screen.findByText('Aguardando confirmação');
    await waitFor(() =>
      expect(
        screen
          .getByRole('switch', { name: 'E-mail' })
          .getAttribute('aria-checked'),
      ).toBe('false'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() =>
      expect(updateNotificationPreferences).toHaveBeenCalledWith(
        'tok',
        expect.objectContaining({
          priceDropsEnabled: false,
          emailEnabled: false,
        }),
      ),
    );
  });

  it('loads saved channels and quiet hours into the controls', async () => {
    fetchNotificationPreferences.mockResolvedValue({
      ...prefs,
      pushEnabled: true,
      quietHoursEnabled: true,
      quietHoursStartMinute: 0,
      quietHoursEndMinute: 420,
      quietHoursTimezone: 'America/Recife',
    });
    renderPage();

    await waitFor(() =>
      expect(
        screen
          .getByRole('switch', { name: 'Push no celular' })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );
    expect(
      screen
        .getByRole('switch', { name: 'Horário silencioso' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      screen.getByText('00:00 até 07:00', { selector: 'span' }),
    ).toBeTruthy();
    expect(screen.getByText('Recife', { selector: 'span' })).toBeTruthy();
  });
});
