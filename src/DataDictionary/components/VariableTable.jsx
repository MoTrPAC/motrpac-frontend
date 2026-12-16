import React from 'react';
import PropTypes from 'prop-types';
import {
  PAGE_SIZE,
  RELEASE_META,
  highlightSegments,
} from '../dictionaryFilter';

function HighlightedText({ text = '', tokens = [] }) {
  const segments = highlightSegments(text, tokens);
  if (segments.length === 0) {
    return null;
  }

  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark key={idx} className="data-dictionary__mark">
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
}

HighlightedText.propTypes = {
  text: PropTypes.string,
  tokens: PropTypes.arrayOf(PropTypes.string),
};

function VariableTable({
  variables = [],
  visibleLimit = PAGE_SIZE,
  onShowMore,
  selectedId = '',
  onSelect,
  tokens = [],
  datasetsById = new Map(),
  categoriesById = new Map(),
  species = 'all',
  hasFilters = false,
  onClearFilters,
}) {
  if (!variables || variables.length === 0) {
    const emptyMessage =
      species === 'rat'
        ? 'No rat phenotype variables are currently available in this data dictionary.'
        : 'No variables match your current filters.';

    return (
      <div
        role="status"
        className="data-dictionary__empty card card-body text-center py-5"
      >
        <p className="mb-2 text-muted">{emptyMessage}</p>
        {hasFilters && onClearFilters ? (
          <div>
            <button
              type="button"
              className="btn btn-sm btn-outline-primary data-dictionary__empty-clear"
              onClick={onClearFilters}
            >
              Clear filters
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  const visibleVars = variables.slice(0, visibleLimit);
  const remaining = Math.max(0, variables.length - visibleVars.length);

  return (
    <div className="data-dictionary__table-shell card">
      <div className="table-responsive data-dictionary__table-wrap">
        <table className="table table-hover table-sm data-dictionary__table mb-0">
          <thead className="data-dictionary__thead">
            <tr>
              <th scope="col" className="data-dictionary__th">
                Variable
              </th>
              <th scope="col" className="data-dictionary__th">
                Description
              </th>
              <th scope="col" className="data-dictionary__th">
                Category &middot; Dataset
              </th>
              <th scope="col" className="data-dictionary__th">
                Type
              </th>
              <th scope="col" className="data-dictionary__th">
                Release
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleVars.map((v) => {
              const isSelected = v.id === selectedId;
              const ds = datasetsById?.get(v.dataset);
              const catId = ds?.data_category ?? v._cat ?? '';
              const cat = catId ? categoriesById?.get(catId) : null;
              const catLabel = cat?.label || cat?.name || '';
              const dsLabel = ds?.name || v.dataset || '';
              const rel = RELEASE_META[v.release] || RELEASE_META.unknown;
              const codedCount = Array.isArray(v.categories)
                ? v.categories.length
                : 0;

              return (
                <tr
                  key={v.id}
                  data-var-id={v.id}
                  className={`data-dictionary__row${isSelected ? ' is-selected table-active' : ''}`}
                  onClick={() => onSelect?.(v.id)}
                >
                  <td className="data-dictionary__cell data-dictionary__cell--var">
                    <div className="d-flex flex-wrap align-items-center">
                      <button
                        type="button"
                        className="btn btn-link p-0 text-left data-dictionary__var-btn"
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect?.(v.id);
                        }}
                      >
                        <code className="data-dictionary__var-name">
                          <HighlightedText text={v.name} tokens={tokens} />
                        </code>
                      </button>
                      {v.calculated ? (
                        <span className="badge badge-pill data-dictionary__tag data-dictionary__tag--calc ml-1">
                          calc
                        </span>
                      ) : null}
                      {v.ai ? (
                        <span className="badge badge-pill data-dictionary__tag data-dictionary__tag--ai ml-1">
                          AI
                        </span>
                      ) : null}
                    </div>
                  </td>

                  <td className="data-dictionary__cell data-dictionary__cell--desc">
                    <span className="data-dictionary__var-label">
                      <HighlightedText text={v.label || '—'} tokens={tokens} />
                    </span>
                    {codedCount > 0 ? (
                      <span className="badge badge-pill data-dictionary__coded-badge ml-2">
                        {codedCount} {codedCount === 1 ? 'code' : 'codes'}
                      </span>
                    ) : null}
                  </td>

                  <td className="data-dictionary__cell data-dictionary__cell--context">
                    {catLabel ? (
                      <span className="data-dictionary__cell-cat small d-block">
                        {catLabel}
                      </span>
                    ) : null}
                    <span className="data-dictionary__cell-ds">{dsLabel}</span>
                  </td>

                  <td className="data-dictionary__cell data-dictionary__cell--type">
                    {v.data_type ? (
                      <span
                        className={`badge badge-pill text-monospace data-dictionary__type-badge data-dictionary__type-badge--${v.data_type}`}
                      >
                        {v.data_type}
                      </span>
                    ) : (
                      <span className="text-muted small">—</span>
                    )}
                  </td>

                  <td className="data-dictionary__cell data-dictionary__cell--release">
                    <span
                      className={`badge badge-pill data-dictionary__rel-badge ${rel.badgeClass}`}
                      title={rel.tooltip || undefined}
                    >
                      {rel.short}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {remaining > 0 ? (
        <div className="data-dictionary__table-footer card-footer bg-white text-center py-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-primary data-dictionary__show-more"
            onClick={onShowMore}
          >
            Show {Math.min(remaining, PAGE_SIZE).toLocaleString('en-US')} more (
            {remaining.toLocaleString('en-US')} remaining)
          </button>
        </div>
      ) : null}
    </div>
  );
}

VariableTable.propTypes = {
  variables: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string.isRequired,
      dataset: PropTypes.string.isRequired,
      label: PropTypes.string,
      data_type: PropTypes.string,
      release: PropTypes.string,
      calculated: PropTypes.bool,
      categories: PropTypes.arrayOf(
        PropTypes.shape({
          code: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
          label: PropTypes.string,
        }),
      ),
      ai: PropTypes.object,
      _cat: PropTypes.string,
    }),
  ),
  visibleLimit: PropTypes.number,
  onShowMore: PropTypes.func,
  selectedId: PropTypes.string,
  onSelect: PropTypes.func,
  tokens: PropTypes.arrayOf(PropTypes.string),
  datasetsById: PropTypes.instanceOf(Map),
  categoriesById: PropTypes.instanceOf(Map),
  species: PropTypes.string,
  hasFilters: PropTypes.bool,
  onClearFilters: PropTypes.func,
};

export default VariableTable;
