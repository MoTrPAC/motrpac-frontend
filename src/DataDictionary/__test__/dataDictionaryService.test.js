import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import taxonomy from '../taxonomy.json';
import {
  normalizeDictionaryResponse,
  fetchHumanPhenotypeDictionary,
  clearDictionaryCache,
} from '../../lib/api/dataDictionaryService';

vi.mock('axios');

describe('taxonomy.json', () => {
  test('contains the authoritative 8 domains, 22 categories, and 60 CRF mappings', () => {
    expect(taxonomy.domains).toHaveLength(8);
    expect(taxonomy.data_categories).toHaveLength(22);
    expect(Object.keys(taxonomy.datasets)).toHaveLength(60);
    expect(taxonomy.datasets['1rm_assessment_test']).toEqual({
      domain: 'Fitness & function',
      data_category: 'strength',
    });
  });
});

describe('normalizeDictionaryResponse', () => {
  test('normalizes flat payload, release synonyms, duplicate names, numeric 0 ranges, and null fields', () => {
    const raw = {
      result: JSON.stringify({
        meta: { release: 'DMAQC 1.07' },
        datasets: [
          {
            id: '1rm_assessment_test',
            name: '1RM Assessment Test',
            versions: ['v1'],
          },
          { id: 'custom_new_crf', name: 'Custom New CRF' },
        ],
        variables: [
          {
            name: 'pid',
            dataset: '1rm_assessment_test',
            label: 'Participant ID',
            data_type: 'numeric',
            release: 'internal',
            sequence: 1,
          },
          {
            name: 'pid',
            dataset: 'custom_new_crf',
            label: null,
            data_type: 'NUMERIC',
            release: 'high_risk',
            sequence: 1,
            range: { min: 0, max: null },
          },
          {
            name: 'dup_var',
            dataset: 'custom_new_crf',
            label: 'First',
            data_type: 'string',
            release: 'releasable',
            sequence: 2,
            range: { min: null, max: null },
          },
          {
            name: 'dup_var',
            dataset: 'custom_new_crf',
            label: 'Second',
            data_type: 'string',
            release: 'other',
            sequence: 3,
          },
        ],
      }),
    };

    const dict = normalizeDictionaryResponse(raw, taxonomy);

    expect(dict.meta).toEqual({
      release: 'DMAQC 1.07',
      description: null,
      isPlaceholder: false,
      hasAiContext: false,
    });
    expect(dict.domains).toEqual(['Fitness & function', 'Other']);
    expect(dict.categories.map((c) => c.id)).toEqual(['strength']);
    expect(dict.datasets[1]).toMatchObject({
      id: 'custom_new_crf',
      domain: 'Other',
      data_category: null,
      variable_count: 3,
      releasable_count: 1,
      redacted_count: 1,
    });
    expect(dict.variables[0]).toMatchObject({
      id: '1rm_assessment_test/pid',
      release: 'redacted',
      dataset_count: 2,
    });
    expect(dict.variables[1]).toMatchObject({
      release: 'redacted',
      label: '',
      data_type: 'numeric',
      range: { min: 0, max: null },
      categories: [],
      versions: [],
    });
    expect(dict.variables[2]).toMatchObject({ release: 'all', range: null });
    expect(dict.variables[3].id).toBe('custom_new_crf/dup_var#3');
    expect(dict.variables[3].release).toBe('unknown');
  });

  test('accepts per-CRF nested array input, prefers API taxonomy, and filters rejected AI annotations', () => {
    const raw = [
      {
        id: 'resting_ecg',
        name: 'Resting ECG',
        domain: 'Custom Domain',
        data_category: 'ecg',
        variables: [
          {
            name: 'hr',
            label: 'Heart rate',
            data_type: 'numeric',
            release: 'all',
            ai: { text: 'Valid context', confidence: 'high' },
          },
          {
            name: 'bad_ai',
            label: 'Other',
            data_type: 'string',
            release: 'all',
            ai: { text: 'Do not show', status: 'Rejected' },
          },
        ],
      },
    ];

    const dict = normalizeDictionaryResponse(raw, taxonomy);

    expect(dict.meta.hasAiContext).toBe(true);
    expect(dict.datasets[0].domain).toBe('Custom Domain');
    expect(dict.variables[0].ai).toMatchObject({
      text: 'Valid context',
      status: 'Experimental draft.',
      sources: [],
    });
    expect(dict.variables[1].ai).toBeNull();
  });

  test('matches taxonomy by slugified dataset name when id differs', () => {
    const raw = {
      datasets: [{ id: 'crf-grip', name: 'Grip Strength' }],
      variables: [
        {
          name: 'grip1',
          dataset: 'crf-grip',
          label: 'Grip 1',
          data_type: 'numeric',
          release: 'all',
        },
      ],
    };
    const dict = normalizeDictionaryResponse(raw, taxonomy);
    expect(dict.datasets[0]).toMatchObject({
      domain: 'Fitness & function',
      data_category: 'strength',
    });
  });

  test('orders domains as taxonomy order, custom API domains alphabetically, then Other last, and preserves studies fallback metadata', () => {
    const raw = {
      studies: [
        {
          dmaqc_release: 'DMAQC 2.0',
          description: 'Human phenotype release',
        },
      ],
      datasets: [
        { id: 'unmapped', name: 'Unmapped' },
        { id: 'custom_b', name: 'Custom B', domain: 'Zeta Domain' },
        { id: 'custom_a', name: 'Custom A', domain: 'Alpha Domain' },
        { id: 'adverse_event_log', name: 'Adverse Event Log' },
        { id: 'demographics', name: 'Demographics' },
      ],
      variables: [
        {
          name: 'v1',
          dataset: 'demographics',
          label: 'V1',
          data_type: 'string',
          release: 'all',
          categories: [{ code: '1', label: 'Yes' }],
        },
      ],
    };

    const dict = normalizeDictionaryResponse(raw, taxonomy);

    expect(dict.meta).toEqual({
      release: 'DMAQC 2.0',
      description: 'Human phenotype release',
      isPlaceholder: false,
      hasAiContext: false,
    });
    expect(dict.domains).toEqual([
      'Enrollment & screening',
      'Safety',
      'Alpha Domain',
      'Zeta Domain',
      'Other',
    ]);
    expect(dict.variables[0]._cat).toBe('demographics');
    expect(dict.variables[0]._name).toBe('v1');
    expect(dict.variables[0]._label).toBe('v1');
    expect(dict.variables[0]._hay).toContain('yes');
    expect(dict.variables[0]._hay).toContain('demographics');
  });

  test('normalizes raw DMAQC TSV values (1 - All, 3 - High Risk, int -> numeric, TRUE/FALSE strings, pipe-delimited codes)', () => {
    const raw = {
      variables: [
        {
          field_name: 'age_yrs',
          data_set_name: 'Demographics',
          version: '2',
          external_data_release: '1 - All',
          data_type: 'int',
          field_name_description: 'Age in years',
          calculated_created_variable: 'FALSE',
          categorical_values: '',
          category_definitions: '',
        },
        {
          field_name: 'd_birth',
          data_set_name: 'Demographics',
          version: '1',
          external_data_release: '3 - High Risk',
          data_type: 'INT',
          field_name_description: 'Date of birth',
          calculated_created_variable: 'TRUE',
          categorical_values: '0 | 1',
          category_definitions: 'No | Yes',
        },
      ],
    };

    const dict = normalizeDictionaryResponse(raw, taxonomy);

    expect(dict.datasets).toHaveLength(1);
    expect(dict.datasets[0]).toMatchObject({
      id: 'demographics',
      name: 'Demographics',
      domain: 'Enrollment & screening',
      data_category: 'demographics',
    });
    expect(dict.variables[0]).toMatchObject({
      id: 'demographics/age_yrs',
      name: 'age_yrs',
      label: 'Age in years',
      data_type: 'numeric',
      release: 'all',
      calculated: false,
      versions: ['v2'],
      categories: [],
    });
    expect(dict.variables[1]).toMatchObject({
      id: 'demographics/d_birth',
      name: 'd_birth',
      label: 'Date of birth',
      data_type: 'numeric',
      release: 'redacted',
      calculated: true,
      versions: ['v1'],
      categories: [
        { code: '0', label: 'No' },
        { code: '1', label: 'Yes' },
      ],
    });
  });

  test('normalizes dataset and variable species (human/rat) and dictionary_type', () => {
    const raw = {
      datasets: [
        { id: 'demographics', name: 'Demographics', species: 'Human' },
        { id: 'rat_body_weight', name: 'Rat Body Weight', species: 'Rat' },
      ],
      variables: [
        {
          name: 'age',
          dataset: 'demographics',
          label: 'Age',
          data_type: 'numeric',
          release: 'all',
        },
        {
          name: 'weight_g',
          dataset: 'rat_body_weight',
          label: 'Body weight (g)',
          data_type: 'numeric',
          release: 'all',
        },
      ],
    };

    const dict = normalizeDictionaryResponse(raw, taxonomy);

    expect(dict.datasets[0]).toMatchObject({
      id: 'demographics',
      species: 'human',
      dictionary_type: 'phenotype',
    });
    expect(dict.datasets[1]).toMatchObject({
      id: 'rat_body_weight',
      species: 'rat',
      dictionary_type: 'phenotype',
    });
    expect(dict.variables[0]._species).toBe('human');
    expect(dict.variables[1]._species).toBe('rat');
  });
});

describe('fetchHumanPhenotypeDictionary', () => {
  beforeEach(() => {
    clearDictionaryCache();
    vi.clearAllMocks();
  });
  afterEach(() => vi.unstubAllEnvs());

  test('returns placeholder mock dictionary when API env vars are unset', async () => {
    vi.stubEnv('VITE_API_SERVICE_ADDRESS', '');
    vi.stubEnv('VITE_API_SERVICE_ADDRESS_DEV', '');
    vi.stubEnv('VITE_DATA_DICTIONARY_ENDPOINT', '');

    const dict = await fetchHumanPhenotypeDictionary();
    expect(dict.meta.isPlaceholder).toBe(true);
    expect(dict.datasets.length).toBeGreaterThan(0);
    expect(dict.variables.some((v) => v.release === 'redacted')).toBe(true);
    expect(dict.variables.some((v) => v.ai !== null)).toBe(true);
    expect(dict.domains).toContain('Other');
    expect(axios.get).not.toHaveBeenCalled();
  });

  test('fetches configured endpoint with ?key= param, caches response, and throws on failure', async () => {
    vi.stubEnv('VITE_API_SERVICE_ADDRESS', 'https://api.example.org');
    vi.stubEnv('VITE_API_SERVICE_ADDRESS_DEV', '');
    vi.stubEnv(
      'VITE_DATA_DICTIONARY_ENDPOINT',
      '/data-dictionary/phenotype/human',
    );
    vi.stubEnv('VITE_API_SERVICE_KEY', 'test-key');
    vi.stubEnv('VITE_API_SERVICE_KEY_DEV', '');
    axios.get.mockResolvedValueOnce({
      data: {
        datasets: [{ id: 'demographics', name: 'Demographics' }],
        variables: [
          {
            name: 'sex',
            dataset: 'demographics',
            label: 'Sex',
            data_type: 'string',
            release: 'all',
          },
        ],
      },
    });

    const first = await fetchHumanPhenotypeDictionary();
    const second = await fetchHumanPhenotypeDictionary();
    expect(first.meta.isPlaceholder).toBe(false);
    expect(second).toBe(first);
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get).toHaveBeenCalledWith(
      'https://api.example.org/data-dictionary/phenotype/human',
      {
        params: { key: 'test-key' },
      },
    );

    axios.get.mockRejectedValueOnce(new Error('Network down'));
    await expect(
      fetchHumanPhenotypeDictionary({ forceRefresh: true }),
    ).rejects.toThrow('Network down');
  });

  test('omits key param when API key is unset', async () => {
    vi.stubEnv('VITE_API_SERVICE_ADDRESS', 'https://api.example.org/');
    vi.stubEnv('VITE_API_SERVICE_ADDRESS_DEV', '');
    vi.stubEnv(
      'VITE_DATA_DICTIONARY_ENDPOINT',
      'data-dictionary/phenotype/human',
    );
    vi.stubEnv('VITE_API_SERVICE_KEY', '');
    vi.stubEnv('VITE_API_SERVICE_KEY_DEV', '');
    axios.get.mockResolvedValueOnce({
      data: {
        datasets: [{ id: 'demographics', name: 'Demographics' }],
        variables: [],
      },
    });

    await fetchHumanPhenotypeDictionary();
    expect(axios.get).toHaveBeenCalledWith(
      'https://api.example.org/data-dictionary/phenotype/human',
      {
        params: {},
      },
    );
  });

  test('uses full URL in VITE_DATA_DICTIONARY_ENDPOINT directly without touching baseUrl or leaking API key', async () => {
    vi.stubEnv('VITE_API_SERVICE_ADDRESS', 'https://api.example.org');
    vi.stubEnv('VITE_API_SERVICE_ADDRESS_DEV', 'https://dev-api.example.org');
    vi.stubEnv(
      'VITE_DATA_DICTIONARY_ENDPOINT',
      'http://127.0.0.1:8765/data-dictionary/phenotype/human',
    );
    vi.stubEnv('VITE_API_SERVICE_KEY', 'prod-secret');
    vi.stubEnv('VITE_API_SERVICE_KEY_DEV', 'dev-secret');
    axios.get.mockResolvedValueOnce({
      data: {
        datasets: [{ id: 'demographics', name: 'Demographics' }],
        variables: [],
      },
    });

    const dict = await fetchHumanPhenotypeDictionary();
    expect(dict.meta.isPlaceholder).toBe(false);
    expect(axios.get).toHaveBeenCalledWith(
      'http://127.0.0.1:8765/data-dictionary/phenotype/human',
      {
        params: {},
      },
    );
  });
});
