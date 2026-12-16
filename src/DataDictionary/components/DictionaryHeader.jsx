import React from 'react';
import PropTypes from 'prop-types';
import PageTitle from '../../lib/ui/pageTitle';
import { DICT_TYPE_OPTIONS, SPECIES_OPTIONS } from '../dictionaryFilter';

const STAT_ITEMS = [
  { key: 'total', label: 'Variables' },
  { key: 'datasets', label: 'Datasets (CRFs)' },
  { key: 'releasable', label: 'Releasable' },
  { key: 'redacted', label: 'Redacted' },
  { key: 'coded', label: 'Coded variables' },
];

const SPECIES_ICONS = {
  human: 'person',
  rat: 'pest_control_rodent',
};

function DictionaryHeader({
  meta = { release: null, isPlaceholder: false, hasAiContext: false },
  stats = { total: 0, datasets: 0, releasable: 0, redacted: 0, coded: 0 },
  species = 'all',
  speciesCounts = null,
  onSpeciesChange = null,
  dictType = 'phenotype',
  onDictTypeChange = null,
  searchValue,
  onSearchChange,
  searchInputRef = null,
  filtersOpen = false,
  onToggleFilters,
}) {
  const totalCount = (stats?.total ?? 0).toLocaleString('en-US');

  return (
    <header className="data-dictionary__header card mb-3">
      <div className="data-dictionary__title-row d-flex flex-wrap align-items-center justify-content-between">
        <div className="d-flex flex-wrap align-items-center">
          <PageTitle title="Data Dictionary" />
          {meta?.release ? (
            <span className="badge badge-pill ml-md-3 mb-2 data-dictionary__release-pill">
              {meta.release}
            </span>
          ) : null}
        </div>
      </div>

      <p className="data-dictionary__scope text-muted mb-2">
        Explore MoTrPAC phenotype case report form (CRF) variables across
        studies, including redacted fields.
      </p>

      {meta?.isPlaceholder ? (
        <div
          role="status"
          className="alert alert-info py-2 px-3 mb-2 data-dictionary__placeholder-notice"
        >
          Showing placeholder preview data — live API endpoint is not
          configured.
        </div>
      ) : null}

      <div className="data-dictionary__scope-bar d-flex flex-wrap align-items-center mb-2">
        <div className="data-dictionary__scope-group d-flex align-items-center">
          <span className="data-dictionary__scope-label">Species</span>
          <div
            className="data-dictionary__segmented"
            role="group"
            aria-label="Species"
          >
            {SPECIES_OPTIONS.map((opt) => {
              const isActive = species === opt.id;
              const icon = SPECIES_ICONS[opt.id];
              const count = speciesCounts?.[opt.id];
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`btn btn-sm data-dictionary__scope-btn data-dictionary__scope-btn--${opt.id}${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => onSpeciesChange?.(opt.id)}
                >
                  {icon ? (
                    <span
                      className="material-icons data-dictionary__scope-icon"
                      aria-hidden="true"
                    >
                      {icon}
                    </span>
                  ) : null}
                  <span>{opt.label}</span>
                  {typeof count === 'number' ? (
                    <span className="data-dictionary__scope-count">
                      {count.toLocaleString('en-US')}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="data-dictionary__scope-group d-flex align-items-center">
          <span className="data-dictionary__scope-label">Dictionary</span>
          <div
            className="data-dictionary__segmented"
            role="group"
            aria-label="Dictionary type"
          >
            {DICT_TYPE_OPTIONS.map((opt) => {
              const isActive = dictType === opt.id;
              const isDisabled = !opt.available;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isDisabled}
                  title={
                    isDisabled
                      ? 'Only Phenotype data dictionary is available at this time'
                      : undefined
                  }
                  className={`btn btn-sm data-dictionary__scope-btn data-dictionary__scope-btn--dict-${opt.id}${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => {
                    if (!isDisabled) {
                      onDictTypeChange?.(opt.id);
                    }
                  }}
                >
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="data-dictionary__search-row d-flex flex-wrap align-items-center mb-2">
        <div className="input-group data-dictionary__search-group flex-grow-1">
          <div className="input-group-prepend">
            <span
              className="input-group-text data-dictionary__search-icon"
              aria-hidden="true"
            >
              <i className="bi bi-search" />
            </span>
          </div>
          <input
            ref={searchInputRef}
            type="search"
            className="form-control data-dictionary__search-input"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={`Search ${totalCount} variables by name, description, or coded value…`}
            aria-label="Search data dictionary variables"
          />
          {searchValue ? (
            <div className="input-group-append">
              <button
                type="button"
                className="btn btn-outline-secondary data-dictionary__clear-search"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
              >
                <span aria-hidden="true">&times;</span>
              </button>
            </div>
          ) : (
            <div className="input-group-append d-none d-sm-flex">
              <span className="input-group-text bg-white text-muted">
                <kbd className="data-dictionary__kbd" aria-hidden="true">
                  /
                </kbd>
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-outline-primary d-lg-none ml-2 data-dictionary__filters-toggle"
          aria-expanded={Boolean(filtersOpen)}
          onClick={onToggleFilters}
        >
          <i className="bi bi-funnel mr-1" aria-hidden="true" />
          Filters
        </button>
      </div>

      <dl className="data-dictionary__stats row no-gutters mb-0">
        {STAT_ITEMS.map(({ key, label }) => (
          <div
            key={key}
            className={`col-6 col-sm-4 col-md data-dictionary__stat-item data-dictionary__stat-item--${key}`}
          >
            <dt className="data-dictionary__stat-label">{label}</dt>
            <dd className="data-dictionary__stat-value mb-0">
              {(stats?.[key] ?? 0).toLocaleString('en-US')}
            </dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

DictionaryHeader.propTypes = {
  meta: PropTypes.shape({
    release: PropTypes.string,
    isPlaceholder: PropTypes.bool,
    hasAiContext: PropTypes.bool,
  }),
  stats: PropTypes.shape({
    total: PropTypes.number,
    datasets: PropTypes.number,
    releasable: PropTypes.number,
    redacted: PropTypes.number,
    coded: PropTypes.number,
  }),
  species: PropTypes.oneOf(['all', 'human', 'rat']),
  speciesCounts: PropTypes.shape({
    all: PropTypes.number,
    human: PropTypes.number,
    rat: PropTypes.number,
  }),
  onSpeciesChange: PropTypes.func,
  dictType: PropTypes.string,
  onDictTypeChange: PropTypes.func,
  searchValue: PropTypes.string.isRequired,
  onSearchChange: PropTypes.func.isRequired,
  searchInputRef: PropTypes.oneOfType([
    PropTypes.func,
    PropTypes.shape({ current: PropTypes.any }),
  ]),
  filtersOpen: PropTypes.bool,
  onToggleFilters: PropTypes.func.isRequired,
};

export default DictionaryHeader;
