import React from 'react';
import { describe, test, expect, vi, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import DatasetSummaryCard from '../components/DatasetSummaryCard';
import VariableTable from '../components/VariableTable';
import VariableDetailPanel from '../components/VariableDetailPanel';

const dataset = {
  id: '1rm_assessment_test',
  name: '1RM Assessment Test',
  domain: 'Fitness & function',
  data_category: 'strength',
  versions: ['v1', 'v2'],
  studyLabel: null,
  variable_count: 10,
  releasable_count: 8,
  redacted_count: 2,
};
const category = {
  id: 'strength',
  label: 'Strength',
  name: 'Muscular strength',
};

describe('DatasetSummaryCard', () => {
  test('displays counts and versions without exposing raw source_file', () => {
    render(
      <DatasetSummaryCard
        dataset={{ ...dataset, source_file: 'DMAQC_SECRET.json' }}
        category={category}
      />,
    );
    expect(screen.getByText('1RM Assessment Test')).toBeInTheDocument();
    expect(screen.getByText('Fitness & function')).toBeInTheDocument();
    expect(screen.getByText('Strength')).toBeInTheDocument();
    expect(screen.getByText(/80%/)).toBeInTheDocument();
    expect(screen.getByText('v1, v2')).toBeInTheDocument();
    expect(screen.queryByText(/DMAQC_SECRET/i)).not.toBeInTheDocument();
  });

  test('guards percentage calculation when variable_count is 0', () => {
    render(
      <DatasetSummaryCard
        dataset={{
          ...dataset,
          variable_count: 0,
          releasable_count: 0,
          redacted_count: 0,
          versions: [],
        }}
        category={null}
      />,
    );
    expect(screen.getByText('0 (0%)')).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });
});

describe('VariableTable', () => {
  const vars = [
    {
      id: '1rm_assessment_test/wuwatt0',
      name: 'wuwatt0',
      dataset: '1rm_assessment_test',
      label: '(WU 0) Watts',
      data_type: 'numeric',
      release: 'all',
      calculated: true,
      categories: [{ code: '0', label: 'No' }],
      ai: { text: 'AI note', confidence: 'high', sources: [] },
      _cat: 'strength',
    },
    {
      id: '1rm_assessment_test/d_visit',
      name: 'd_visit',
      dataset: '1rm_assessment_test',
      label: 'Date Completed',
      data_type: 'date',
      release: 'redacted',
      calculated: false,
      categories: [],
      ai: null,
      _cat: 'strength',
    },
  ];

  test('highlights search matches with <mark>, renders Redacted/calc/AI tags, paginates, and handles empty state', () => {
    const onSelect = vi.fn();
    const onShowMore = vi.fn();
    const onClearFilters = vi.fn();
    const { rerender } = render(
      <VariableTable
        variables={vars}
        visibleLimit={1}
        onShowMore={onShowMore}
        selectedId="1rm_assessment_test/wuwatt0"
        onSelect={onSelect}
        tokens={['(wu 0)']}
        datasetsById={new Map([[dataset.id, dataset]])}
        categoriesById={new Map([[category.id, category]])}
        hasFilters={true}
        onClearFilters={onClearFilters}
      />,
    );
    expect(screen.getByText('(WU 0)').tagName).toBe('MARK');
    expect(screen.getByText('calc')).toHaveClass('badge-pill');
    expect(screen.getByText('AI')).toHaveClass('badge-pill');
    expect(screen.getByText('1 code')).toHaveClass('badge-pill');
    expect(screen.getByText('numeric')).toHaveClass(
      'badge-pill',
      'data-dictionary__type-badge--numeric',
    );
    fireEvent.click(screen.getByRole('button', { name: /show 1 more/i }));
    expect(onShowMore).toHaveBeenCalledTimes(1);

    rerender(
      <VariableTable
        variables={vars}
        visibleLimit={150}
        onShowMore={onShowMore}
        selectedId=""
        onSelect={onSelect}
        tokens={[]}
        datasetsById={new Map([[dataset.id, dataset]])}
        categoriesById={new Map([[category.id, category]])}
        hasFilters={true}
        onClearFilters={onClearFilters}
      />,
    );
    expect(screen.getByText('Redacted')).toHaveAttribute(
      'title',
      'Values for this variable are redacted in released datasets',
    );
    fireEvent.click(screen.getByRole('button', { name: /d_visit/i }));
    expect(onSelect).toHaveBeenCalledWith('1rm_assessment_test/d_visit');

    rerender(
      <VariableTable
        variables={[]}
        visibleLimit={150}
        onShowMore={onShowMore}
        selectedId=""
        onSelect={onSelect}
        tokens={[]}
        datasetsById={new Map()}
        categoriesById={new Map()}
        hasFilters={true}
        onClearFilters={onClearFilters}
      />,
    );
    expect(screen.getByText(/no variables match/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);

    rerender(
      <VariableTable
        variables={[]}
        visibleLimit={150}
        onShowMore={onShowMore}
        selectedId=""
        onSelect={onSelect}
        tokens={[]}
        datasetsById={new Map()}
        categoriesById={new Map()}
        species="rat"
        hasFilters={true}
        onClearFilters={onClearFilters}
      />,
    );
    expect(
      screen.getByText(/no rat phenotype variables are currently available/i),
    ).toBeInTheDocument();

    rerender(
      <VariableTable
        variables={[]}
        visibleLimit={150}
        onShowMore={onShowMore}
        selectedId=""
        onSelect={onSelect}
        tokens={[]}
        datasetsById={new Map()}
        categoriesById={new Map()}
        hasFilters={false}
        onClearFilters={onClearFilters}
      />,
    );
    expect(
      screen.queryByRole('button', { name: /clear filters/i }),
    ).not.toBeInTheDocument();
  });
});

describe('VariableDetailPanel', () => {
  const originalClipboard = navigator.clipboard;

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    });
    vi.useRealTimers();
  });

  const v1 = {
    id: '1rm_assessment_test/d_visit',
    name: 'd_visit',
    dataset: '1rm_assessment_test',
    label: 'Date Completed',
    data_type: 'date',
    release: 'redacted',
    calculated: false,
    sequence: 1,
    versions: ['v2'],
    categories: [{ code: '1', label: 'Yes' }],
    range: { min: 0, max: 100 },
    dataset_count: 2,
    ai: {
      text: 'Experimental explanation',
      confidence: 'medium',
      sources: ['Protocol v3.1'],
      status: 'Draft.',
      generated_by: 'AI',
      generated_at: '2026-11-23',
      shared_with: ['1rm_assessment_test/d_visit', '1rm_assessment_test/v2'],
    },
  };
  const v2 = {
    ...v1,
    id: '1rm_assessment_test/v2',
    name: 'v2',
    sequence: 2,
    ai: null,
  };
  const other = {
    ...v1,
    id: 'other_ds/d_visit',
    dataset: 'other_ds',
    label: 'Other Date',
  };
  const otherDs = {
    id: 'other_ds',
    name: 'Other Form',
    domain: 'Other',
    data_category: null,
    versions: ['v1'],
  };

  test('renders empty state with keyboard shortcut hints when no variable is selected', () => {
    render(<VariableDetailPanel variable={null} />);
    expect(screen.getByText('/')).toBeInTheDocument();
    expect(screen.getByText('Esc')).toBeInTheDocument();
  });

  test('renders range starting at 0, redacted tooltip, AI section, cross-CRF links, prev/next, and omits API field key', () => {
    const onSelectVariable = vi.fn();
    render(
      <VariableDetailPanel
        variable={v1}
        dictionary={{
          datasets: [dataset, otherDs],
          variables: [v1, v2, other],
        }}
        datasetsById={
          new Map([
            [dataset.id, dataset],
            [otherDs.id, otherDs],
          ])
        }
        categoriesById={new Map([[category.id, category]])}
        variablesById={
          new Map([
            [v1.id, v1],
            [v2.id, v2],
            [other.id, other],
          ])
        }
        variablesByName={new Map([['d_visit', [v1, other]]])}
        onClose={vi.fn()}
        onSelectVariable={onSelectVariable}
        onSelectCategory={vi.fn()}
        onSelectDataset={vi.fn()}
        shareUrl="https://motrpac-data.org/data-dictionary?v=1rm_assessment_test/d_visit"
      />,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: 'd_visit' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Redacted')).toHaveAttribute(
      'title',
      expect.stringMatching(/redacted in released datasets/i),
    );
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(
      screen.getByText(/experimental · ai-generated context/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Experimental explanation')).toBeInTheDocument();
    expect(screen.getByText(/added in v2/i)).toBeInTheDocument();
    expect(screen.getByText('Other Form')).toBeInTheDocument();
    expect(screen.queryByText(/api field key/i)).not.toBeInTheDocument();

    const nextBtn = screen.getByRole('button', { name: /next: v2/i });
    fireEvent.click(nextBtn);
    expect(onSelectVariable).toHaveBeenCalledWith('1rm_assessment_test/v2');
  });

  test('handles missing or rejected clipboard API without falsely showing Copied, and cleans up timer on success', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
    });
    const { rerender, unmount } = render(
      <VariableDetailPanel
        variable={v2}
        dictionary={{ datasets: [dataset], variables: [v1, v2] }}
        datasetsById={new Map([[dataset.id, dataset]])}
        categoriesById={new Map([[category.id, category]])}
        variablesById={
          new Map([
            [v1.id, v1],
            [v2.id, v2],
          ])
        }
        variablesByName={new Map([['v2', [v2]]])}
        onClose={vi.fn()}
        onSelectVariable={vi.fn()}
        onSelectCategory={vi.fn()}
        onSelectDataset={vi.fn()}
        shareUrl="https://motrpac-data.org/data-dictionary?v=1rm_assessment_test/v2"
      />,
    );
    const copyBtn = screen.getByRole('button', {
      name: /copy link to this variable/i,
    });
    fireEvent.click(copyBtn);
    await waitFor(() =>
      expect(copyBtn).toHaveTextContent(/copy link to this variable/i),
    );
    expect(copyBtn).not.toHaveTextContent(/copied/i);

    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    rerender(
      <VariableDetailPanel
        variable={v2}
        dictionary={{ datasets: [dataset], variables: [v1, v2] }}
        datasetsById={new Map([[dataset.id, dataset]])}
        categoriesById={new Map([[category.id, category]])}
        variablesById={
          new Map([
            [v1.id, v1],
            [v2.id, v2],
          ])
        }
        variablesByName={new Map([['v2', [v2]]])}
        onClose={vi.fn()}
        onSelectVariable={vi.fn()}
        onSelectCategory={vi.fn()}
        onSelectDataset={vi.fn()}
        shareUrl="https://motrpac-data.org/data-dictionary?v=1rm_assessment_test/v2"
      />,
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /copy link to this variable/i }),
      );
    });
    expect(writeText).toHaveBeenCalledWith(
      'https://motrpac-data.org/data-dictionary?v=1rm_assessment_test/v2',
    );
    expect(screen.getByText('Copied')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(
      screen.getByRole('button', { name: /copy link to this variable/i }),
    ).toBeInTheDocument();

    unmount();
  });

  test('renders studyLabel when present, shared_with link, >20 cross-CRF truncation, and handles missing clipboard', () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    });

    const dsWithStudy = { ...dataset, studyLabel: 'Human Cohort CRFs' };
    const manyOthers = Array.from({ length: 22 }, (_, idx) => ({
      id: `ds_${idx}/d_visit`,
      name: 'd_visit',
      dataset: `ds_${idx}`,
      label: idx === 0 ? 'Different Label' : 'Date Completed',
    }));
    const manyDsEntries = manyOthers.map((item, idx) => [
      item.dataset,
      { id: item.dataset, name: `Form ${idx + 1}`, versions: ['v1'] },
    ]);

    const onSelectVariable = vi.fn();
    const onClose = vi.fn();
    const onSelectCategory = vi.fn();
    const onSelectDataset = vi.fn();

    render(
      <VariableDetailPanel
        variable={{ ...v1, range: { min: 0, max: null } }}
        dictionary={{
          datasets: [dsWithStudy, ...manyDsEntries.map(([, d]) => d)],
          variables: [v1, v2, ...manyOthers],
        }}
        datasetsById={
          new Map([[dsWithStudy.id, dsWithStudy], ...manyDsEntries])
        }
        categoriesById={new Map([[category.id, category]])}
        variablesById={
          new Map([
            [v1.id, v1],
            [v2.id, v2],
          ])
        }
        variablesByName={new Map([['d_visit', [v1, ...manyOthers]]])}
        onClose={onClose}
        onSelectVariable={onSelectVariable}
        onSelectCategory={onSelectCategory}
        onSelectDataset={onSelectDataset}
        shareUrl="https://motrpac-data.org/data-dictionary?v=1rm_assessment_test/d_visit"
      />,
    );

    expect(screen.getByText('Human Cohort CRFs')).toBeInTheDocument();
    expect(
      screen.getByText('Standard field shared across most forms.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/and 2 more/i)).toBeInTheDocument();
    expect(screen.getByText('(Different Label)')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'v2' }));
    expect(onSelectVariable).toHaveBeenCalledWith('1rm_assessment_test/v2');

    fireEvent.click(screen.getByRole('button', { name: 'Strength' }));
    expect(onSelectCategory).toHaveBeenCalledWith('strength');

    fireEvent.click(
      screen.getByRole('button', { name: '1RM Assessment Test' }),
    );
    expect(onSelectDataset).toHaveBeenCalledWith('1rm_assessment_test');

    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    const copyLinkBtn = screen.getByRole('button', {
      name: /copy link to this variable/i,
    });
    fireEvent.click(copyLinkBtn);
    expect(copyLinkBtn).not.toHaveTextContent(/copied/i);
  });
});
