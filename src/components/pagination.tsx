'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
}

export function Pagination({ page, totalPages, totalCount, pageSize }: PaginationProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (totalCount === 0 || totalPages <= 1) {
    return null;
  }

  const startRecord = (page - 1) * pageSize + 1;
  const endRecord = Math.min(page * pageSize, totalCount);

  const createPageUrl = (targetPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', targetPage.toString());
    return `${pathname}?${params.toString()}`;
  };

  // Generate page numbers window (e.g., current +/- 2)
  const windowSize = 2;
  const startPage = Math.max(1, page - windowSize);
  const endPage = Math.min(totalPages, page + windowSize);
  const pageNumbers: number[] = [];
  for (let i = startPage; i <= endPage; i++) {
    pageNumbers.push(i);
  }

  return (
    <nav className="pagination-wrapper" aria-label="Job listings pagination">
      <div className="pagination-info">
        Showing <strong>{startRecord}</strong>–<strong>{endRecord}</strong> of{' '}
        <strong>{totalCount.toLocaleString()}</strong> active vacancies
      </div>

      <div className="pagination-actions">
        {/* Previous Page Link */}
        <Link
          href={page > 1 ? createPageUrl(page - 1) : '#'}
          className={`page-btn ${page <= 1 ? 'disabled' : ''}`}
          aria-disabled={page <= 1}
          tabIndex={page <= 1 ? -1 : 0}
        >
          <ChevronLeft size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Prev
        </Link>

        {/* First Page Link if outside window */}
        {startPage > 1 && (
          <>
            <Link href={createPageUrl(1)} className="page-btn">
              1
            </Link>
            {startPage > 2 && <span style={{ color: 'var(--text-muted)' }}>...</span>}
          </>
        )}

        {/* Page Number Pills */}
        {pageNumbers.map((num) => (
          <Link
            key={num}
            href={createPageUrl(num)}
            className={`page-btn ${num === page ? 'active' : ''}`}
            aria-current={num === page ? 'page' : undefined}
          >
            {num}
          </Link>
        ))}

        {/* Last Page Link if outside window */}
        {endPage < totalPages && (
          <>
            {endPage < totalPages - 1 && <span style={{ color: 'var(--text-muted)' }}>...</span>}
            <Link href={createPageUrl(totalPages)} className="page-btn">
              {totalPages}
            </Link>
          </>
        )}

        {/* Next Page Link */}
        <Link
          href={page < totalPages ? createPageUrl(page + 1) : '#'}
          className={`page-btn ${page >= totalPages ? 'disabled' : ''}`}
          aria-disabled={page >= totalPages}
          tabIndex={page >= totalPages ? -1 : 0}
        >
          Next <ChevronRight size={14} style={{ display: 'inline', verticalAlign: '-2px' }} />
        </Link>
      </div>
    </nav>
  );
}
