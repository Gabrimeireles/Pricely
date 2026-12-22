// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PricelyProvider, usePricely } from '@/app/pricely-context';
import { TestQueryProvider } from '@/test/query-client';

import * as api from './api';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  refreshSession: vi.fn(),
  fetchMe: vi.fn(),
  fetchShoppingLists: vi.fn(),
  fetchLocationPreferences: vi.fn(),
  fetchPublicRegions: vi.fn(),
  signOutSession: vi.fn(),
}));

type SessionUser = Awaited<ReturnType<typeof api.fetchMe>>;

const user: SessionUser = {
  id: 'u1',
  email: 'cliente@pricely.local',
  displayName: 'Cliente',
  role: 'customer',
  preferredRegionSlug: 'campinas-sp',
  profileStats: {
    totalEstimatedSavings: 12,
    shoppingListsCount: 1,
    completedOptimizationRuns: 0,
    contributionsCount: 0,
    receiptSubmissionsCount: 0,
    offerReportsCount: 0,
  },
};

function Probe() {
  const state = usePricely();
  return (
    <div>
      <span data-testid="state">
        {JSON.stringify({
          token: state.accessToken,
          booting: state.isBootstrapping,
          user: state.currentUser?.email ?? null,
          cityId: state.cityId,
          lists: state.lists.length,
          mode: state.preferredMode,
        })}
      </span>
      <button onClick={state.signOut} type="button">sair</button>
      <button onClick={() => state.setPreferredMode('local')} type="button">modo</button>
    </div>
  );
}

function renderProvider() {
  return render(
    <TestQueryProvider>
      <PricelyProvider>
        <Probe />
      </PricelyProvider>
    </TestQueryProvider>,
  );
}

const readState = () => JSON.parse(screen.getByTestId('state').textContent ?? '{}');

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(api.fetchPublicRegions).mockResolvedValue([]);
  vi.mocked(api.signOutSession).mockResolvedValue({ status: 'ok' });
  vi.mocked(api.fetchMe).mockResolvedValue(user);
  vi.mocked(api.fetchShoppingLists).mockResolvedValue([]);
  vi.mocked(api.fetchLocationPreferences).mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PricelyProvider session', () => {
  it('restores the session on mount and loads the account', async () => {
    vi.mocked(api.refreshSession).mockResolvedValue({ accessToken: 'tok', accessTokenExpiresInSeconds: 900, user });
    renderProvider();

    await waitFor(() => expect(readState()).toMatchObject({ token: 'tok', booting: false, user: user.email, cityId: 'campinas-sp' }));
    expect(api.fetchMe).toHaveBeenCalledWith('tok');
  });

  it('stays signed out and stops bootstrapping when there is no session', async () => {
    vi.mocked(api.refreshSession).mockRejectedValue(new Error('401'));
    renderProvider();

    await waitFor(() => expect(readState()).toMatchObject({ token: null, booting: false, user: null }));
    expect(api.fetchMe).not.toHaveBeenCalled();
  });

  it('ignores an account load that finishes after sign-out', async () => {
    let finishLoad: (value: SessionUser) => void = () => undefined;
    vi.mocked(api.fetchMe).mockReturnValue(new Promise((resolve) => (finishLoad = resolve)));
    vi.mocked(api.refreshSession).mockResolvedValue({ accessToken: 'tok', accessTokenExpiresInSeconds: 900, user });
    renderProvider();
    await waitFor(() => expect(api.fetchMe).toHaveBeenCalled());

    act(() => screen.getByText('sair').click());
    await act(async () => finishLoad(user));

    expect(readState()).toMatchObject({ token: null, user: null });
  });

  it('persists the optimization mode and reads it back on the next mount', async () => {
    vi.mocked(api.refreshSession).mockRejectedValue(new Error('401'));
    renderProvider();
    act(() => screen.getByText('modo').click());
    cleanup();

    renderProvider();
    expect(readState()).toMatchObject({ mode: 'local' });
  });
});
