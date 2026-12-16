export const PAGE_SIZE = 150;

export const TYPE_ORDER = ['numeric', 'string', 'boolean', 'date', 'datetime'];

export const RELEASE_META = {
  all: {
    short: 'Releasable',
    long: 'Releasable',
    csv: 'releasable',
    badgeClass: 'is-releasable',
    tooltip: '',
  },
  redacted: {
    short: 'Redacted',
    long: 'Redacted',
    csv: 'redacted',
    badgeClass: 'is-redacted',
    tooltip: 'Values for this variable are redacted in released datasets',
  },
  unknown: {
    short: 'Unknown',
    long: 'Unknown',
    csv: 'unknown',
    badgeClass: 'is-unknown',
    tooltip: '',
  },
};

export const SPECIES_OPTIONS = [
  { id: 'all', label: 'Both' },
  { id: 'human', label: 'Human' },
  { id: 'rat', label: 'Rat' },
];

export const DICT_TYPE_OPTIONS = [
  { id: 'phenotype', label: 'Phenotype', available: true },
  { id: 'other', label: 'Other', available: false },
];

export const EMPTY_FILTER_STATE = {
  species: 'all',
  dictType: 'phenotype',
  q: '',
  cat: [],
  ds: [],
  type: [],
  rel: '',
  calc: false,
  coded: false,
  ai: false,
  v: '',
};

const VALID_RELEASES = new Set(Object.keys(RELEASE_META));
const VALID_SPECIES = new Set(['human', 'rat']);

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseMultiParam(params, key, validSet, { lowercase = false } = {}) {
  const seen = new Set();
  const result = [];
  params
    .getAll(key)
    .flatMap((raw) => raw.split(','))
    .forEach((raw) => {
      let item = raw.trim();
      if (lowercase) {
        item = item.toLowerCase();
      }
      if (!item || seen.has(item)) {
        return;
      }
      if (validSet && !validSet.has(item)) {
        return;
      }
      seen.add(item);
      result.push(item);
    });
  return result;
}

function isTruthyParam(value) {
  return value === '1' || value === 'true';
}

export function hasActiveFilters(state = EMPTY_FILTER_STATE) {
  if (!state) {
    return false;
  }
  return Boolean(
    (state.species && state.species !== 'all') ||
    String(state.q || '').trim() ||
    state.cat?.length ||
    state.ds?.length ||
    state.type?.length ||
    state.rel ||
    state.calc ||
    state.coded ||
    state.ai,
  );
}

export function parseFilterState(search, dictionary) {
  const params = new URLSearchParams(search || '');
  const validCats = dictionary?.categories
    ? new Set(dictionary.categories.map((c) => c.id))
    : null;
  const validDs = dictionary?.datasets
    ? new Set(dictionary.datasets.map((d) => d.id))
    : null;
  const validVars = dictionary?.variables
    ? new Set(dictionary.variables.map((v) => v.id))
    : null;

  const speciesRaw = String(params.get('species') || '')
    .trim()
    .toLowerCase();
  const species = VALID_SPECIES.has(speciesRaw) ? speciesRaw : 'all';
  const dictType = 'phenotype';

  const q = String(params.get('q') || '').trim();
  const cat = parseMultiParam(params, 'cat', validCats);
  const ds = parseMultiParam(params, 'ds', validDs);
  const type = parseMultiParam(params, 'type', null, { lowercase: true });
  const relRaw = String(params.get('rel') || '')
    .trim()
    .toLowerCase();
  const rel = VALID_RELEASES.has(relRaw) ? relRaw : '';
  const calc = isTruthyParam(params.get('calc'));
  const coded = isTruthyParam(params.get('coded'));
  const ai = isTruthyParam(params.get('ai'));
  const vRaw = String(params.get('v') || '').trim();
  const v = vRaw && (!validVars || validVars.has(vRaw)) ? vRaw : '';

  return { species, dictType, q, cat, ds, type, rel, calc, coded, ai, v };
}

export function serializeFilterState(state = EMPTY_FILTER_STATE) {
  const params = new URLSearchParams();
  if (state?.species && VALID_SPECIES.has(state.species)) {
    params.set('species', state.species);
  }
  const q = String(state?.q || '').trim();
  if (q) {
    params.set('q', q);
  }
  if (state?.cat?.length) {
    params.set('cat', state.cat.join(','));
  }
  if (state?.ds?.length) {
    params.set('ds', state.ds.join(','));
  }
  if (state?.type?.length) {
    params.set('type', state.type.join(','));
  }
  if (state?.rel) {
    params.set('rel', state.rel);
  }
  if (state?.calc) {
    params.set('calc', '1');
  }
  if (state?.coded) {
    params.set('coded', '1');
  }
  if (state?.ai) {
    params.set('ai', '1');
  }
  if (state?.v) {
    params.set('v', state.v);
  }

  const encoded = params.toString().replace(/%2F/gi, '/').replace(/%2C/gi, ',');
  return encoded ? `?${encoded}` : '';
}

export function tokenizeQuery(query) {
  return String(query ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export function highlightSegments(text, tokens) {
  const str = String(text ?? '');
  if (!str) {
    return [];
  }
  const cleanTokens = [
    ...new Set(
      (tokens || []).map((t) => String(t ?? '').trim()).filter(Boolean),
    ),
  ].sort((a, b) => b.length - a.length);

  if (cleanTokens.length === 0) {
    return [{ text: str, match: false }];
  }

  const regex = new RegExp(
    `(${cleanTokens.map(escapeRegExp).join('|')})`,
    'gi',
  );
  const segments = [];
  let lastIndex = 0;
  let match = regex.exec(str);

  while (match !== null) {
    if (match[0].length === 0) {
      break;
    }
    if (match.index > lastIndex) {
      segments.push({ text: str.slice(lastIndex, match.index), match: false });
    }
    segments.push({ text: match[0], match: true });
    lastIndex = regex.lastIndex;
    match = regex.exec(str);
  }

  if (lastIndex < str.length) {
    segments.push({ text: str.slice(lastIndex), match: false });
  }
  return segments;
}

export function filterVariables(
  variables = [],
  state = EMPTY_FILTER_STATE,
  { skipFacet } = {},
) {
  const activeState = state || EMPTY_FILTER_STATE;
  const species =
    skipFacet !== 'species' &&
    activeState.species &&
    activeState.species !== 'all'
      ? activeState.species
      : '';
  const catSet =
    skipFacet !== 'cat' && activeState.cat?.length
      ? new Set(activeState.cat.map((c) => c.toLowerCase()))
      : null;
  const dsSet =
    skipFacet !== 'ds' && activeState.ds?.length
      ? new Set(activeState.ds)
      : null;
  const typeSet =
    skipFacet !== 'type' && activeState.type?.length
      ? new Set(activeState.type.map((t) => t.toLowerCase()))
      : null;
  const rel = skipFacet !== 'rel' ? activeState.rel : '';
  const calc = skipFacet !== 'calc' && Boolean(activeState.calc);
  const coded = skipFacet !== 'coded' && Boolean(activeState.coded);
  const ai = skipFacet !== 'ai' && Boolean(activeState.ai);
  const tokens = skipFacet !== 'q' ? tokenizeQuery(activeState.q) : [];

  return variables.filter((v) => {
    if (species && (v._species || 'human') !== species) {
      return false;
    }
    if (catSet) {
      const cat = String(v._cat ?? v.data_category ?? '').toLowerCase();
      if (!catSet.has(cat)) {
        return false;
      }
    }
    if (dsSet && !dsSet.has(v.dataset)) {
      return false;
    }
    if (typeSet) {
      const dataType = String(v.data_type || '').toLowerCase();
      if (!typeSet.has(dataType)) {
        return false;
      }
    }
    if (rel && v.release !== rel) {
      return false;
    }
    if (calc && !v.calculated) {
      return false;
    }
    if (coded && (!Array.isArray(v.categories) || v.categories.length === 0)) {
      return false;
    }
    if (ai && !v.ai) {
      return false;
    }
    if (tokens.length > 0) {
      const hay = v._hay ?? `${v.name ?? ''} ${v.label ?? ''}`.toLowerCase();
      for (let i = 0; i < tokens.length; i += 1) {
        if (!hay.includes(tokens[i])) {
          return false;
        }
      }
    }
    return true;
  });
}

function scoreVariable(variable, tokenMatchers, phrase) {
  const name = variable._name ?? String(variable.name ?? '').toLowerCase();
  const label = variable._label ?? String(variable.label ?? '').toLowerCase();
  let score = 0;

  for (let i = 0; i < tokenMatchers.length; i += 1) {
    const { token, wordRe } = tokenMatchers[i];
    if (name === token) {
      score += 100;
    } else if (name.startsWith(token)) {
      score += 40;
    } else if (name.includes(token)) {
      score += 20;
    } else if (wordRe.test(label)) {
      score += 12;
    } else if (label.includes(token)) {
      score += 6;
    } else {
      score += 1;
    }
  }

  if (phrase && label.includes(phrase)) {
    score += 30;
  }
  if ((variable.dataset_count ?? 1) > 20) {
    score -= 15;
  }
  return score;
}

export function rankVariables(
  variables = [],
  state = EMPTY_FILTER_STATE,
  datasetOrder = new Map(),
) {
  const filtered = filterVariables(variables, state);
  const tokens = tokenizeQuery(state?.q);

  const compareTieBreak = (a, b) =>
    (datasetOrder?.get(a.dataset) ?? 0) - (datasetOrder?.get(b.dataset) ?? 0) ||
    (a.sequence ?? 0) - (b.sequence ?? 0);

  if (tokens.length === 0) {
    return filtered.sort(compareTieBreak);
  }

  const tokenMatchers = tokens.map((token) => ({
    token,
    wordRe: new RegExp(`\\b${escapeRegExp(token)}`),
  }));
  const phrase = tokens.length > 1 ? tokens.join(' ') : '';

  const scored = filtered.map((variable) => ({
    variable,
    score: scoreVariable(variable, tokenMatchers, phrase),
  }));

  scored.sort(
    (a, b) => b.score - a.score || compareTieBreak(a.variable, b.variable),
  );
  return scored.map((entry) => entry.variable);
}

function countBy(items, getKey) {
  const counts = {};
  for (let i = 0; i < items.length; i += 1) {
    const key = getKey(items[i]);
    if (key) {
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  return counts;
}

export function computeFacetCounts(variables = [], state = EMPTY_FILTER_STATE) {
  const speciesVars = filterVariables(variables, state, {
    skipFacet: 'species',
  });
  const catVars = filterVariables(variables, state, { skipFacet: 'cat' });
  const dsVars = filterVariables(variables, state, { skipFacet: 'ds' });
  const typeVars = filterVariables(variables, state, { skipFacet: 'type' });
  const relVars = filterVariables(variables, state, { skipFacet: 'rel' });
  const calcVars = filterVariables(variables, state, { skipFacet: 'calc' });
  const codedVars = filterVariables(variables, state, { skipFacet: 'coded' });
  const aiVars = filterVariables(variables, state, { skipFacet: 'ai' });

  const species = { all: speciesVars.length, human: 0, rat: 0 };
  for (let i = 0; i < speciesVars.length; i += 1) {
    const sp = speciesVars[i]._species || 'human';
    if (sp === 'rat') {
      species.rat += 1;
    } else {
      species.human += 1;
    }
  }

  const rel = { all: 0, redacted: 0, unknown: 0 };
  for (let i = 0; i < relVars.length; i += 1) {
    const key = VALID_RELEASES.has(relVars[i].release)
      ? relVars[i].release
      : 'unknown';
    rel[key] += 1;
  }

  return {
    species,
    cat: countBy(catVars, (v) =>
      String(v._cat ?? v.data_category ?? '').toLowerCase(),
    ),
    ds: countBy(dsVars, (v) => v.dataset),
    type: countBy(typeVars, (v) => String(v.data_type || '').toLowerCase()),
    rel,
    calc: calcVars.filter((v) => Boolean(v.calculated)).length,
    coded: codedVars.filter(
      (v) => Array.isArray(v.categories) && v.categories.length > 0,
    ).length,
    ai: aiVars.filter((v) => Boolean(v.ai)).length,
  };
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(
  variables = [],
  { datasetsById, categoriesById, hasAiContext = false } = {},
) {
  const headers = [
    'category',
    'dataset',
    'variable',
    'description',
    'data_type',
    'release',
    'calculated',
    'sequence',
    'versions',
    'coded_values',
    'range_min',
    'range_max',
  ];
  if (hasAiContext) {
    headers.push('ai_generated_context', 'ai_confidence', 'ai_sources');
  }

  const rows = [headers.join(',')];

  for (let i = 0; i < variables.length; i += 1) {
    const v = variables[i];
    const dsObj = datasetsById?.get(v.dataset);
    const catId = dsObj?.data_category ?? v._cat ?? '';
    const catObj = catId ? categoriesById?.get(catId) : null;

    const cells = [
      catObj?.label ?? catObj?.name ?? catId,
      dsObj?.name ?? v.dataset ?? '',
      v.name ?? '',
      v.label ?? '',
      v.data_type ?? '',
      RELEASE_META[v.release]?.csv ?? 'unknown',
      Boolean(v.calculated),
      v.sequence ?? '',
      Array.isArray(v.versions) ? v.versions.join(' ') : '',
      Array.isArray(v.categories)
        ? v.categories.map((c) => `${c.code}=${c.label}`).join('; ')
        : '',
      v.range?.min ?? '',
      v.range?.max ?? '',
    ];

    if (hasAiContext) {
      cells.push(
        v.ai?.text ?? '',
        v.ai?.confidence ?? '',
        Array.isArray(v.ai?.sources)
          ? v.ai.sources.join('; ')
          : (v.ai?.sources ?? ''),
      );
    }

    rows.push(cells.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${rows.join('\r\n')}`;
}
