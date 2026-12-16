import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { fetchHumanPhenotypeDictionary } from '../lib/api/dataDictionaryService';
import {
  PAGE_SIZE,
  EMPTY_FILTER_STATE,
  parseFilterState,
  serializeFilterState,
  tokenizeQuery,
  rankVariables,
  computeFacetCounts,
  buildCsvContent,
  hasActiveFilters,
} from './dictionaryFilter';
import DictionaryHeader from './components/DictionaryHeader';
import CategoryChipBar from './components/CategoryChipBar';
import ActiveFilterChips from './components/ActiveFilterChips';
import FacetSidebar from './components/FacetSidebar';
import DatasetSummaryCard from './components/DatasetSummaryCard';
import VariableTable from './components/VariableTable';
import VariableDetailPanel from './components/VariableDetailPanel';

import '@styles/dataDictionary.scss';

function toggleListValue(list, value, forceInclude) {
  const exists = list.includes(value);
  if (forceInclude === undefined) {
    return exists ? list.filter((item) => item !== value) : [...list, value];
  }
  if (forceInclude) {
    return exists ? list : [...list, value];
  }
  return exists ? list.filter((item) => item !== value) : list;
}

function buildLookups(dictionary) {
  const datasets = dictionary?.datasets || [];
  const categories = dictionary?.categories || [];
  const variables = dictionary?.variables || [];

  const datasetOrder = new Map();
  const datasetsById = new Map();
  datasets.forEach((ds, idx) => {
    datasetOrder.set(ds.id, idx);
    datasetsById.set(ds.id, ds);
  });

  const categoriesById = new Map();
  categories.forEach((cat) => {
    categoriesById.set(cat.id, cat);
  });

  const variablesById = new Map();
  const variablesByName = new Map();

  variables.forEach((v) => {
    variablesById.set(v.id, v);
    if (!variablesByName.has(v.name)) {
      variablesByName.set(v.name, []);
    }
    variablesByName.get(v.name).push(v);
  });

  return {
    datasetOrder,
    datasetsById,
    categoriesById,
    variablesById,
    variablesByName,
  };
}

function DataDictionaryPage() {
  const location = useLocation();
  const locationSearchRef = useRef(location.search);
  locationSearchRef.current = location.search;

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const hydratedStateRef = useRef(null);
  const searchInputRef = useRef(null);

  const [dictionary, setDictionary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterState, setFilterState] = useState(EMPTY_FILTER_STATE);
  const [searchInput, setSearchInput] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [openDomains, setOpenDomains] = useState([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const loadDictionary = useCallback(async (forceRefresh = false) => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError(null);

    try {
      const dict = await fetchHumanPhenotypeDictionary({ forceRefresh });
      if (!isMountedRef.current || requestIdRef.current !== requestId) {
        return;
      }
      const initialState = parseFilterState(locationSearchRef.current, dict);
      hydratedStateRef.current = initialState;
      setDictionary(dict);
      setFilterState(initialState);
      setSearchInput(initialState.q);
      setVisibleLimit(PAGE_SIZE);
      setLoading(false);
    } catch (err) {
      if (!isMountedRef.current || requestIdRef.current !== requestId) {
        return;
      }
      setError(err?.message || 'Failed to load data dictionary.');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    loadDictionary(false);
    return () => {
      isMountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, [loadDictionary]);

  const {
    datasetOrder,
    datasetsById,
    categoriesById,
    variablesById,
    variablesByName,
  } = useMemo(() => buildLookups(dictionary), [dictionary]);

  const scopedStats = useMemo(() => {
    const datasets = dictionary?.datasets || [];
    const variables = dictionary?.variables || [];
    const speciesFilter =
      filterState.species && filterState.species !== 'all'
        ? filterState.species
        : null;

    const matchingDatasets = speciesFilter
      ? datasets.filter((ds) => (ds.species || 'human') === speciesFilter)
      : datasets;
    const matchingVariables = speciesFilter
      ? variables.filter((v) => (v._species || 'human') === speciesFilter)
      : variables;

    let releasable = 0;
    let redacted = 0;
    let coded = 0;
    matchingVariables.forEach((v) => {
      if (v.release === 'all') {
        releasable += 1;
      } else if (v.release === 'redacted') {
        redacted += 1;
      }
      if (Array.isArray(v.categories) && v.categories.length > 0) {
        coded += 1;
      }
    });

    return {
      total: matchingVariables.length,
      datasets: matchingDatasets.length,
      releasable,
      redacted,
      coded,
    };
  }, [dictionary, filterState.species]);

  const tokens = useMemo(() => tokenizeQuery(filterState.q), [filterState.q]);

  const results = useMemo(() => {
    if (!dictionary) {
      return [];
    }
    return rankVariables(dictionary.variables, filterState, datasetOrder);
  }, [dictionary, filterState, datasetOrder]);

  const facetCounts = useMemo(() => {
    if (!dictionary) {
      return {};
    }
    return computeFacetCounts(dictionary.variables, filterState);
  }, [dictionary, filterState]);

  const singleDataset = useMemo(() => {
    if (filterState.ds.length !== 1) {
      return null;
    }
    return datasetsById.get(filterState.ds[0]) || null;
  }, [filterState.ds, datasetsById]);

  const singleDatasetCategory = singleDataset?.data_category
    ? categoriesById.get(singleDataset.data_category) || null
    : null;

  const selectedVariable = filterState.v
    ? variablesById.get(filterState.v) || null
    : null;

  const activeFilters = useMemo(
    () => hasActiveFilters(filterState),
    [filterState],
  );

  const shareUrl = useMemo(() => {
    if (!selectedVariable) {
      return '';
    }
    const origin =
      typeof window !== 'undefined' &&
      window.location?.origin &&
      window.location.origin !== 'null'
        ? window.location.origin
        : '';
    return `${origin}${location.pathname}${serializeFilterState({
      ...EMPTY_FILTER_STATE,
      v: selectedVariable.id,
    })}`;
  }, [selectedVariable, location.pathname]);

  useEffect(() => {
    if (!dictionary) {
      return undefined;
    }
    const normalized = searchInput.trim();
    if (normalized === filterState.q) {
      return undefined;
    }
    const timerId = setTimeout(() => {
      setFilterState((prev) =>
        prev.q === normalized ? prev : { ...prev, q: normalized },
      );
      setVisibleLimit(PAGE_SIZE);
    }, 120);
    return () => clearTimeout(timerId);
  }, [searchInput, dictionary, filterState.q]);

  useEffect(() => {
    if (!dictionary || hydratedStateRef.current === filterState) {
      return;
    }
    const nextUrl = `${location.pathname}${serializeFilterState(filterState)}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, [dictionary, filterState, location.pathname]);

  useEffect(() => {
    if (!filterState.v || results.length === 0) {
      return;
    }
    const idx = results.findIndex((item) => item.id === filterState.v);
    if (idx >= visibleLimit) {
      setVisibleLimit(Math.ceil((idx + 1) / PAGE_SIZE) * PAGE_SIZE);
    }
  }, [filterState.v, results, visibleLimit]);

  useEffect(() => {
    if (!dictionary) {
      return undefined;
    }

    const handleKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      const target = e.target;
      const tagName = target?.tagName;
      const isEditable =
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);
      const isSearchInput = Boolean(
        searchInputRef.current && target === searchInputRef.current,
      );

      if (e.key === 'Escape') {
        if (filterState.v) {
          e.preventDefault();
          setFilterState((prev) => ({ ...prev, v: '' }));
        } else if (filtersOpen) {
          e.preventDefault();
          setFiltersOpen(false);
        }
        return;
      }

      if (e.key === '/' && !isEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select?.();
        return;
      }

      if (isSearchInput && e.key === 'Enter' && !filterState.v) {
        const pendingQ = searchInput.trim();
        if (pendingQ !== filterState.q) {
          const nextState = { ...filterState, q: pendingQ };
          const nextResults = rankVariables(
            dictionary.variables,
            nextState,
            datasetOrder,
          );
          if (nextResults.length > 0) {
            e.preventDefault();
            setFilterState({ ...nextState, v: nextResults[0].id });
            setVisibleLimit(PAGE_SIZE);
          }
        } else if (results.length > 0) {
          e.preventDefault();
          setFilterState((prev) => ({ ...prev, v: results[0].id }));
        }
        return;
      }

      let delta = 0;
      if (e.key === 'ArrowDown' && (!isEditable || isSearchInput)) {
        delta = 1;
      } else if (e.key === 'ArrowUp' && !isEditable) {
        delta = -1;
      } else if (e.key === 'j' && !isEditable) {
        delta = 1;
      } else if (e.key === 'k' && !isEditable) {
        delta = -1;
      }

      if (delta !== 0 && results.length > 0) {
        e.preventDefault();
        const idx = filterState.v
          ? results.findIndex((item) => item.id === filterState.v)
          : -1;
        const nextIdx =
          idx === -1
            ? 0
            : Math.max(0, Math.min(results.length - 1, idx + delta));
        const nextVar = results[nextIdx];
        if (nextVar) {
          setFilterState((prev) =>
            prev.v === nextVar.id ? prev : { ...prev, v: nextVar.id },
          );
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    dictionary,
    filterState,
    filtersOpen,
    results,
    searchInput,
    datasetOrder,
  ]);

  const handleChangeSpecies = useCallback(
    (nextSpecies) => {
      setFilterState((prev) => {
        if (prev.species === nextSpecies) {
          return prev;
        }
        const nextDs =
          nextSpecies === 'all'
            ? prev.ds
            : prev.ds.filter((id) => {
                const ds = datasetsById.get(id);
                return !ds || (ds.species || 'human') === nextSpecies;
              });
        return { ...prev, species: nextSpecies, ds: nextDs };
      });
      setVisibleLimit(PAGE_SIZE);
    },
    [datasetsById],
  );

  const handleToggleCategory = useCallback((catId) => {
    setFilterState((prev) => ({
      ...prev,
      cat: toggleListValue(prev.cat, catId),
    }));
    setVisibleLimit(PAGE_SIZE);
  }, []);

  const handleToggleDomain = useCallback((dom) => {
    setOpenDomains((prev) => toggleListValue(prev, dom));
  }, []);

  const handleToggleDomainAll = useCallback(
    (dom, allSelected) => {
      const speciesFilter =
        filterState.species && filterState.species !== 'all'
          ? filterState.species
          : null;
      const domainDsIds = (dictionary?.datasets || [])
        .filter(
          (ds) =>
            (ds.domain || 'Other') === dom &&
            (!speciesFilter || (ds.species || 'human') === speciesFilter),
        )
        .map((ds) => ds.id);
      const domainSet = new Set(domainDsIds);

      setFilterState((prev) => {
        if (allSelected) {
          return {
            ...prev,
            ds: prev.ds.filter((id) => !domainSet.has(id)),
          };
        }
        const existing = new Set(prev.ds);
        const merged = [...prev.ds];
        domainDsIds.forEach((id) => {
          if (!existing.has(id)) {
            merged.push(id);
          }
        });
        return { ...prev, ds: merged };
      });
      setVisibleLimit(PAGE_SIZE);
    },
    [dictionary, filterState.species],
  );

  const handleChangeFilter = useCallback((facet, value, checked) => {
    setFilterState((prev) => {
      if (facet === 'rel') {
        return prev.rel === value ? prev : { ...prev, rel: value };
      }
      if (facet === 'coded' || facet === 'calc' || facet === 'ai') {
        const nextBool = Boolean(checked);
        return prev[facet] === nextBool ? prev : { ...prev, [facet]: nextBool };
      }
      if (facet === 'type' || facet === 'ds') {
        return {
          ...prev,
          [facet]: toggleListValue(prev[facet], value, Boolean(checked)),
        };
      }
      return prev;
    });
    setVisibleLimit(PAGE_SIZE);
  }, []);

  const handleRemoveChip = useCallback((key, val) => {
    if (key === 'q') {
      setSearchInput('');
    }
    setFilterState((prev) => {
      if (key === 'species') {
        return { ...prev, species: 'all' };
      }
      if (key === 'q') {
        return { ...prev, q: '' };
      }
      if (key === 'rel') {
        return { ...prev, rel: '' };
      }
      if (key === 'coded' || key === 'calc' || key === 'ai') {
        return { ...prev, [key]: false };
      }
      if (key === 'cat' || key === 'ds' || key === 'type') {
        return { ...prev, [key]: prev[key].filter((item) => item !== val) };
      }
      return prev;
    });
    setVisibleLimit(PAGE_SIZE);
  }, []);

  const handleClearAll = useCallback(() => {
    setSearchInput('');
    setFilterState((prev) => ({ ...EMPTY_FILTER_STATE, v: prev.v }));
    setVisibleLimit(PAGE_SIZE);
  }, []);

  const handleSelectVariable = useCallback((varId) => {
    setFilterState((prev) => (prev.v === varId ? prev : { ...prev, v: varId }));
  }, []);

  const handleCloseDetail = useCallback(() => {
    setFilterState((prev) => (prev.v ? { ...prev, v: '' } : prev));
  }, []);

  const handleSelectCategoryFromDetail = useCallback((catId) => {
    setFilterState((prev) => ({ ...prev, cat: [catId] }));
    setVisibleLimit(PAGE_SIZE);
  }, []);

  const handleSelectDatasetFromDetail = useCallback((dsId) => {
    setFilterState((prev) => ({ ...prev, ds: [dsId] }));
    setVisibleLimit(PAGE_SIZE);
  }, []);

  const handleExportCsv = useCallback(() => {
    if (
      !dictionary ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      return;
    }
    const csv = buildCsvContent(results, {
      datasetsById,
      categoriesById,
      hasAiContext: Boolean(dictionary.meta?.hasAiContext),
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'motrpac-data-dictionary.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url);
      }
    }, 1000);
  }, [dictionary, results, datasetsById, categoriesById]);

  const renderContent = () => {
    if (loading) {
      return (
        <div
          role="status"
          className="data-dictionary__loading d-flex align-items-center justify-content-center py-5"
        >
          <div
            className="spinner-border text-primary mr-3"
            aria-hidden="true"
          />
          <span className="text-muted">Loading data dictionary...</span>
        </div>
      );
    }

    if (error) {
      return (
        <div className="alert alert-danger data-dictionary__error" role="alert">
          <p className="mb-2">Failed to load the data dictionary: {error}</p>
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            onClick={() => loadDictionary(true)}
          >
            Retry
          </button>
        </div>
      );
    }

    if (!dictionary) {
      return null;
    }

    return (
      <div className="data-dictionary">
        <DictionaryHeader
          meta={dictionary.meta}
          stats={scopedStats}
          species={filterState.species}
          speciesCounts={facetCounts.species}
          onSpeciesChange={handleChangeSpecies}
          dictType={filterState.dictType}
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchInputRef={searchInputRef}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((prev) => !prev)}
        />

        <CategoryChipBar
          categories={dictionary.categories}
          selected={filterState.cat}
          counts={facetCounts.cat}
          onToggle={handleToggleCategory}
        />

        <div className="data-dictionary__layout">
          <FacetSidebar
            dictionary={dictionary}
            state={filterState}
            counts={facetCounts}
            openDomains={openDomains}
            onToggleDomain={handleToggleDomain}
            onToggleDomainAll={handleToggleDomainAll}
            onChangeFilter={handleChangeFilter}
            isOpen={filtersOpen}
          />

          <main className="data-dictionary__main">
            <ActiveFilterChips
              state={filterState}
              totalCount={dictionary.variables.length}
              filteredCount={results.length}
              datasetsById={datasetsById}
              categoriesById={categoriesById}
              onRemoveChip={handleRemoveChip}
              onClearAll={handleClearAll}
              onExportCsv={handleExportCsv}
            />

            <DatasetSummaryCard
              dataset={singleDataset}
              category={singleDatasetCategory}
            />

            <VariableTable
              variables={results}
              visibleLimit={visibleLimit}
              onShowMore={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
              selectedId={filterState.v}
              onSelect={handleSelectVariable}
              tokens={tokens}
              datasetsById={datasetsById}
              categoriesById={categoriesById}
              species={filterState.species}
              hasFilters={activeFilters}
              onClearFilters={handleClearAll}
            />
          </main>

          {selectedVariable ? (
            <div
              className="data-dictionary__backdrop"
              aria-hidden="true"
              onClick={handleCloseDetail}
            />
          ) : null}

          <VariableDetailPanel
            variable={selectedVariable}
            dictionary={dictionary}
            datasetsById={datasetsById}
            categoriesById={categoriesById}
            variablesById={variablesById}
            variablesByName={variablesByName}
            onClose={handleCloseDetail}
            onSelectVariable={handleSelectVariable}
            onSelectCategory={handleSelectCategoryFromDetail}
            onSelectDataset={handleSelectDatasetFromDetail}
            shareUrl={shareUrl}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="dataDictionaryPage px-3 px-md-4 mb-4 container-fluid">
      <Helmet>
        <html lang="en" />
        <title>Data Dictionary - MoTrPAC Data Hub</title>
      </Helmet>
      {renderContent()}
    </div>
  );
}

export default DataDictionaryPage;
