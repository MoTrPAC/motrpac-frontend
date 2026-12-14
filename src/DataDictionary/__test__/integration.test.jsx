import React from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import gtag from 'ga-gtag';
import App from '../../App/App';
import configureStore from '../../App/configureStore';
import { PageTracker } from '../../GoogleAnalytics/googleAnalytics';
import { clearDictionaryCache } from '../../lib/api/dataDictionaryService';
import DataDictionaryPage from '../DataDictionaryPage';
import HumanStudyDocumentsTable from '../../lib/humanStudyDocumentsTable';

describe('Data Dictionary Data Hub integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_DATA_DICTIONARY_ENDPOINT', '');
    clearDictionaryCache();
    window.history.replaceState(null, '', '/data-dictionary/phenotype/human');
  });

  afterEach(() => vi.unstubAllEnvs());

  test('renders public /data-dictionary/phenotype/human route in unauthenticated App without Auth0 redirect', async () => {
    const store = configureStore();
    render(
      <Provider store={store}>
        <App />
      </Provider>,
    );

    expect(
      await screen.findByRole('heading', {
        name: /human phenotype data dictionary/i,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('mock-navigate')).not.toBeInTheDocument();
    expect(gtag).toHaveBeenCalledTimes(1);
  });

  test('PageTracker fires once on public route entry and does not refire on in-page filter/selection', async () => {
    render(
      <MemoryRouter
        initialEntries={['/data-dictionary/phenotype/human']}
        future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      >
        <Routes>
          <Route element={<PageTracker />}>
            <Route
              path="/data-dictionary/phenotype/human"
              element={<DataDictionaryPage />}
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', {
      name: /human phenotype data dictionary/i,
    });
    expect(gtag).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText(/redacted/i));
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(gtag).toHaveBeenCalledTimes(1);
  });

  test('HumanStudyDocumentsTable links to /data-dictionary/phenotype/human inside Router and standalone', () => {
    const { unmount } = render(
      <MemoryRouter
        future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      >
        <HumanStudyDocumentsTable />
      </MemoryRouter>,
    );
    const routerLink = screen.getByRole('link', {
      name: /human phenotype data dictionary/i,
    });
    expect(routerLink).toHaveAttribute(
      'href',
      '/data-dictionary/phenotype/human',
    );
    unmount();

    render(<HumanStudyDocumentsTable />);
    const standaloneLink = screen.getByRole('link', {
      name: /human phenotype data dictionary/i,
    });
    expect(standaloneLink).toHaveAttribute(
      'href',
      '/data-dictionary/phenotype/human',
    );
  });
});
