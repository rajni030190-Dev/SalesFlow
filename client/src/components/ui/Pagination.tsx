import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalCount?: number;
  pageSize?: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  totalCount,
  pageSize,
  hasNextPage = currentPage < totalPages,
  hasPreviousPage = currentPage > 1,
}) => {
  const safeTotalPages = Math.max(totalPages, 1);
  if (safeTotalPages <= 1 && !totalCount) return null;

  const startItem =
    totalCount !== undefined && pageSize !== undefined
      ? totalCount === 0
        ? 0
        : Math.min((currentPage - 1) * pageSize + 1, totalCount)
      : undefined;
  const endItem =
    totalCount !== undefined && pageSize !== undefined
      ? Math.min(currentPage * pageSize, totalCount)
      : undefined;

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 5;

    if (safeTotalPages <= maxVisible) {
      for (let i = 1; i <= safeTotalPages; i++) pages.push(i);
    } else if (currentPage <= 3) {
      pages.push(1, 2, 3, 4, '...', safeTotalPages);
    } else if (currentPage >= safeTotalPages - 2) {
      pages.push(
        1,
        '...',
        safeTotalPages - 3,
        safeTotalPages - 2,
        safeTotalPages - 1,
        safeTotalPages
      );
    } else {
      pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', safeTotalPages);
    }
    return pages;
  };

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-white border-t border-slate-200/80 rounded-b-xl text-xs text-slate-500">
      <div>
        {totalCount !== undefined && startItem !== undefined && endItem !== undefined ? (
          <span>
            Showing <strong className="text-slate-900 font-semibold">{startItem}</strong> to{' '}
            <strong className="text-slate-900 font-semibold">{endItem}</strong> of{' '}
            <strong className="text-slate-900 font-semibold">{totalCount}</strong> results
          </span>
        ) : (
          <span>
            Page <strong className="text-slate-900 font-semibold">{currentPage}</strong> of{' '}
            <strong className="text-slate-900 font-semibold">{safeTotalPages}</strong>
          </span>
        )}
      </div>

      <nav aria-label="Pagination Navigation" className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasPreviousPage}
          onClick={() => onPageChange(currentPage - 1)}
          className="h-8 px-2.5"
          aria-label="Previous Page"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline ml-1">Previous</span>
        </Button>

        <div className="flex items-center gap-1">
          {getPageNumbers().map((p, idx) =>
            typeof p === 'number' ? (
              <button
                key={idx}
                type="button"
                onClick={() => onPageChange(p)}
                aria-label={`Page ${p}`}
                aria-current={p === currentPage ? 'page' : undefined}
                className={`h-8 min-w-[32px] px-2 rounded-lg text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                  p === currentPage
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {p}
              </button>
            ) : (
              <span key={idx} className="px-1.5 text-slate-400" aria-hidden="true">
                {p}
              </span>
            )
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasNextPage}
          onClick={() => onPageChange(currentPage + 1)}
          className="h-8 px-2.5"
          aria-label="Next Page"
        >
          <span className="hidden sm:inline mr-1">Next</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Button>
      </nav>
    </div>
  );
};
