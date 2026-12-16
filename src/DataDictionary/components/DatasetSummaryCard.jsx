import React from 'react';
import PropTypes from 'prop-types';

function DatasetSummaryCard({ dataset = null, category = null }) {
  if (!dataset) {
    return null;
  }

  const total = dataset.variable_count ?? 0;
  const releasable = dataset.releasable_count ?? 0;
  const redacted = dataset.redacted_count ?? 0;
  const releasablePct = total > 0 ? Math.round((releasable / total) * 100) : 0;
  const categoryLabel = category?.label || category?.name || '';
  const versions =
    Array.isArray(dataset.versions) && dataset.versions.length > 0
      ? dataset.versions.join(', ')
      : '—';

  return (
    <section
      aria-label="Selected dataset summary"
      className="data-dictionary__ds-card card mb-3"
    >
      <div className="card-body py-3 px-3">
        <div className="data-dictionary__ds-eyebrow text-uppercase text-muted small mb-1">
          {dataset.domain || 'Other'}
        </div>

        <div className="d-flex flex-wrap align-items-center justify-content-between mb-2">
          <h2 className="data-dictionary__ds-title h5 mb-1 mr-2">
            {dataset.name}
          </h2>
          {categoryLabel ? (
            <span className="badge badge-pill data-dictionary__ds-cat">
              {categoryLabel}
            </span>
          ) : null}
        </div>

        <dl className="data-dictionary__ds-metrics row no-gutters mb-0">
          <div className="col-6 col-sm-3 data-dictionary__ds-metric">
            <dt className="data-dictionary__ds-metric-label text-muted small">
              Variables
            </dt>
            <dd className="data-dictionary__ds-metric-value font-weight-bold mb-0">
              {total.toLocaleString('en-US')}
            </dd>
          </div>
          <div className="col-6 col-sm-3 data-dictionary__ds-metric">
            <dt className="data-dictionary__ds-metric-label text-muted small">
              Releasable
            </dt>
            <dd className="data-dictionary__ds-metric-value data-dictionary__ds-metric-value--releasable font-weight-bold mb-0">
              {`${releasable.toLocaleString('en-US')} (${releasablePct}%)`}
            </dd>
          </div>
          <div className="col-6 col-sm-3 data-dictionary__ds-metric">
            <dt className="data-dictionary__ds-metric-label text-muted small">
              Redacted
            </dt>
            <dd className="data-dictionary__ds-metric-value data-dictionary__ds-metric-value--redacted font-weight-bold mb-0">
              {redacted.toLocaleString('en-US')}
            </dd>
          </div>
          <div className="col-6 col-sm-3 data-dictionary__ds-metric">
            <dt className="data-dictionary__ds-metric-label text-muted small">
              Form versions
            </dt>
            <dd className="data-dictionary__ds-metric-value font-weight-bold mb-0">
              {versions}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

DatasetSummaryCard.propTypes = {
  dataset: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    domain: PropTypes.string,
    data_category: PropTypes.string,
    versions: PropTypes.arrayOf(PropTypes.string),
    studyLabel: PropTypes.string,
    variable_count: PropTypes.number,
    releasable_count: PropTypes.number,
    redacted_count: PropTypes.number,
  }),
  category: PropTypes.shape({
    id: PropTypes.string,
    label: PropTypes.string,
    name: PropTypes.string,
  }),
};

export default DatasetSummaryCard;
