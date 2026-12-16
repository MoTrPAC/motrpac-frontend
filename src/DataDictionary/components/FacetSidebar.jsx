import React from 'react';
import PropTypes from 'prop-types';
import { EMPTY_FILTER_STATE, TYPE_ORDER } from '../dictionaryFilter';

function getOrderedDataTypes(countsType = {}, selectedTypes = []) {
  const seen = new Set();
  const ordered = [];
  const selectedSet = new Set(selectedTypes);

  const candidates = [
    ...TYPE_ORDER,
    ...Object.keys(countsType || {}).sort((a, b) => a.localeCompare(b)),
    ...selectedTypes,
  ];

  candidates.forEach((rawType) => {
    const typeName = String(rawType || '').toLowerCase();
    if (!typeName || seen.has(typeName)) {
      return;
    }
    seen.add(typeName);
    const count = countsType?.[typeName] ?? 0;
    if (count > 0 || selectedSet.has(typeName)) {
      ordered.push({ typeName, count });
    }
  });

  return ordered;
}

function groupDatasetsByDomain(datasets = []) {
  const map = new Map();
  datasets.forEach((ds) => {
    const dom = ds.domain || 'Other';
    if (!map.has(dom)) {
      map.set(dom, []);
    }
    map.get(dom).push(ds);
  });
  return map;
}

function FacetSidebar({
  dictionary,
  state = EMPTY_FILTER_STATE,
  counts = {},
  openDomains = [],
  onToggleDomain,
  onToggleDomainAll,
  onChangeFilter,
  isOpen = false,
}) {
  const activeState = state || EMPTY_FILTER_STATE;
  const selectedTypes = new Set(activeState.type || []);
  const selectedDs = new Set(activeState.ds || []);
  const speciesFilter =
    activeState.species && activeState.species !== 'all'
      ? activeState.species
      : null;

  const unknownCount = counts?.rel?.unknown || 0;
  const releaseOptions = [
    { value: '', label: 'Any', count: null, dotClass: '' },
    {
      value: 'all',
      label: 'Releasable',
      count: counts?.rel?.all ?? 0,
      dotClass: 'is-releasable',
    },
    {
      value: 'redacted',
      label: 'Redacted',
      count: counts?.rel?.redacted ?? 0,
      dotClass: 'is-redacted',
    },
  ];
  if (unknownCount > 0 || activeState.rel === 'unknown') {
    releaseOptions.push({
      value: 'unknown',
      label: 'Unknown',
      count: unknownCount,
      dotClass: 'is-unknown',
    });
  }

  const kindOptions = [
    {
      facet: 'coded',
      label: 'Has coded values',
      checked: Boolean(activeState.coded),
      count: counts?.coded ?? 0,
      badge: null,
      title: undefined,
    },
    {
      facet: 'calc',
      label: 'Calculated / derived',
      checked: Boolean(activeState.calc),
      count: counts?.calc ?? 0,
      badge: null,
      title: undefined,
    },
    {
      facet: 'ai',
      label: 'Has AI-generated context',
      checked: Boolean(activeState.ai),
      count: counts?.ai ?? 0,
      badge: 'Experimental',
      title:
        'Filter to variables with experimental AI-generated context metadata',
    },
  ];

  const dataTypes = getOrderedDataTypes(counts?.type, activeState.type);
  const visibleDatasets = (dictionary?.datasets || []).filter(
    (ds) =>
      !speciesFilter ||
      (ds.species || 'human') === speciesFilter ||
      selectedDs.has(ds.id),
  );
  const datasetsByDomain = groupDatasetsByDomain(visibleDatasets);
  const domains = dictionary?.domains || [];

  return (
    <aside
      aria-label="Filters"
      className={`data-dictionary__facets${isOpen ? ' is-open' : ''}`}
    >
      <fieldset className="data-dictionary__facet-group mb-3">
        <legend className="data-dictionary__facet-legend">Data release</legend>
        {releaseOptions.map((opt) => (
          <label
            key={opt.value || 'any'}
            className="data-dictionary__facet-option d-flex align-items-center justify-content-between"
          >
            <span className="d-flex align-items-center">
              <input
                type="radio"
                name="dd-release"
                className="mr-2"
                value={opt.value}
                checked={(activeState.rel || '') === opt.value}
                onChange={() => onChangeFilter('rel', opt.value, true)}
              />
              {opt.dotClass ? (
                <span
                  className={`data-dictionary__facet-dot ${opt.dotClass} mr-1`}
                  aria-hidden="true"
                />
              ) : null}
              <span>{opt.label}</span>
            </span>
            {opt.count !== null ? (
              <span className="data-dictionary__facet-count">
                {opt.count.toLocaleString('en-US')}
              </span>
            ) : null}
          </label>
        ))}
      </fieldset>

      <fieldset className="data-dictionary__facet-group mb-3">
        <legend className="data-dictionary__facet-legend">Variable kind</legend>
        {kindOptions.map((opt) => (
          <label
            key={opt.facet}
            title={opt.title}
            className="data-dictionary__facet-option d-flex align-items-center justify-content-between"
          >
            <span className="d-flex align-items-center flex-wrap">
              <input
                type="checkbox"
                className="mr-2"
                checked={opt.checked}
                onChange={(e) =>
                  onChangeFilter(opt.facet, '1', e.target.checked)
                }
              />
              <span>{opt.label}</span>
              {opt.badge ? (
                <span className="badge badge-pill ml-1 data-dictionary__exp-badge">
                  {opt.badge}
                </span>
              ) : null}
            </span>
            <span className="data-dictionary__facet-count">
              {opt.count.toLocaleString('en-US')}
            </span>
          </label>
        ))}
      </fieldset>

      {dataTypes.length > 0 ? (
        <fieldset className="data-dictionary__facet-group mb-3">
          <legend className="data-dictionary__facet-legend">Data type</legend>
          {dataTypes.map(({ typeName, count }) => (
            <label
              key={typeName}
              className="data-dictionary__facet-option d-flex align-items-center justify-content-between"
            >
              <span className="d-flex align-items-center">
                <input
                  type="checkbox"
                  className="mr-2"
                  checked={selectedTypes.has(typeName)}
                  onChange={(e) =>
                    onChangeFilter('type', typeName, e.target.checked)
                  }
                />
                <span
                  className={`data-dictionary__facet-dot data-dictionary__facet-dot--${typeName} mr-1`}
                  aria-hidden="true"
                />
                <span>{typeName}</span>
              </span>
              <span className="data-dictionary__facet-count">
                {count.toLocaleString('en-US')}
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}

      <fieldset className="data-dictionary__facet-group mb-0">
        <legend className="data-dictionary__facet-legend">Dataset (CRF)</legend>
        {visibleDatasets.length === 0 ? (
          <p className="small text-muted mb-0">
            No datasets available for this species.
          </p>
        ) : null}
        {domains.map((dom) => {
          const domainDatasets = datasetsByDomain.get(dom) || [];
          if (domainDatasets.length === 0) {
            return null;
          }
          const domainTotal = domainDatasets.reduce(
            (sum, ds) => sum + (counts?.ds?.[ds.id] ?? 0),
            0,
          );
          const selectedCount = domainDatasets.filter((ds) =>
            selectedDs.has(ds.id),
          ).length;
          const isDomainOpen = openDomains.includes(dom) || selectedCount > 0;
          const allSelected = selectedCount === domainDatasets.length;

          return (
            <div key={dom} className="data-dictionary__domain mb-2">
              <button
                type="button"
                className="btn btn-sm btn-link text-left w-100 d-flex align-items-center justify-content-between p-0 data-dictionary__domain-toggle"
                aria-expanded={isDomainOpen}
                onClick={() => onToggleDomain(dom)}
              >
                <span className="d-flex align-items-center">
                  <i
                    className={`bi bi-chevron-${isDomainOpen ? 'down' : 'right'} mr-1`}
                    aria-hidden="true"
                  />
                  <span>{dom}</span>
                  {selectedCount > 0 ? (
                    <span className="badge badge-pill badge-primary ml-2">
                      {selectedCount}
                    </span>
                  ) : null}
                </span>
                <span className="data-dictionary__facet-count">
                  {domainTotal.toLocaleString('en-US')}
                </span>
              </button>

              {isDomainOpen ? (
                <div className="data-dictionary__domain-body pl-3 mt-1">
                  <button
                    type="button"
                    className="btn btn-sm btn-link p-0 mb-1 data-dictionary__domain-bulk"
                    onClick={() => onToggleDomainAll(dom, allSelected)}
                  >
                    {allSelected
                      ? `Clear all (${domainDatasets.length})`
                      : `Select all (${domainDatasets.length})`}
                  </button>
                  {domainDatasets.map((ds) => {
                    const dsCount = counts?.ds?.[ds.id] ?? 0;
                    return (
                      <label
                        key={ds.id}
                        className="data-dictionary__facet-option d-flex align-items-center justify-content-between"
                      >
                        <span className="d-flex align-items-center">
                          <input
                            type="checkbox"
                            className="mr-2"
                            checked={selectedDs.has(ds.id)}
                            onChange={(e) =>
                              onChangeFilter('ds', ds.id, e.target.checked)
                            }
                          />
                          <span>{ds.name}</span>
                        </span>
                        <span className="data-dictionary__facet-count">
                          {dsCount.toLocaleString('en-US')}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </fieldset>
    </aside>
  );
}

FacetSidebar.propTypes = {
  dictionary: PropTypes.shape({
    meta: PropTypes.shape({
      hasAiContext: PropTypes.bool,
    }),
    domains: PropTypes.arrayOf(PropTypes.string),
    datasets: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.string.isRequired,
        name: PropTypes.string.isRequired,
        domain: PropTypes.string,
      }),
    ),
  }).isRequired,
  state: PropTypes.shape({
    species: PropTypes.string,
    dictType: PropTypes.string,
    ds: PropTypes.arrayOf(PropTypes.string),
    type: PropTypes.arrayOf(PropTypes.string),
    rel: PropTypes.string,
    calc: PropTypes.bool,
    coded: PropTypes.bool,
    ai: PropTypes.bool,
  }),
  counts: PropTypes.shape({
    ds: PropTypes.objectOf(PropTypes.number),
    type: PropTypes.objectOf(PropTypes.number),
    rel: PropTypes.objectOf(PropTypes.number),
    calc: PropTypes.number,
    coded: PropTypes.number,
    ai: PropTypes.number,
  }),
  openDomains: PropTypes.arrayOf(PropTypes.string),
  onToggleDomain: PropTypes.func.isRequired,
  onToggleDomainAll: PropTypes.func.isRequired,
  onChangeFilter: PropTypes.func.isRequired,
  isOpen: PropTypes.bool,
};

export default FacetSidebar;
