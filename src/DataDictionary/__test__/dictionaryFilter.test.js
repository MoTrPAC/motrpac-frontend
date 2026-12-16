import { describe, test, expect } from 'vitest';
import mockRaw from '../mockDictionary';
import taxonomy from '../taxonomy.json';
import { normalizeDictionaryResponse } from '../../lib/api/dataDictionaryService';
import {
  PAGE_SIZE,
  TYPE_ORDER,
  RELEASE_META,
  EMPTY_FILTER_STATE,
  hasActiveFilters,
  parseFilterState,
  serializeFilterState,
  tokenizeQuery,
  highlightSegments,
  filterVariables,
  rankVariables,
  computeFacetCounts,
  buildCsvContent,
} from '../dictionaryFilter';

const dict = normalizeDictionaryResponse(mockRaw, taxonomy);
const datasetsById = new Map(dict.datasets.map((d) => [d.id, d]));
const categoriesById = new Map(dict.categories.map((c) => [c.id, c]));

describe('constants and hasActiveFilters', () => {
  test('exports expected constants and metadata', () => {
    expect(PAGE_SIZE).toBe(150);
    expect(TYPE_ORDER).toEqual([
      'numeric',
      'string',
      'boolean',
      'date',
      'datetime',
    ]);
    expect(RELEASE_META.all.csv).toBe('releasable');
    expect(RELEASE_META.redacted.csv).toBe('redacted');
    expect(RELEASE_META.redacted.tooltip).toBe(
      'Values for this variable are redacted in released datasets',
    );
    expect(RELEASE_META.unknown.csv).toBe('unknown');
  });

  test('hasActiveFilters detects active filters and ignores selected variable v', () => {
    expect(hasActiveFilters(EMPTY_FILTER_STATE)).toBe(false);
    expect(
      hasActiveFilters({ ...EMPTY_FILTER_STATE, v: dict.variables[0].id }),
    ).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, q: '   ' })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, species: 'human' })).toBe(
      true,
    );
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, species: 'rat' })).toBe(
      true,
    );
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, q: 'bp' })).toBe(true);
    expect(
      hasActiveFilters({ ...EMPTY_FILTER_STATE, cat: [dict.categories[0].id] }),
    ).toBe(true);
    expect(
      hasActiveFilters({ ...EMPTY_FILTER_STATE, ds: [dict.datasets[0].id] }),
    ).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, type: ['numeric'] })).toBe(
      true,
    );
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, rel: 'all' })).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, calc: true })).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, coded: true })).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTER_STATE, ai: true })).toBe(true);
  });
});

describe('URL state parsing and serialization', () => {
  test('round-trips valid params and strips stale or unknown IDs', () => {
    const validDs = dict.datasets[0].id;
    const validCat = dict.categories[0].id;
    const validVar = dict.variables[0].id;
    const state = parseFilterState(
      `?species=human&q=watts&cat=${validCat},bogus&ds=${validDs},missing&type=numeric&rel=redacted&calc=1&coded=1&ai=1&v=${encodeURIComponent(validVar)}`,
      dict,
    );
    expect(state).toEqual({
      species: 'human',
      dictType: 'phenotype',
      q: 'watts',
      cat: [validCat],
      ds: [validDs],
      type: ['numeric'],
      rel: 'redacted',
      calc: true,
      coded: true,
      ai: true,
      v: validVar,
    });
    const serialized = serializeFilterState(state);
    expect(serialized).toContain('species=human');
    expect(serialized).toContain(`cat=${validCat}`);
    expect(serialized).toContain(`v=${validVar}`);
    expect(serialized).not.toContain('%2F');
    expect(serialized).not.toContain('%2C');
    expect(serializeFilterState(EMPTY_FILTER_STATE)).toBe('');
    expect(
      parseFilterState('?species=invalid&rel=invalid&v=nonexistent/x', dict),
    ).toMatchObject({
      species: 'all',
      dictType: 'phenotype',
      rel: '',
      v: '',
    });
  });

  test('deduplicates multi-value params and preserves unescaped commas', () => {
    const [cat1, cat2] = dict.categories;
    const state = parseFilterState(
      `?cat=${cat1.id},${cat1.id},${cat2.id}&type=numeric,numeric,string`,
      dict,
    );
    expect(state.cat).toEqual([cat1.id, cat2.id]);
    expect(state.type).toEqual(['numeric', 'string']);
    const serialized = serializeFilterState(state);
    expect(serialized).toContain(`cat=${cat1.id},${cat2.id}`);
    expect(serialized).toContain('type=numeric,string');
  });
});

describe('search, ranking, regex safety, and highlighting', () => {
  test('tokenizeQuery splits and lowercases whitespace-separated terms', () => {
    expect(tokenizeQuery('  Blood   PRESSURE \t mmHg ')).toEqual([
      'blood',
      'pressure',
      'mmhg',
    ]);
    expect(tokenizeQuery('')).toEqual([]);
  });

  test('ranks exact name > prefix > label word boundary and demotes boilerplate (>20 datasets)', () => {
    const vars = [
      {
        id: 'a/bp',
        name: 'bp',
        dataset: 'a',
        label: 'Blood pressure',
        _name: 'bp',
        _label: 'blood pressure',
        _hay: 'bp blood pressure',
        dataset_count: 25,
        sequence: 1,
      },
      {
        id: 'b/bp',
        name: 'bp',
        dataset: 'b',
        label: 'Blood pressure',
        _name: 'bp',
        _label: 'blood pressure',
        _hay: 'bp blood pressure',
        dataset_count: 1,
        sequence: 1,
      },
      {
        id: 'b/bp_sys',
        name: 'bp_sys',
        dataset: 'b',
        label: 'Systolic',
        _name: 'bp_sys',
        _label: 'systolic',
        _hay: 'bp_sys systolic',
        dataset_count: 1,
        sequence: 2,
      },
    ];
    const order = new Map([
      ['a', 0],
      ['b', 1],
    ]);
    const ranked = rankVariables(
      vars,
      { ...EMPTY_FILTER_STATE, q: 'bp' },
      order,
    );
    expect(ranked.map((v) => v.id)).toEqual(['b/bp', 'a/bp', 'b/bp_sys']);
  });

  test('boosts multi-token exact phrase in label and uses dataset/sequence tie-break', () => {
    const vars = [
      {
        id: 'b/x1',
        name: 'x1',
        dataset: 'b',
        label: 'Heart rate resting',
        _name: 'x1',
        _label: 'heart rate resting',
        _hay: 'x1 heart rate resting',
        dataset_count: 1,
        sequence: 1,
      },
      {
        id: 'a/x2',
        name: 'x2',
        dataset: 'a',
        label: 'Heart and rate resting',
        _name: 'x2',
        _label: 'heart and rate resting',
        _hay: 'x2 heart and rate resting',
        dataset_count: 1,
        sequence: 2,
      },
    ];
    const order = new Map([
      ['a', 0],
      ['b', 1],
    ]);
    const ranked = rankVariables(
      vars,
      { ...EMPTY_FILTER_STATE, q: 'heart rate' },
      order,
    );
    expect(ranked.map((v) => v.id)).toEqual(['b/x1', 'a/x2']);

    const defaultRanked = rankVariables(vars, EMPTY_FILTER_STATE, order);
    expect(defaultRanked.map((v) => v.id)).toEqual(['a/x2', 'b/x1']);
  });

  test('handles regex metacharacters like (WU 0) and [mg/dL]+ without throwing', () => {
    const vars = [
      {
        id: 'a/wu0',
        name: 'wuwatt0',
        dataset: 'a',
        label: '(WU 0) Watts [mg/dL]+',
        _name: 'wuwatt0',
        _label: '(wu 0) watts [mg/dl]+',
        _hay: 'wuwatt0 (wu 0) watts [mg/dl]+',
        dataset_count: 1,
        sequence: 1,
      },
    ];
    const order = new Map([['a', 0]]);
    expect(() =>
      rankVariables(
        vars,
        { ...EMPTY_FILTER_STATE, q: '(WU 0) [mg/dL]+' },
        order,
      ),
    ).not.toThrow();
    const segs = highlightSegments('(WU 0) Watts', ['(wu 0)']);
    expect(segs).toEqual([
      { text: '(WU 0)', match: true },
      { text: ' Watts', match: false },
    ]);
    expect(highlightSegments('', ['watts'])).toEqual([]);
    expect(highlightSegments('Watts', [])).toEqual([
      { text: 'Watts', match: false },
    ]);
  });
});

describe('cross-facet counts and filtering', () => {
  test('computes counts per facet with its own filter skipped', () => {
    const state = { ...EMPTY_FILTER_STATE, rel: 'redacted' };
    const counts = computeFacetCounts(dict.variables, state);
    const totalAll = dict.variables.filter((v) => v.release === 'all').length;
    const totalRedacted = dict.variables.filter(
      (v) => v.release === 'redacted',
    ).length;
    expect(counts.rel.all).toBe(totalAll);
    expect(counts.rel.redacted).toBe(totalRedacted);
    expect(filterVariables(dict.variables, state)).toHaveLength(totalRedacted);
  });

  test('filters by calc, coded, ai, type, cat, and ds', () => {
    const calcVars = filterVariables(dict.variables, {
      ...EMPTY_FILTER_STATE,
      calc: true,
    });
    expect(calcVars.length).toBeGreaterThan(0);
    expect(calcVars.every((v) => v.calculated)).toBe(true);

    const codedVars = filterVariables(dict.variables, {
      ...EMPTY_FILTER_STATE,
      coded: true,
    });
    expect(codedVars.length).toBeGreaterThan(0);
    expect(codedVars.every((v) => v.categories.length > 0)).toBe(true);

    const aiVars = filterVariables(dict.variables, {
      ...EMPTY_FILTER_STATE,
      ai: true,
    });
    expect(aiVars.length).toBeGreaterThan(0);
    expect(aiVars.every((v) => v.ai !== null)).toBe(true);
  });

  test('filters by species (all, human, rat) and computes species facet counts', () => {
    const mixed = [
      { ...dict.variables[0], id: 'h/v1', _species: 'human' },
      { ...dict.variables[1], id: 'r/v2', _species: 'rat' },
    ];
    expect(
      filterVariables(mixed, { ...EMPTY_FILTER_STATE, species: 'all' }),
    ).toHaveLength(2);
    expect(
      filterVariables(mixed, { ...EMPTY_FILTER_STATE, species: 'human' }).map(
        (v) => v.id,
      ),
    ).toEqual(['h/v1']);
    expect(
      filterVariables(mixed, { ...EMPTY_FILTER_STATE, species: 'rat' }).map(
        (v) => v.id,
      ),
    ).toEqual(['r/v2']);

    const counts = computeFacetCounts(mixed, {
      ...EMPTY_FILTER_STATE,
      species: 'rat',
    });
    expect(counts.species).toEqual({ all: 2, human: 1, rat: 1 });
  });
});

describe('buildCsvContent', () => {
  test('starts with UTF-8 BOM, escapes quotes/commas, maps release labels, and toggles AI columns', () => {
    const sample = [
      {
        name: 'v1',
        dataset: dict.datasets[0].id,
        label: 'Label, with "quotes"',
        data_type: 'numeric',
        release: 'redacted',
        calculated: true,
        sequence: 1,
        versions: ['v1', 'v2'],
        categories: [{ code: '1', label: 'Yes' }],
        range: { min: 0, max: 50 },
        _cat: dict.datasets[0].data_category || '',
        ai: {
          text: 'Context text',
          confidence: 'high',
          sources: ['Protocol v3.1'],
        },
      },
    ];

    const withAi = buildCsvContent(sample, {
      datasetsById,
      categoriesById,
      hasAiContext: true,
    });
    expect(withAi.startsWith('\uFEFFcategory,dataset,variable,')).toBe(true);
    expect(withAi).toContain('ai_generated_context,ai_confidence,ai_sources');
    expect(withAi).toContain('"Label, with ""quotes"""');
    expect(withAi).toContain(',redacted,true,1,v1 v2,1=Yes,0,50,');
    expect(withAi).toContain('\r\n');

    const withoutAi = buildCsvContent(sample, {
      datasetsById,
      categoriesById,
      hasAiContext: false,
    });
    expect(withoutAi).not.toContain('ai_generated_context');
  });
});
