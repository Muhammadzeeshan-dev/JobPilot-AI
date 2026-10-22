'use client';

import React, { useState, useTransition } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Search, RotateCcw, Filter } from 'lucide-react';

interface DashboardFiltersProps {
  sources: { name: string; slug: string }[];
}

export function DashboardFilters({ sources }: DashboardFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentQ = searchParams.get('q') ?? '';
  const currentSource = searchParams.get('source') ?? 'all';
  const currentRemote = searchParams.get('remote') ?? 'all';
  const currentEligibility = searchParams.get('eligibility') ?? 'all';
  const currentSort = searchParams.get('sort') ?? 'newest';
  const currentMinFit = searchParams.get('minFit') ?? 'all';

  const [searchTerm, setSearchTerm] = useState(currentQ);

  // Synchronize internal input state if searchParams change externally (e.g. Reset All Filters or navigation)
  React.useEffect(() => {
    setSearchTerm(currentQ);
  }, [currentQ]);

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value && value !== 'all') {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    // Always reset to page 1 on filter/search change
    params.delete('page');

    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParam('q', searchTerm);
  };

  const handleClear = () => {
    setSearchTerm('');
    startTransition(() => {
      router.push(pathname);
    });
  };

  const hasActiveFilters = Boolean(
    currentQ ||
      currentSource !== 'all' ||
      currentRemote !== 'all' ||
      currentEligibility !== 'all' ||
      currentMinFit !== 'all' ||
      currentSort !== 'newest'
  );

  return (
    <div className="filter-bar" role="search" aria-label="Job Discovery Filters">
      {/* Search Input */}
      <form onSubmit={handleSearchSubmit} className="search-box-wrapper">
        <Search size={16} className="search-box-icon" />
        <input
          type="text"
          className="search-input"
          placeholder="Search by job title, company, or keywords..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </form>

      {/* Filter Controls Group */}
      <div className="filter-controls-group">
        {/* Source Filter */}
        <select
          className="filter-select"
          aria-label="Filter by Source"
          value={currentSource}
          onChange={(e) => updateParam('source', e.target.value)}
        >
          <option value="all">All Sources</option>
          {sources.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </select>

        {/* Remote Status Filter */}
        <select
          className="filter-select"
          aria-label="Filter by Remote Policy"
          value={currentRemote}
          onChange={(e) => updateParam('remote', e.target.value)}
        >
          <option value="all">All Workplaces</option>
          <option value="true">Remote Only</option>
          <option value="false">On-site / Hybrid</option>
        </select>

        {/* Eligibility Filter */}
        <select
          className="filter-select"
          aria-label="Filter by Pakistan Eligibility"
          value={currentEligibility}
          onChange={(e) => updateParam('eligibility', e.target.value)}
        >
          <option value="all">All Eligibility</option>
          <option value="confirmed">Confirmed Open (PK)</option>
          <option value="likely">Likely Global Remote</option>
          <option value="unknown">Unknown Policy</option>
          <option value="not_eligible">Not Eligible / Geogated</option>
        </select>

        {/* Match Fit Score Filter */}
        <select
          className="filter-select"
          aria-label="Filter by Minimum Fit"
          value={currentMinFit}
          onChange={(e) => updateParam('minFit', e.target.value)}
        >
          <option value="all">All Matches</option>
          <option value="70">70%+ Fit</option>
          <option value="80">80%+ Fit</option>
          <option value="90">90%+ Fit</option>
        </select>

        {/* Sort Selector */}
        <select
          className="filter-select"
          aria-label="Sort Order"
          value={currentSort}
          onChange={(e) => updateParam('sort', e.target.value)}
        >
          <option value="newest">Sort: Newest Published</option>
          <option value="best_match">Sort: Best Match</option>
          <option value="discovered">Sort: Recently Discovered</option>
          <option value="verified">Sort: Recently Verified</option>
        </select>

        {/* Clear Filters Button */}
        {hasActiveFilters && (
          <button
            type="button"
            className="clear-filters-btn"
            onClick={handleClear}
            title="Reset all filters to defaults"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
}
