import React, { useId } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { Input } from './Input';
import { Button } from './Button';

export interface FilterOption {
  label: string;
  value: string;
}

export interface SearchFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit?: (e: React.FormEvent) => void;
  searchPlaceholder?: string;
  filters?: {
    id: string;
    label: string;
    value: string;
    options: FilterOption[];
    onChange: (value: string) => void;
  }[];
  onResetFilters?: () => void;
  hasActiveFilters?: boolean;
  extraActions?: React.ReactNode;
}

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  search,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = 'Search records...',
  filters = [],
  onResetFilters,
  hasActiveFilters = false,
  extraActions,
}) => {
  const baseId = useId();

  return (
    <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
      {/* Search Input */}
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit?.(e);
        }}
        className="flex-1 max-w-md relative"
      >
        <label htmlFor={`${baseId}-search`} className="sr-only">
          {searchPlaceholder}
        </label>
        <Input
          id={`${baseId}-search`}
          type="search"
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          leftIcon={<Search className="w-4 h-4 text-slate-400" />}
          className="h-9 py-1.5 text-xs bg-slate-50/80 border-slate-200 focus:bg-white"
        />
      </form>

      {/* Select Filters & Reset */}
      <div className="flex flex-wrap items-center gap-2">
        {filters.map((filter) => {
          const selectId = `${baseId}-filter-${filter.id}`;
          return (
            <div key={filter.id}>
              <label htmlFor={selectId} className="sr-only">
                {filter.label}
              </label>
              <select
                id={selectId}
                value={filter.value}
                onChange={(e) => filter.onChange(e.target.value)}
                className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors"
                aria-label={filter.label}
              >
                <option value="">{filter.label}: All</option>
                {filter.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}

        {hasActiveFilters && onResetFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
            className="h-9 text-slate-500 hover:text-slate-800 text-xs px-2"
            title="Reset filters"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            Reset
          </Button>
        )}

        {extraActions}
      </div>
    </div>
  );
};
