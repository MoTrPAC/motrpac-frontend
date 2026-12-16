import React from 'react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DataDictionaryPage from '../DataDictionaryPage';
import * as service from '../../lib/api/dataDictionaryService';
import mockRaw from '../mockDictionary';
import taxonomy from '../taxonomy.json';

vi.mock('../../lib/api/dataDictionaryService', async () => {
  const actual = await vi.importActual('../../lib/api/dataDictionaryService');
  return { ...actual, fetchHumanPhenotypeDictionary: vi.fn() };
});

const mockDict = service.normalizeDictionaryResponse(mockRaw, taxonomy);

function renderPage(initialEntry = '/data-dictionary') {
  return render(
    <MemoryRouter
      initialEntries={[initialEntry]}
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <DataDictionaryPage />
    </MemoryRouter>,
  );
}

describe('DataDictionaryPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/data-dictionary');
    service.fetchHumanPhenotypeDictionary.mockResolvedValue({
      ...mockDict,
      meta: { ...mockDict.meta, isPlaceholder: true },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('loads dictionary, syncs filters via replaceState, and supports keyboard navigation', async () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    renderPage();

    await screen.findByRole('heading', {
      name: /^data dictionary$/i,
    });

    fireEvent.click(screen.getByLabelText(/redacted/i));
    expect(replaceSpy).toHaveBeenCalled();
    expect(replaceSpy.mock.calls.at(-1)[2]).toContain('rel=redacted');

    // Switch species scope to Rat and back to Both
    fireEvent.click(screen.getByRole('button', { name: /rat/i }));
    expect(replaceSpy.mock.calls.at(-1)[2]).toContain('species=rat');
    expect(
      screen.getByText(/no rat phenotype variables are currently available/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /both/i }));
    expect(replaceSpy.mock.calls.at(-1)[2]).not.toContain('species=');

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(
      screen.getByRole('button', { name: /copy link to this variable/i }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(
      screen.queryByRole('button', { name: /copy link to this variable/i }),
    ).not.toBeInTheDocument();
  });

  test('auto-expands visible limit when deep-linked ?v= sits past row 150 and steps cleanly when v is filtered out', async () => {
    const manyVars = Array.from({ length: 165 }, (_, i) => ({
      id: `1rm_assessment_test/var_${i}`,
      name: `var_${i}`,
      dataset: '1rm_assessment_test',
      label: `Variable ${i}`,
      data_type: 'numeric',
      release: i === 160 ? 'redacted' : 'all',
      calculated: false,
      sequence: i + 1,
      versions: ['v1'],
      categories: [],
      range: null,
      dataset_count: 1,
      ai: null,
      _cat: 'strength',
      _name: `var_${i}`,
      _label: `variable ${i}`,
      _hay: `var_${i} variable ${i}`,
    }));
    service.fetchHumanPhenotypeDictionary.mockResolvedValue({
      ...mockDict,
      datasets: [
        {
          ...mockDict.datasets[0],
          id: '1rm_assessment_test',
          variable_count: 165,
          releasable_count: 164,
          redacted_count: 1,
        },
      ],
      variables: manyVars,
    });

    renderPage('/data-dictionary?v=1rm_assessment_test/var_160');

    await screen.findByText('Variable 160');
    expect(
      screen.getByRole('button', { name: /copy link to this variable/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/^releasable/i));
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(
      screen.getByRole('heading', { level: 2, name: /var_0/i }),
    ).toBeInTheDocument();
  });

  test('shows error alert with Retry button on API failure and retries with forceRefresh', async () => {
    service.fetchHumanPhenotypeDictionary
      .mockRejectedValueOnce(new Error('HTTP 503'))
      .mockResolvedValueOnce(mockDict);

    renderPage();
    await screen.findByText(/HTTP 503/i);

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await screen.findByRole('heading', {
      name: /^data dictionary$/i,
    });
    expect(service.fetchHumanPhenotypeDictionary).toHaveBeenLastCalledWith({
      forceRefresh: true,
    });
  });

  test('ignores stale in-flight fetch resolution under StrictMode double-mount', async () => {
    let resolveSlow;
    const slowPromise = new Promise((res) => {
      resolveSlow = res;
    });
    service.fetchHumanPhenotypeDictionary
      .mockReturnValueOnce(slowPromise)
      .mockResolvedValueOnce(mockDict);

    render(
      <React.StrictMode>
        <MemoryRouter
          initialEntries={['/data-dictionary']}
          future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
        >
          <DataDictionaryPage />
        </MemoryRouter>
      </React.StrictMode>,
    );

    await screen.findAllByText(mockDict.variables[0].name);
    resolveSlow({ ...mockDict, datasets: [], variables: [] });
    await waitFor(() =>
      expect(
        screen.getAllByText(mockDict.variables[0].name).length,
      ).toBeGreaterThan(0),
    );
  });

  test('shows loading indicator while pending and supports search debounce, clearing search, and shortcut focus', async () => {
    let resolveLoad;
    service.fetchHumanPhenotypeDictionary.mockReturnValueOnce(
      new Promise((res) => {
        resolveLoad = res;
      }),
    );

    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i);

    await act(async () => {
      resolveLoad(mockDict);
    });

    await screen.findByRole('heading', {
      name: /^data dictionary$/i,
    });

    const searchInput = screen.getByRole('searchbox', {
      name: /search data dictionary variables/i,
    });
    const selectSpy = vi.spyOn(searchInput, 'select');
    fireEvent.keyDown(document, { key: '/' });
    expect(document.activeElement).toBe(searchInput);
    expect(selectSpy).toHaveBeenCalled();

    fireEvent.change(searchInput, { target: { value: 'chest_press_1rm_kg' } });
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: /remove filter search: chest_press_1rm_kg/i,
        }),
      ).toBeInTheDocument(),
    );

    fireEvent.keyDown(searchInput, { key: 'Enter' });
    expect(
      screen.getByRole('heading', { level: 2, name: 'chest_press_1rm_kg' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /remove filter search: chest_press_1rm_kg/i,
      }),
    );
    expect(searchInput).toHaveValue('');
  });

  test('supports j/k/ArrowUp shortcuts, ArrowDown in search, and Escape closing mobile filters drawer', async () => {
    renderPage();
    await screen.findByRole('heading', {
      name: /^data dictionary$/i,
    });

    const searchInput = screen.getByRole('searchbox', {
      name: /search data dictionary variables/i,
    });

    // j/k inside search input should not trigger row selection
    fireEvent.keyDown(searchInput, { key: 'j' });
    expect(
      screen.queryByRole('button', { name: /copy link to this variable/i }),
    ).not.toBeInTheDocument();

    // ArrowDown inside search input selects first row
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: mockDict.variables[0].name,
      }),
    ).toBeInTheDocument();

    // j moves forward, k and ArrowUp move backward
    fireEvent.keyDown(document, { key: 'j' });
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: mockDict.variables[1].name,
      }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'k' });
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: mockDict.variables[0].name,
      }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    fireEvent.keyDown(document, { key: 'ArrowUp' });
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: mockDict.variables[0].name,
      }),
    ).toBeInTheDocument();

    // Open mobile filters drawer while detail panel is open
    const filtersToggle = screen.getByRole('button', { name: /filters/i });
    fireEvent.click(filtersToggle);
    expect(filtersToggle).toHaveAttribute('aria-expanded', 'true');

    // First Escape closes detail panel while keeping filters drawer open
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(
      screen.queryByRole('button', { name: /copy link to this variable/i }),
    ).not.toBeInTheDocument();
    expect(filtersToggle).toHaveAttribute('aria-expanded', 'true');

    // Second Escape closes mobile filters drawer
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(filtersToggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('wires category chips, domain bulk filters, DatasetSummaryCard, detail links, pagination, and CSV export', async () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const createObjectUrlSpy = vi.fn(() => 'blob:mock-csv');
    const revokeObjectUrlSpy = vi.fn();
    URL.createObjectURL = createObjectUrlSpy;
    URL.revokeObjectURL = revokeObjectUrlSpy;
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      renderPage();
      await screen.findByRole('heading', {
        name: /^data dictionary$/i,
      });

      // No DatasetSummaryCard when ds filter is empty
      expect(
        screen.queryByRole('region', { name: /selected dataset summary/i }),
      ).not.toBeInTheDocument();

      // Toggle a category chip
      const firstCat = mockDict.categories[0];
      fireEvent.click(
        screen.getByRole('button', { name: new RegExp(firstCat.label, 'i') }),
      );
      expect(
        screen.getByRole('button', {
          name: new RegExp(`remove filter ${firstCat.label}`, 'i'),
        }),
      ).toBeInTheDocument();

      // Clear all filters
      fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
      expect(
        screen.queryByRole('button', { name: /clear filters/i }),
      ).not.toBeInTheDocument();

      // Open a domain accordion and bulk select all datasets in that domain
      const firstDomain = mockDict.domains[0];
      fireEvent.click(
        screen.getByRole('button', {
          name: new RegExp(
            firstDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
            'i',
          ),
        }),
      );
      fireEvent.click(screen.getByRole('button', { name: /select all/i }));

      // Clear all in that domain
      fireEvent.click(screen.getByRole('button', { name: /clear all/i }));

      // Select a variable and use detail panel dataset & category links
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      const firstDs = mockDict.datasets[0];
      fireEvent.click(screen.getByRole('button', { name: firstDs.name }));
      expect(
        screen.getByRole('region', { name: /selected dataset summary/i }),
      ).toBeInTheDocument();

      // Close detail panel via Close button
      fireEvent.click(screen.getByRole('button', { name: /close details/i }));
      expect(
        screen.queryByRole('button', { name: /copy link to this variable/i }),
      ).not.toBeInTheDocument();

      // Export CSV
      vi.useFakeTimers();
      fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-csv');
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });

  test('hydrates deep-linked filters and paginates with Show more', async () => {
    const manyVars = Array.from({ length: 165 }, (_, i) => ({
      id: `1rm_assessment_test/var_${i}`,
      name: `var_${i}`,
      dataset: '1rm_assessment_test',
      label: `Variable ${i}`,
      data_type: 'numeric',
      release: 'all',
      calculated: false,
      sequence: i + 1,
      versions: ['v1'],
      categories: [],
      range: null,
      dataset_count: 1,
      ai: null,
      _cat: 'strength',
      _name: `var_${i}`,
      _label: `variable ${i}`,
      _hay: `var_${i} variable ${i}`,
    }));
    service.fetchHumanPhenotypeDictionary.mockResolvedValue({
      ...mockDict,
      datasets: [
        {
          ...mockDict.datasets[0],
          id: '1rm_assessment_test',
          variable_count: 165,
          releasable_count: 165,
          redacted_count: 0,
        },
      ],
      variables: manyVars,
    });

    renderPage('/data-dictionary?q=Variable');
    await screen.findByText('var_0');
    expect(screen.queryByText('var_160')).not.toBeInTheDocument();

    const searchInput = screen.getByRole('searchbox', {
      name: /search data dictionary variables/i,
    });
    expect(searchInput).toHaveValue('Variable');

    fireEvent.click(screen.getByRole('button', { name: /show 15 more/i }));
    expect(screen.getByText('var_160')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'var_0' }));
    expect(
      screen.getByRole('heading', { level: 2, name: 'var_0' }),
    ).toBeInTheDocument();

    const backdrop = document.querySelector('.data-dictionary__backdrop');
    expect(backdrop).toBeInTheDocument();
    fireEvent.click(backdrop);
    expect(
      screen.queryByRole('heading', { level: 2, name: 'var_0' }),
    ).not.toBeInTheDocument();
  });
});
