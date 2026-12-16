import axios from 'axios';
import defaultTaxonomy from '../../DataDictionary/taxonomy.json';
import mockDictionary from '../../DataDictionary/mockDictionary';

const dictionaryCache = new Map();

function slugify(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function unwrapPayload(rawPayload) {
  let payload = rawPayload;
  if (
    payload &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    Object.prototype.hasOwnProperty.call(payload, 'result')
  ) {
    payload = payload.result;
  }
  if (typeof payload === 'string') {
    return JSON.parse(payload);
  }
  return payload || {};
}

function extractRawDatasetsAndVariables(payload) {
  if (Array.isArray(payload)) {
    const rawVariables = [];
    payload.forEach((ds) => {
      if (ds && Array.isArray(ds.variables)) {
        ds.variables.forEach((v) => {
          rawVariables.push({ ...v, dataset: v?.dataset ?? ds.id });
        });
      }
    });
    return { rawDatasets: payload, rawVariables };
  }

  const rawDatasets = Array.isArray(payload?.datasets) ? payload.datasets : [];
  if (Array.isArray(payload?.variables)) {
    return { rawDatasets, rawVariables: payload.variables };
  }

  const rawVariables = [];
  rawDatasets.forEach((ds) => {
    if (ds && Array.isArray(ds.variables)) {
      ds.variables.forEach((v) => {
        rawVariables.push({ ...v, dataset: v?.dataset ?? ds.id });
      });
    }
  });
  return { rawDatasets, rawVariables };
}

function normalizeSpecies(value) {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'rat' || normalized === 'rats') {
    return 'rat';
  }
  if (normalized === 'human' || normalized === 'humans') {
    return 'human';
  }
  return 'human';
}

function normalizeDictType(value) {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (!normalized || normalized === 'phenotype') {
    return 'phenotype';
  }
  return 'other';
}

function normalizeRelease(value) {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'releasable' || /^(?:1\s*-\s*)?all$/.test(normalized)) {
    return 'all';
  }
  if (
    normalized === 'internal' ||
    normalized === 'redacted' ||
    /^(?:3\s*-\s*)?high[\s_-]?risk$/.test(normalized)
  ) {
    return 'redacted';
  }
  return 'unknown';
}

function normalizeDataType(value) {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'int' || normalized === 'integer') {
    return 'numeric';
  }
  return normalized;
}

function normalizeBoolean(value) {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return value !== 0 && !Number.isNaN(value);
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
      return true;
    }
    if (
      normalized === 'false' ||
      normalized === '0' ||
      normalized === 'no' ||
      normalized === ''
    ) {
      return false;
    }
  }
  return Boolean(value);
}

function formatVersion(value) {
  const s = String(value ?? '').trim();
  if (!s) {
    return '';
  }
  return /^\d+$/.test(s) ? `v${s}` : s;
}

function normalizeVersions(v) {
  if (Array.isArray(v?.versions)) {
    return v.versions.map(formatVersion).filter(Boolean);
  }
  const single = formatVersion(v?.version);
  return single ? [single] : [];
}

function normalizeCategories(v) {
  if (Array.isArray(v?.categories)) {
    return v.categories.map((c) => ({
      code: c?.code ?? '',
      label: c?.label ?? '',
    }));
  }
  const rawCodes = String(v?.categorical_values ?? '').trim();
  const rawDefs = String(v?.category_definitions ?? '').trim();
  if (!rawCodes && !rawDefs) {
    return [];
  }
  const codes = rawCodes ? rawCodes.split('|').map((s) => s.trim()) : [];
  const defs = rawDefs ? rawDefs.split('|').map((s) => s.trim()) : [];
  const count = Math.max(codes.length, defs.length);
  const pairs = [];
  for (let i = 0; i < count; i += 1) {
    const code = codes[i] ?? '';
    const label = defs[i] ?? '';
    if (code || label) {
      pairs.push({ code, label });
    }
  }
  return pairs;
}

function resolveVariableDatasetId(v) {
  if (v?.dataset !== undefined && v?.dataset !== null && String(v.dataset)) {
    return String(v.dataset);
  }
  return v?.data_set_name ? slugify(v.data_set_name) : '';
}

function normalizeRange(range) {
  if (!range || typeof range !== 'object') {
    return null;
  }
  const min =
    typeof range.min === 'number' && !Number.isNaN(range.min)
      ? range.min
      : null;
  const max =
    typeof range.max === 'number' && !Number.isNaN(range.max)
      ? range.max
      : null;
  if (min === null && max === null) {
    return null;
  }
  return { min, max };
}

function normalizeAi(ai) {
  if (!ai || typeof ai !== 'object') {
    return null;
  }
  const text = typeof ai.text === 'string' ? ai.text.trim() : '';
  if (!text) {
    return null;
  }
  if (
    String(ai.status || '')
      .trim()
      .toLowerCase() === 'rejected'
  ) {
    return null;
  }
  return {
    text,
    confidence: ai.confidence ?? null,
    sources: Array.isArray(ai.sources) ? ai.sources : [],
    status:
      typeof ai.status === 'string' && ai.status.trim()
        ? ai.status.trim()
        : 'Experimental draft.',
    generated_by: ai.generated_by ?? null,
    generated_at: ai.generated_at ?? null,
    shared_with: ai.shared_with ?? null,
  };
}

function resolveDatasetTaxonomy(dataset, taxDatasets) {
  const id = String(dataset?.id ?? '');
  const name = dataset?.name ?? dataset?.label ?? id;
  const matchedTax = taxDatasets[id] || taxDatasets[slugify(name)] || null;

  const domain =
    (typeof dataset?.domain === 'string' && dataset.domain.trim()) ||
    matchedTax?.domain ||
    'Other';
  const data_category =
    (typeof dataset?.data_category === 'string' &&
      dataset.data_category.trim()) ||
    matchedTax?.data_category ||
    null;

  return { id, name, domain, data_category };
}

function buildOrderedCategories(payloadCategories, taxCategories, datasets) {
  const referencedIds = new Set(
    datasets.map((d) => d.data_category).filter(Boolean),
  );
  const categoryById = new Map();
  const ordered = [];

  const register = (cat) => {
    if (
      !cat ||
      !cat.id ||
      !referencedIds.has(cat.id) ||
      categoryById.has(cat.id)
    ) {
      return;
    }
    const normalized = {
      id: cat.id,
      label: cat.label ?? cat.name ?? cat.id,
      name: cat.name ?? cat.label ?? cat.id,
    };
    categoryById.set(cat.id, normalized);
    ordered.push(normalized);
  };

  if (Array.isArray(payloadCategories)) {
    payloadCategories.forEach(register);
  }
  if (Array.isArray(taxCategories)) {
    taxCategories.forEach(register);
  }

  referencedIds.forEach((id) => {
    if (!categoryById.has(id)) {
      const fallback = { id, label: id, name: id };
      categoryById.set(id, fallback);
      ordered.push(fallback);
    }
  });

  return { categories: ordered, categoryById };
}

function buildOrderedDomains(taxDomains, datasets) {
  const presentDomains = new Set(datasets.map((d) => d.domain).filter(Boolean));
  const orderedTaxDomains = (
    Array.isArray(taxDomains) ? taxDomains : []
  ).filter((d) => d !== 'Other');
  const taxDomainSet = new Set(orderedTaxDomains);

  const domains = orderedTaxDomains.filter((d) => presentDomains.has(d));
  const customDomains = [...presentDomains]
    .filter((d) => !taxDomainSet.has(d) && d !== 'Other')
    .sort((a, b) => a.localeCompare(b));
  domains.push(...customDomains);

  if (presentDomains.has('Other')) {
    domains.push('Other');
  }
  return domains;
}

/**
 * Normalize a raw API or mock phenotype data dictionary payload into the canonical model.
 * @param {object|Array|string} rawPayload
 * @param {object} [taxonomy]
 * @returns {object}
 */
export function normalizeDictionaryResponse(
  rawPayload,
  taxonomy = defaultTaxonomy,
) {
  const payload = unwrapPayload(rawPayload);
  const { rawDatasets, rawVariables } = extractRawDatasetsAndVariables(payload);
  const taxDatasets = taxonomy?.datasets || {};

  const defaultSpecies = normalizeSpecies(
    payload?.meta?.species ?? payload?.studies?.[0]?.species ?? 'human',
  );
  const defaultDictType = normalizeDictType(
    payload?.meta?.dictionary_type ??
      payload?.studies?.[0]?.dictionary_type ??
      'phenotype',
  );

  const datasets = [];
  const datasetById = new Map();

  const ensureDataset = (rawDs) => {
    const { id, name, domain, data_category } = resolveDatasetTaxonomy(
      rawDs,
      taxDatasets,
    );
    if (!id || datasetById.has(id)) {
      return datasetById.get(id);
    }
    const versions = Array.isArray(rawDs?.versions)
      ? rawDs.versions
      : rawDs?.versions
        ? [rawDs.versions]
        : [];
    const normalized = {
      id,
      name,
      domain,
      data_category,
      species: rawDs?.species
        ? normalizeSpecies(rawDs.species)
        : defaultSpecies,
      dictionary_type: rawDs?.dictionary_type
        ? normalizeDictType(rawDs.dictionary_type)
        : defaultDictType,
      versions,
      studyLabel: rawDs?.studyLabel ?? rawDs?.study_label ?? null,
      variable_count: 0,
      releasable_count: 0,
      redacted_count: 0,
    };
    datasetById.set(id, normalized);
    datasets.push(normalized);
    return normalized;
  };

  rawDatasets.forEach(ensureDataset);
  rawVariables.forEach((v) => {
    const dsId = resolveVariableDatasetId(v);
    if (dsId && !datasetById.has(dsId)) {
      ensureDataset({
        id: dsId,
        name: v?.data_set_name ? String(v.data_set_name).trim() : dsId,
        species: v?.species,
        dictionary_type: v?.dictionary_type,
      });
    }
  });

  const { categories, categoryById } = buildOrderedCategories(
    payload?.data_categories,
    taxonomy?.data_categories,
    datasets,
  );
  const domains = buildOrderedDomains(taxonomy?.domains, datasets);

  const datasetsPerVarName = new Map();
  rawVariables.forEach((v) => {
    const varName = String(v?.name ?? v?.field_name ?? '');
    const dsId = resolveVariableDatasetId(v);
    if (!datasetsPerVarName.has(varName)) {
      datasetsPerVarName.set(varName, new Set());
    }
    if (dsId) {
      datasetsPerVarName.get(varName).add(dsId);
    }
  });

  const seenVarIds = new Set();
  const variables = rawVariables.map((v, idx) => {
    const name = String(v?.name ?? v?.field_name ?? '');
    const dataset = resolveVariableDatasetId(v);
    const rawLabel = v?.label ?? v?.field_name_description;
    const label = typeof rawLabel === 'string' ? rawLabel : '';
    const data_type = normalizeDataType(v?.data_type);
    const release = normalizeRelease(v?.release ?? v?.external_data_release);
    const sequence = v?.sequence ?? null;
    const versions = normalizeVersions(v);
    const codedCategories = normalizeCategories(v);
    const range = normalizeRange(v?.range);
    const ai = normalizeAi(v?.ai);

    const baseId = `${dataset}/${name}`;
    let id = baseId;
    if (seenVarIds.has(id)) {
      id = `${baseId}#${sequence ?? idx}`;
      if (seenVarIds.has(id)) {
        id = `${baseId}#${idx}`;
      }
    }
    seenVarIds.add(id);

    const dsObj = datasetById.get(dataset);
    if (dsObj) {
      dsObj.variable_count += 1;
      if (release === 'all') {
        dsObj.releasable_count += 1;
      } else if (release === 'redacted') {
        dsObj.redacted_count += 1;
      }
    }

    const catObj = dsObj?.data_category
      ? categoryById.get(dsObj.data_category)
      : null;
    const _cat = String(dsObj?.data_category || '').toLowerCase();
    const _name = name.toLowerCase();
    const _label = label.toLowerCase();
    const codedLabels = codedCategories.map((c) => c.label).filter(Boolean);
    const _hay = [
      name,
      label,
      dsObj?.name,
      catObj?.label,
      catObj?.name,
      ...codedLabels,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const _species = v?.species
      ? normalizeSpecies(v.species)
      : dsObj?.species || defaultSpecies;
    const _dictType = v?.dictionary_type
      ? normalizeDictType(v.dictionary_type)
      : dsObj?.dictionary_type || defaultDictType;

    return {
      id,
      name,
      dataset,
      label,
      data_type,
      release,
      calculated: normalizeBoolean(
        v?.calculated ?? v?.calculated_created_variable,
      ),
      sequence,
      versions,
      categories: codedCategories,
      range,
      dataset_count: datasetsPerVarName.get(name)?.size || 1,
      ai,
      _species,
      _dictType,
      _cat,
      _hay,
      _name,
      _label,
    };
  });

  const releaseMeta =
    payload?.meta?.release ?? payload?.studies?.[0]?.dmaqc_release ?? null;
  const descriptionMeta =
    payload?.meta?.description ?? payload?.studies?.[0]?.description ?? null;
  const hasAiContext = variables.some((v) => v.ai !== null);

  return {
    meta: {
      release: releaseMeta,
      description: descriptionMeta,
      isPlaceholder: false,
      hasAiContext,
    },
    categories,
    domains,
    datasets,
    variables,
  };
}

function getApiConfig() {
  const baseUrl =
    (import.meta.env.DEV && import.meta.env.VITE_API_SERVICE_ADDRESS_DEV) ||
    import.meta.env.VITE_API_SERVICE_ADDRESS ||
    '';
  const endpoint = import.meta.env.VITE_DATA_DICTIONARY_ENDPOINT || '';
  const apiKey =
    (import.meta.env.DEV && import.meta.env.VITE_API_SERVICE_KEY_DEV) ||
    import.meta.env.VITE_API_SERVICE_KEY ||
    '';

  return {
    baseUrl: String(baseUrl).trim(),
    endpoint: String(endpoint).trim(),
    apiKey: String(apiKey).trim(),
  };
}

function serializeParams(params) {
  const sorted = Object.keys(params)
    .sort()
    .reduce((acc, key) => {
      acc[key] = params[key];
      return acc;
    }, {});
  return JSON.stringify(sorted);
}

/**
 * Fetch and normalize the human phenotype data dictionary, or return the bundled mock fallback when unconfigured.
 * @param {object} [options]
 * @param {boolean} [options.forceRefresh=false]
 * @param {object} [options.params={}]
 * @returns {Promise<object>}
 */
export async function fetchHumanPhenotypeDictionary({
  forceRefresh = false,
  params = {},
} = {}) {
  const { baseUrl, endpoint, apiKey } = getApiConfig();

  const isAbsoluteEndpoint = /^https?:\/\//i.test(endpoint);

  if (!endpoint || (!isAbsoluteEndpoint && !baseUrl)) {
    const cacheKey = '__placeholder__';
    if (!forceRefresh && dictionaryCache.has(cacheKey)) {
      return dictionaryCache.get(cacheKey);
    }
    const normalized = normalizeDictionaryResponse(
      mockDictionary,
      defaultTaxonomy,
    );
    const placeholder = {
      ...normalized,
      meta: {
        ...normalized.meta,
        isPlaceholder: true,
      },
    };
    dictionaryCache.set(cacheKey, placeholder);
    return placeholder;
  }

  const url = isAbsoluteEndpoint
    ? endpoint
    : `${baseUrl.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
  const requestParams = { ...params };
  if (!isAbsoluteEndpoint && apiKey) {
    requestParams.key = apiKey;
  }

  const cacheKey = `${url}?${serializeParams(requestParams)}`;
  if (!forceRefresh && dictionaryCache.has(cacheKey)) {
    return dictionaryCache.get(cacheKey);
  }

  const response = await axios.get(url, { params: requestParams });
  const normalized = normalizeDictionaryResponse(
    response?.data,
    defaultTaxonomy,
  );
  dictionaryCache.set(cacheKey, normalized);
  return normalized;
}

/**
 * Clear the in-memory dictionary cache.
 */
export function clearDictionaryCache() {
  dictionaryCache.clear();
}
