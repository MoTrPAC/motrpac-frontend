import React from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DictionaryHeader from '../components/DictionaryHeader';
import CategoryChipBar from '../components/CategoryChipBar';
import ActiveFilterChips from '../components/ActiveFilterChips';
import FacetSidebar from '../components/FacetSidebar';
import { EMPTY_FILTER_STATE } from '../dictionaryFilter';

describe('DictionaryHeader', () => {
  test('renders title, scope selectors (species & dictionary type), stats, optional release pill, placeholder notice, and search controls', () => {
    const onSearchChange = vi.fn();
    const onSpeciesChange = vi.fn();
    const { rerender } = render(
      <DictionaryHeader
        meta={{
          release: 'DMAQC 1.07',
          isPlaceholder: true,
          hasAiContext: false,
        }}
        stats={{
          total: 20,
          datasets: 5,
          releasable: 15,
          redacted: 5,
          coded: 8,
        }}
        species="all"
        speciesCounts={{ all: 20, human: 20, rat: 0 }}
        onSpeciesChange={onSpeciesChange}
        dictType="phenotype"
        searchValue="watts"
        onSearchChange={onSearchChange}
        filtersOpen={false}
        onToggleFilters={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('heading', { name: /^data dictionary$/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('DMAQC 1.07')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/placeholder/i);
    expect(screen.getByText('Redacted')).toBeInTheDocument();

    const bothBtn = screen.getByRole('button', { name: /both/i });
    const humanBtn = screen.getByRole('button', { name: /human/i });
    const ratBtn = screen.getByRole('button', { name: /rat/i });
    expect(bothBtn).toHaveAttribute('aria-pressed', 'true');
    expect(humanBtn).toHaveAttribute('aria-pressed', 'false');
    expect(ratBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(humanBtn);
    expect(onSpeciesChange).toHaveBeenCalledWith('human');
    fireEvent.click(ratBtn);
    expect(onSpeciesChange).toHaveBeenCalledWith('rat');

    const phenotypeBtn = screen.getByRole('button', { name: /^phenotype$/i });
    const otherBtn = screen.getByRole('button', { name: /^other$/i });
    expect(phenotypeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(phenotypeBtn).not.toBeDisabled();
    expect(otherBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
    expect(onSearchChange).toHaveBeenCalledWith('');

    rerender(
      <DictionaryHeader
        meta={{ release: null, isPlaceholder: false, hasAiContext: false }}
        stats={{
          total: 20,
          datasets: 5,
          releasable: 15,
          redacted: 5,
          coded: 8,
        }}
        searchValue=""
        onSearchChange={onSearchChange}
        filtersOpen={false}
        onToggleFilters={vi.fn()}
      />,
    );
    expect(screen.queryByText('DMAQC 1.07')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /clear search/i }),
    ).not.toBeInTheDocument();
  });

  test('forwards search input changes and mobile filter toggle with aria-expanded', () => {
    const onSearchChange = vi.fn();
    const onToggleFilters = vi.fn();
    const inputRef = React.createRef();

    render(
      <DictionaryHeader
        meta={{ release: null, isPlaceholder: false, hasAiContext: false }}
        stats={{
          total: 1200,
          datasets: 12,
          releasable: 1000,
          redacted: 200,
          coded: 45,
        }}
        searchValue=""
        onSearchChange={onSearchChange}
        searchInputRef={inputRef}
        filtersOpen={true}
        onToggleFilters={onToggleFilters}
      />,
    );

    const searchInput = screen.getByRole('searchbox');
    expect(searchInput).toHaveAttribute(
      'placeholder',
      'Search 1,200 variables by name, description, or coded value…',
    );
    expect(inputRef.current).toBe(searchInput);

    fireEvent.change(searchInput, { target: { value: 'vo2' } });
    expect(onSearchChange).toHaveBeenCalledWith('vo2');

    const filtersBtn = screen.getByRole('button', { name: /filters/i });
    expect(filtersBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(filtersBtn);
    expect(onToggleFilters).toHaveBeenCalledTimes(1);
  });
});

describe('CategoryChipBar & ActiveFilterChips', () => {
  test('toggles categories, shows live count, removes chips, and triggers CSV export', () => {
    const onToggle = vi.fn();
    render(
      <CategoryChipBar
        categories={[
          {
            id: 'cpet',
            label: 'CPET',
            name: 'Cardiopulmonary exercise test (VO2peak)',
          },
          {
            id: 'labs',
            label: 'Labs',
            name: 'Clinical laboratory assays',
          },
        ]}
        selected={['cpet']}
        counts={{ cpet: 12, labs: 0 }}
        onToggle={onToggle}
      />,
    );
    const chip = screen.getByRole('button', { name: /cpet/i });
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(chip).toHaveClass('is-on');
    expect(chip).toHaveAttribute(
      'title',
      'Cardiopulmonary exercise test (VO2peak)',
    );
    fireEvent.click(chip);
    expect(onToggle).toHaveBeenCalledWith('cpet');

    const zeroChip = screen.getByRole('button', { name: /labs/i });
    expect(zeroChip).toHaveAttribute('aria-pressed', 'false');
    expect(zeroChip).toHaveClass('is-zero');

    const onRemoveChip = vi.fn();
    const onExportCsv = vi.fn();
    render(
      <ActiveFilterChips
        state={{
          ...EMPTY_FILTER_STATE,
          q: 'vo2',
          rel: 'redacted',
          cat: ['cpet'],
        }}
        totalCount={20}
        filteredCount={3}
        datasetsById={new Map()}
        categoriesById={
          new Map([['cpet', { id: 'cpet', label: 'CPET', name: 'CPET' }]])
        }
        onRemoveChip={onRemoveChip}
        onClearAll={vi.fn()}
        onExportCsv={onExportCsv}
      />,
    );
    expect(screen.getByText(/3/)).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: /active filters/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /remove filter redacted/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('rel', '');
    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    expect(onExportCsv).toHaveBeenCalledTimes(1);
  });

  test('renders nothing in CategoryChipBar when empty and handles all ActiveFilterChips removals & clear all', () => {
    const { container } = render(
      <CategoryChipBar
        categories={[]}
        selected={[]}
        counts={{}}
        onToggle={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();

    const onRemoveChip = vi.fn();
    const onClearAll = vi.fn();
    const { rerender } = render(
      <ActiveFilterChips
        state={{
          ...EMPTY_FILTER_STATE,
          species: 'human',
          q: 'heart',
          cat: ['cpet'],
          ds: ['cpet_ds'],
          type: ['numeric'],
          rel: 'all',
          coded: true,
          calc: true,
          ai: true,
        }}
        totalCount={100}
        filteredCount={2}
        datasetsById={
          new Map([['cpet_ds', { id: 'cpet_ds', name: 'CPET Dataset' }]])
        }
        categoriesById={
          new Map([['cpet', { id: 'cpet', label: 'CPET', name: 'CPET' }]])
        }
        onRemoveChip={onRemoveChip}
        onClearAll={onClearAll}
        onExportCsv={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter species: human/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('species', '');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter search: heart/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('q', '');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter cpet dataset/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('ds', 'cpet_ds');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter cpet$/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('cat', 'cpet');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter numeric/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('type', 'numeric');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter releasable/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('rel', '');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter coded/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('coded', '');

    fireEvent.click(
      screen.getByRole('button', { name: /remove filter calculated/i }),
    );
    expect(onRemoveChip).toHaveBeenCalledWith('calc', '');

    fireEvent.click(screen.getByRole('button', { name: /remove filter ai/i }));
    expect(onRemoveChip).toHaveBeenCalledWith('ai', '');

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(onClearAll).toHaveBeenCalledTimes(1);

    rerender(
      <ActiveFilterChips
        state={EMPTY_FILTER_STATE}
        totalCount={100}
        filteredCount={100}
        datasetsById={new Map()}
        categoriesById={new Map()}
        onRemoveChip={onRemoveChip}
        onClearAll={onClearAll}
        onExportCsv={vi.fn()}
      />,
    );
    expect(
      screen.queryByRole('button', { name: /clear filters/i }),
    ).not.toBeInTheDocument();
  });
});

describe('FacetSidebar', () => {
  const dictionary = {
    meta: { hasAiContext: false },
    domains: ['Fitness & function'],
    datasets: [
      {
        id: '1rm_assessment_test',
        name: '1RM Assessment Test',
        domain: 'Fitness & function',
      },
    ],
  };
  const counts = {
    ds: { '1rm_assessment_test': 5 },
    type: { numeric: 5 },
    rel: { all: 4, redacted: 1 },
    calc: 1,
    coded: 2,
    ai: 0,
  };

  test('renders Releasable/Redacted radios, keeps AI checkbox enabled even when hasAiContext=false, and toggles domain accordions', () => {
    const onToggleDomain = vi.fn();
    const onChangeFilter = vi.fn();
    const { rerender } = render(
      <FacetSidebar
        dictionary={dictionary}
        state={EMPTY_FILTER_STATE}
        counts={counts}
        openDomains={[]}
        onToggleDomain={onToggleDomain}
        onToggleDomainAll={vi.fn()}
        onChangeFilter={onChangeFilter}
        isOpen={true}
      />,
    );
    expect(screen.getByLabelText(/redacted/i)).toBeInTheDocument();
    const aiCheckbox = screen.getByLabelText(/ai-generated context/i);
    expect(aiCheckbox).toBeInTheDocument();
    expect(aiCheckbox).not.toBeChecked();
    expect(aiCheckbox).not.toBeDisabled();
    fireEvent.click(aiCheckbox);
    expect(onChangeFilter).toHaveBeenCalledWith('ai', '1', true);
    expect(screen.queryByLabelText(/unknown/i)).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /fitness & function/i }),
    );
    expect(onToggleDomain).toHaveBeenCalledWith('Fitness & function');

    rerender(
      <FacetSidebar
        dictionary={{ ...dictionary, meta: { hasAiContext: true } }}
        state={EMPTY_FILTER_STATE}
        counts={{ ...counts, ai: 2 }}
        openDomains={['Fitness & function']}
        onToggleDomain={onToggleDomain}
        onToggleDomainAll={vi.fn()}
        onChangeFilter={onChangeFilter}
        isOpen={true}
      />,
    );
    expect(screen.getByLabelText(/ai-generated context/i)).not.toBeDisabled();
    fireEvent.click(screen.getByLabelText(/1rm assessment test/i));
    expect(onChangeFilter).toHaveBeenCalledWith(
      'ds',
      '1rm_assessment_test',
      true,
    );
  });

  test('emits uniform filter callbacks for release, kind, data type, unknown release, and domain bulk select', () => {
    const onChangeFilter = vi.fn();
    const onToggleDomainAll = vi.fn();

    const { rerender } = render(
      <FacetSidebar
        dictionary={{ ...dictionary, meta: { hasAiContext: true } }}
        state={EMPTY_FILTER_STATE}
        counts={{
          ...counts,
          type: { numeric: 5, custom_type: 1 },
          rel: { all: 4, redacted: 1, unknown: 2 },
          ai: 2,
        }}
        openDomains={['Fitness & function']}
        onToggleDomain={vi.fn()}
        onToggleDomainAll={onToggleDomainAll}
        onChangeFilter={onChangeFilter}
        isOpen={true}
      />,
    );

    expect(screen.getByLabelText(/unknown/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/custom_type/i)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/redacted/i));
    expect(onChangeFilter).toHaveBeenCalledWith('rel', 'redacted', true);

    fireEvent.click(screen.getByLabelText(/has coded values/i));
    expect(onChangeFilter).toHaveBeenCalledWith('coded', '1', true);

    fireEvent.click(screen.getByLabelText(/calculated \/ derived/i));
    expect(onChangeFilter).toHaveBeenCalledWith('calc', '1', true);

    fireEvent.click(screen.getByLabelText(/has ai-generated context/i));
    expect(onChangeFilter).toHaveBeenCalledWith('ai', '1', true);

    fireEvent.click(screen.getByLabelText(/numeric/i));
    expect(onChangeFilter).toHaveBeenCalledWith('type', 'numeric', true);

    fireEvent.click(screen.getByRole('button', { name: /select all \(1\)/i }));
    expect(onToggleDomainAll).toHaveBeenCalledWith('Fitness & function', false);

    rerender(
      <FacetSidebar
        dictionary={{ ...dictionary, meta: { hasAiContext: true } }}
        state={{ ...EMPTY_FILTER_STATE, ds: ['1rm_assessment_test'] }}
        counts={{ ...counts, ai: 2 }}
        openDomains={[]}
        onToggleDomain={vi.fn()}
        onToggleDomainAll={onToggleDomainAll}
        onChangeFilter={onChangeFilter}
        isOpen={true}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /clear all \(1\)/i }));
    expect(onToggleDomainAll).toHaveBeenCalledWith('Fitness & function', true);
  });
});
