import React from 'react';
import PropTypes from 'prop-types';
import {
  EMPTY_FILTER_STATE,
  RELEASE_META,
  hasActiveFilters,
} from '../dictionaryFilter';

function buildActiveChips(state, datasetsById, categoriesById) {
  const chips = [];
  if (state?.species && state.species !== 'all') {
    chips.push({
      key: 'species',
      val: '',
      label: state.species === 'rat' ? 'Species: Rat' : 'Species: Human',
    });
  }
  const q = String(state?.q || '').trim();
  if (q) {
    chips.push({ key: 'q', val: '', label: `Search: ${q}` });
  }

  (state?.cat || []).forEach((catId) => {
    const cat = categoriesById?.get(catId);
    chips.push({
      key: 'cat',
      val: catId,
      label: cat?.label || cat?.name || catId,
    });
  });

  (state?.ds || []).forEach((dsId) => {
    const ds = datasetsById?.get(dsId);
    chips.push({
      key: 'ds',
      val: dsId,
      label: ds?.name || dsId,
    });
  });

  (state?.type || []).forEach((typeName) => {
    chips.push({
      key: 'type',
      val: typeName,
      label: typeName,
    });
  });

  if (state?.rel) {
    chips.push({
      key: 'rel',
      val: '',
      label: RELEASE_META[state.rel]?.short || state.rel,
    });
  }

  if (state?.coded) {
    chips.push({ key: 'coded', val: '', label: 'Coded values' });
  }

  if (state?.calc) {
    chips.push({ key: 'calc', val: '', label: 'Calculated' });
  }

  if (state?.ai) {
    chips.push({ key: 'ai', val: '', label: 'AI-generated context' });
  }

  return chips;
}

function ActiveFilterChips({
  state = EMPTY_FILTER_STATE,
  totalCount = 0,
  filteredCount = 0,
  datasetsById = new Map(),
  categoriesById = new Map(),
  onRemoveChip,
  onClearAll,
  onExportCsv,
}) {
  const active = hasActiveFilters(state);
  const chips = buildActiveChips(state, datasetsById, categoriesById);

  return (
    <div className="data-dictionary__toolbar mb-3">
      <div className="data-dictionary__toolbar-row d-flex flex-wrap align-items-center justify-content-between">
        <p className="data-dictionary__result-summary mb-0" aria-live="polite">
          Showing{' '}
          <strong>{(filteredCount ?? 0).toLocaleString('en-US')}</strong> of{' '}
          {(totalCount ?? 0).toLocaleString('en-US')} variables
        </p>

        <div className="data-dictionary__toolbar-actions d-flex align-items-center">
          {active ? (
            <button
              type="button"
              className="btn btn-sm btn-link text-secondary data-dictionary__clear-all mr-2"
              onClick={onClearAll}
            >
              Clear filters
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-sm btn-outline-primary data-dictionary__export-csv"
            onClick={onExportCsv}
          >
            <i className="bi bi-download mr-1" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {chips.length > 0 ? (
        <div
          className="data-dictionary__active-chips d-flex flex-wrap mt-2"
          role="group"
          aria-label="Active filters"
        >
          {chips.map((chip) => (
            <button
              key={`${chip.key}:${chip.val || chip.label}`}
              type="button"
              className="btn btn-sm btn-light border data-dictionary__active-chip mr-2 mb-1"
              aria-label={`Remove filter ${chip.label}`}
              onClick={() => onRemoveChip(chip.key, chip.val)}
            >
              <span>{chip.label}</span>
              <span className="ml-1" aria-hidden="true">
                &times;
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

ActiveFilterChips.propTypes = {
  state: PropTypes.shape({
    species: PropTypes.string,
    dictType: PropTypes.string,
    q: PropTypes.string,
    cat: PropTypes.arrayOf(PropTypes.string),
    ds: PropTypes.arrayOf(PropTypes.string),
    type: PropTypes.arrayOf(PropTypes.string),
    rel: PropTypes.string,
    calc: PropTypes.bool,
    coded: PropTypes.bool,
    ai: PropTypes.bool,
    v: PropTypes.string,
  }),
  totalCount: PropTypes.number.isRequired,
  filteredCount: PropTypes.number.isRequired,
  datasetsById: PropTypes.instanceOf(Map),
  categoriesById: PropTypes.instanceOf(Map),
  onRemoveChip: PropTypes.func.isRequired,
  onClearAll: PropTypes.func.isRequired,
  onExportCsv: PropTypes.func.isRequired,
};

export default ActiveFilterChips;
