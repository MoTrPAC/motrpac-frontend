import React from 'react';
import PropTypes from 'prop-types';

function CategoryChipBar({
  categories = [],
  selected = [],
  counts = {},
  onToggle,
}) {
  if (!categories || categories.length === 0) {
    return null;
  }

  const selectedSet = new Set(selected);

  return (
    <nav
      aria-label="Browse by data category"
      className="data-dictionary__cat-bar mb-3"
    >
      <div className="data-dictionary__cat-list d-flex flex-wrap">
        {categories.map((cat) => {
          const isSelected = selectedSet.has(cat.id);
          const count = counts?.[cat.id.toLowerCase()] ?? counts?.[cat.id] ?? 0;
          const isZero = !isSelected && count === 0;
          const className = [
            'btn btn-sm data-dictionary__cat-chip',
            isSelected ? 'btn-primary is-on' : 'btn-outline-secondary',
            isZero ? 'is-zero' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={cat.id}
              type="button"
              className={className}
              aria-pressed={isSelected}
              title={cat.name || cat.label}
              onClick={() => onToggle(cat.id)}
            >
              <span className="data-dictionary__cat-label">{cat.label}</span>
              <span className="data-dictionary__cat-count ml-1">
                {count.toLocaleString('en-US')}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

CategoryChipBar.propTypes = {
  categories: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      name: PropTypes.string,
    }),
  ),
  selected: PropTypes.arrayOf(PropTypes.string),
  counts: PropTypes.objectOf(PropTypes.number),
  onToggle: PropTypes.func.isRequired,
};

export default CategoryChipBar;
