import React from 'react';
import PropTypes from 'prop-types';
import PageTitle from '../../lib/ui/pageTitle';

const STAT_ITEMS = [
  { key: 'total', label: 'Variables' },
  { key: 'datasets', label: 'Datasets (CRFs)' },
  { key: 'releasable', label: 'Releasable' },
  { key: 'redacted', label: 'Redacted' },
  { key: 'coded', label: 'Coded variables' },
];

function DictionaryHeader({
  meta = { release: null, isPlaceholder: false, hasAiContext: false },
  stats = { total: 0, datasets: 0, releasable: 0, redacted: 0, coded: 0 },
  searchValue,
  onSearchChange,
  searchInputRef = null,
  filtersOpen = false,
  onToggleFilters,
}) {
  const totalCount = (stats?.total ?? 0).toLocaleString('en-US');

  return (
    <header className="data-dictionary__header mb-3">
      <div className="data-dictionary__title-row d-flex flex-wrap align-items-baseline justify-content-between">
        <div className="d-flex flex-wrap align-items-center">
          <PageTitle title="Human Phenotype Data Dictionary" />
          {meta?.release ? (
            <span className="badge badge-light border ml-md-3 mb-3 data-dictionary__release-pill">
              {meta.release}
            </span>
          ) : null}
        </div>
      </div>

      <p className="data-dictionary__scope text-muted mb-3">
        Browse human phenotype case report form (CRF) variables across MoTrPAC
        human cohorts, including fields whose values are redacted in released
        datasets.
      </p>

      {meta?.isPlaceholder ? (
        <div
          role="status"
          className="alert alert-info py-2 px-3 mb-3 data-dictionary__placeholder-notice"
        >
          Showing placeholder preview data — live API endpoint is not
          configured.
        </div>
      ) : null}

      <div className="data-dictionary__search-row d-flex flex-wrap align-items-center mb-3">
        <div className="input-group data-dictionary__search-group flex-grow-1">
          <div className="input-group-prepend">
            <span className="input-group-text bg-white" aria-hidden="true">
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
            aria-label="Search phenotype variables"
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
            className="col-6 col-sm-4 col-md data-dictionary__stat-item"
          >
            <dt className="data-dictionary__stat-label text-muted">{label}</dt>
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
