import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { RELEASE_META } from '../dictionaryFilter';

const MAX_SHARED_FORM_LINKS = 20;

function useCopyFeedback(resetKey) {
  const [copiedKey, setCopiedKey] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    setCopiedKey(null);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [resetKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copy = async (key, text) => {
    if (
      !text ||
      typeof navigator === 'undefined' ||
      typeof navigator?.clipboard?.writeText !== 'function'
    ) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        setCopiedKey(null);
        timerRef.current = null;
      }, 2000);
    } catch {
      // Clipboard write failed or was denied; keep idle button text.
    }
  };

  return { copiedKey, copy };
}

function buildAiDisclaimer(ai) {
  const status = ai.status || 'Experimental draft.';
  const authorPart = ai.generated_by ? `Written by ${ai.generated_by}` : '';
  const datePart = ai.generated_at ? `on ${ai.generated_at}` : '';
  const attribution = [authorPart, datePart].filter(Boolean).join(' ');
  return `${status}${attribution ? ` ${attribution}.` : ''} The official definition is the label above.`;
}

function VariableDetailPanel({
  variable = null,
  dictionary = null,
  datasetsById = new Map(),
  categoriesById = new Map(),
  variablesById = new Map(),
  variablesByName = new Map(),
  onClose,
  onSelectVariable,
  onSelectCategory,
  onSelectDataset,
  shareUrl = '',
}) {
  const { copiedKey, copy } = useCopyFeedback(variable?.id);

  if (!variable) {
    return (
      <aside
        aria-label="Variable details"
        className="data-dictionary__detail data-dictionary__detail--empty card card-body text-muted"
      >
        <p className="mb-3">
          Select a variable from the table to inspect its definition, coded
          values, and form context.
        </p>
        <ul className="list-unstyled small mb-0 data-dictionary__shortcuts">
          <li className="mb-1">
            <kbd className="data-dictionary__kbd">/</kbd> Focus search
          </li>
          <li className="mb-1">
            <kbd className="data-dictionary__kbd">&uarr;</kbd>{' '}
            <kbd className="data-dictionary__kbd">&darr;</kbd> Move between
            variables
          </li>
          <li>
            <kbd className="data-dictionary__kbd">Esc</kbd> Close details
          </li>
        </ul>
      </aside>
    );
  }

  const dataset = datasetsById?.get(variable.dataset) || null;
  const catId = dataset?.data_category ?? variable._cat ?? null;
  const category = catId ? categoriesById?.get(catId) : null;
  const rel = RELEASE_META[variable.release] || RELEASE_META.unknown;

  const siblings = (dictionary?.variables || [])
    .filter((item) => item.dataset === variable.dataset)
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
  const currentIdx = siblings.findIndex((item) => item.id === variable.id);
  const prevVar = currentIdx > 0 ? siblings[currentIdx - 1] : null;
  const nextVar =
    currentIdx >= 0 && currentIdx < siblings.length - 1
      ? siblings[currentIdx + 1]
      : null;

  const sameNameVars = variablesByName?.get(variable.name) || [];
  const otherForms = sameNameVars.filter((item) => item.id !== variable.id);
  const visibleOtherForms = otherForms.slice(0, MAX_SHARED_FORM_LINKS);
  const extraOtherFormsCount = Math.max(
    0,
    otherForms.length - visibleOtherForms.length,
  );

  const ai = variable.ai || null;
  const sharedIds = ai
    ? Array.isArray(ai.shared_with)
      ? ai.shared_with
      : ai.shared_with
        ? [ai.shared_with]
        : []
    : [];
  const otherSharedIds = sharedIds.filter(
    (id) =>
      id &&
      id !== variable.id &&
      (!variablesById || variablesById.size === 0 || variablesById.has(id)),
  );

  const varVersions = Array.isArray(variable.versions) ? variable.versions : [];
  const dsVersions = Array.isArray(dataset?.versions) ? dataset.versions : [];
  const showAddedVersion =
    dsVersions.length > 1 &&
    Boolean(varVersions[0]) &&
    varVersions[0] !== dsVersions[0];

  const codedValues = Array.isArray(variable.categories)
    ? variable.categories
    : [];

  return (
    <aside
      aria-label="Variable details"
      className="data-dictionary__detail card"
    >
      <div className="card-body">
        <div className="data-dictionary__detail-header mb-3">
          <div className="d-flex align-items-start justify-content-between mb-2">
            <div className="d-flex flex-wrap align-items-center">
              {catId ? (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary data-dictionary__detail-cat mr-2 mb-1"
                  onClick={() => onSelectCategory?.(catId)}
                >
                  {category?.label || category?.name || catId}
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-sm btn-link p-0 data-dictionary__detail-ds mb-1"
                onClick={() =>
                  onSelectDataset?.(dataset?.id || variable.dataset)
                }
              >
                {dataset?.name || variable.dataset}
              </button>
            </div>

            <button
              type="button"
              className="close data-dictionary__detail-close ml-2"
              aria-label="Close details"
              onClick={onClose}
            >
              <span aria-hidden="true">&times;</span>
            </button>
          </div>

          <div className="d-flex flex-wrap align-items-center mb-2">
            <h2 className="data-dictionary__detail-name text-monospace h5 mb-0 mr-2">
              {variable.name}
            </h2>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary data-dictionary__copy-name"
              aria-label="Copy variable name"
              onClick={() => copy('name', variable.name)}
            >
              {copiedKey === 'name' ? 'Copied' : 'Copy name'}
            </button>
          </div>

          <p className="data-dictionary__detail-label mb-2">
            {variable.label || '—'}
          </p>

          <div className="d-flex flex-wrap align-items-center">
            {variable.data_type ? (
              <span
                className={`badge badge-pill text-monospace mr-1 mb-1 data-dictionary__type-badge data-dictionary__type-badge--${variable.data_type}`}
              >
                {variable.data_type}
              </span>
            ) : null}
            <span
              className={`badge badge-pill mr-1 mb-1 data-dictionary__rel-badge ${rel.badgeClass}`}
              title={rel.tooltip || undefined}
            >
              {rel.short}
            </span>
            {variable.calculated ? (
              <span className="badge badge-pill mr-1 mb-1 data-dictionary__tag data-dictionary__tag--calc">
                Calculated / derived
              </span>
            ) : null}
          </div>
        </div>

        {ai ? (
          <section
            aria-label="Experimental AI-generated context"
            className="data-dictionary__ai-box alert alert-light border mb-3"
          >
            <div className="d-flex flex-wrap align-items-center justify-content-between mb-2">
              <span className="badge badge-pill data-dictionary__ai-badge">
                Experimental &middot; AI-generated context
              </span>
              {ai.confidence ? (
                <span
                  className="badge badge-pill data-dictionary__ai-confidence"
                  title={`Model confidence: ${ai.confidence}`}
                >
                  Confidence: {ai.confidence}
                </span>
              ) : null}
            </div>

            <p className="data-dictionary__ai-text mb-2">{ai.text}</p>

            {otherSharedIds.length > 0 ? (
              <div className="data-dictionary__ai-shared small mb-2">
                <span className="text-muted mr-1">
                  Shared across {sharedIds.length} variables in series:
                </span>
                {otherSharedIds.map((sharedId) => {
                  const target = variablesById?.get(sharedId);
                  return (
                    <button
                      key={sharedId}
                      type="button"
                      className="btn btn-link btn-sm p-0 mr-2 data-dictionary__ai-shared-link"
                      onClick={() => onSelectVariable?.(sharedId)}
                    >
                      {target?.name || sharedId}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {Array.isArray(ai.sources) && ai.sources.length > 0 ? (
              <p className="data-dictionary__ai-sources small text-muted mb-2">
                Sources: {ai.sources.join(', ')}
              </p>
            ) : null}

            <p className="data-dictionary__ai-disclaimer small text-muted mb-0">
              {buildAiDisclaimer(ai)}
            </p>
          </section>
        ) : null}

        {codedValues.length > 0 ? (
          <section className="data-dictionary__section mb-3">
            <h3 className="data-dictionary__section-title h6">Coded values</h3>
            <table className="table table-sm table-bordered data-dictionary__codes-table mb-0">
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Meaning</th>
                </tr>
              </thead>
              <tbody>
                {codedValues.map((item, idx) => (
                  <tr key={`${item.code}-${idx}`}>
                    <td>
                      <span className="badge badge-pill text-monospace data-dictionary__code-pill">
                        {item.code}
                      </span>
                    </td>
                    <td>{item.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {variable.range ? (
          <section className="data-dictionary__section mb-3">
            <h3 className="data-dictionary__section-title h6">Allowed range</h3>
            <div className="data-dictionary__range-bar d-flex align-items-center">
              <span className="data-dictionary__range-min text-monospace small">
                {variable.range.min ?? '—'}
              </span>
              <span
                className="data-dictionary__range-track flex-grow-1 mx-2"
                aria-hidden="true"
              />
              <span className="data-dictionary__range-max text-monospace small">
                {variable.range.max ?? '—'}
              </span>
            </div>
          </section>
        ) : null}

        <section className="data-dictionary__section mb-3">
          <h3 className="data-dictionary__section-title h6">Details</h3>
          <dl className="data-dictionary__details-dl row mb-0 small">
            <dt className="col-5 text-muted">Category</dt>
            <dd className="col-7 mb-1">
              {category?.label || category?.name || catId || '—'}
            </dd>

            <dt className="col-5 text-muted">Dataset</dt>
            <dd className="col-7 mb-1">
              {dataset?.name || variable.dataset || '—'}
            </dd>

            <dt className="col-5 text-muted">Position in form</dt>
            <dd className="col-7 mb-1">
              Field {variable.sequence ?? '?'} of {siblings.length || 1}
            </dd>

            <dt className="col-5 text-muted">Form versions</dt>
            <dd className="col-7 mb-1">
              {varVersions.length > 0 ? varVersions.join(', ') : '—'}
              {showAddedVersion ? (
                <span className="badge badge-pill data-dictionary__version-badge ml-2">
                  added in {varVersions[0]}
                </span>
              ) : null}
            </dd>

            {dataset?.studyLabel ? (
              <>
                <dt className="col-5 text-muted">Study</dt>
                <dd className="col-7 mb-1">{dataset.studyLabel}</dd>
              </>
            ) : null}
          </dl>
        </section>

        {otherForms.length > 0 ? (
          <section className="data-dictionary__section mb-3">
            <h3 className="data-dictionary__section-title h6">
              Also appears in
            </h3>
            {otherForms.length > MAX_SHARED_FORM_LINKS ? (
              <p className="small text-muted mb-2">
                Standard field shared across most forms.
              </p>
            ) : null}
            <div className="data-dictionary__cross-crf d-flex flex-column align-items-start">
              {visibleOtherForms.map((item) => {
                const otherDs = datasetsById?.get(item.dataset);
                const dsName = otherDs?.name || item.dataset;
                const differs = Boolean(
                  item.label && item.label !== variable.label,
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="btn btn-link btn-sm p-0 text-left data-dictionary__cross-crf-btn mb-1"
                    onClick={() => onSelectVariable?.(item.id)}
                  >
                    <span>{dsName}</span>
                    {differs ? (
                      <span className="text-muted ml-1">({item.label})</span>
                    ) : null}
                  </button>
                );
              })}
              {extraOtherFormsCount > 0 ? (
                <span className="small text-muted">
                  &hellip;and {extraOtherFormsCount} more
                </span>
              ) : null}
            </div>
          </section>
        ) : null}

        <div className="data-dictionary__detail-footer pt-2 border-top">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary data-dictionary__pager-btn"
              disabled={!prevVar}
              onClick={() => prevVar && onSelectVariable?.(prevVar.id)}
            >
              {prevVar ? `Previous: ${prevVar.name}` : 'Previous'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary data-dictionary__pager-btn"
              disabled={!nextVar}
              onClick={() => nextVar && onSelectVariable?.(nextVar.id)}
            >
              {nextVar ? `Next: ${nextVar.name}` : 'Next'}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-outline-primary btn-block data-dictionary__copy-link"
            onClick={() => copy('link', shareUrl)}
          >
            {copiedKey === 'link' ? 'Copied' : 'Copy link to this variable'}
          </button>
        </div>
      </div>
    </aside>
  );
}

VariableDetailPanel.propTypes = {
  variable: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    dataset: PropTypes.string.isRequired,
    label: PropTypes.string,
    data_type: PropTypes.string,
    release: PropTypes.string,
    calculated: PropTypes.bool,
    sequence: PropTypes.number,
    versions: PropTypes.arrayOf(PropTypes.string),
    categories: PropTypes.arrayOf(
      PropTypes.shape({
        code: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        label: PropTypes.string,
      }),
    ),
    range: PropTypes.shape({
      min: PropTypes.number,
      max: PropTypes.number,
    }),
    dataset_count: PropTypes.number,
    ai: PropTypes.shape({
      text: PropTypes.string,
      confidence: PropTypes.string,
      sources: PropTypes.arrayOf(PropTypes.string),
      status: PropTypes.string,
      generated_by: PropTypes.string,
      generated_at: PropTypes.string,
      shared_with: PropTypes.oneOfType([
        PropTypes.string,
        PropTypes.arrayOf(PropTypes.string),
      ]),
    }),
    _cat: PropTypes.string,
  }),
  dictionary: PropTypes.shape({
    datasets: PropTypes.arrayOf(PropTypes.object),
    variables: PropTypes.arrayOf(PropTypes.object),
  }),
  datasetsById: PropTypes.instanceOf(Map),
  categoriesById: PropTypes.instanceOf(Map),
  variablesById: PropTypes.instanceOf(Map),
  variablesByName: PropTypes.instanceOf(Map),
  onClose: PropTypes.func,
  onSelectVariable: PropTypes.func,
  onSelectCategory: PropTypes.func,
  onSelectDataset: PropTypes.func,
  shareUrl: PropTypes.string,
};

export default VariableDetailPanel;
