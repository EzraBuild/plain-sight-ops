import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZE_OPTIONS } from '@/api/list-query';
import { IconButton } from '@/components/ui/button';
import { Label, Select } from '@/components/ui/form-controls';
import { formatNumber } from '@/lib/format';
import type { ListQueryUpdate } from './use-list-query';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onChange: (update: ListQueryUpdate) => void;
}

export function Pagination({ page, pageSize, total, totalPages, onChange }: PaginationProps) {
  const lastPage = Math.max(totalPages, 1);
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-muted-foreground">
        Showing <span className="font-medium text-foreground tabular-nums">{formatNumber(first)}</span> to{' '}
        <span className="font-medium text-foreground tabular-nums">{formatNumber(last)}</span> of{' '}
        <span className="font-medium text-foreground tabular-nums">{formatNumber(total)}</span>
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="page-size" className="font-normal text-muted-foreground">
            Rows per page
          </Label>
          <Select
            id="page-size"
            value={pageSize}
            onChange={(event) => onChange({ pageSize: Number(event.target.value) })}
            className="w-auto"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            label="Previous page"
            variant="secondary"
            disabled={page <= 1}
            onClick={() => onChange({ page: page - 1 })}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </IconButton>
          <span className="min-w-24 text-center font-mono text-xs text-muted-foreground tabular-nums">
            Page {formatNumber(page)} of {formatNumber(lastPage)}
          </span>
          <IconButton
            label="Next page"
            variant="secondary"
            disabled={page >= lastPage}
            onClick={() => onChange({ page: page + 1 })}
          >
            <ChevronRight className="size-4" aria-hidden />
          </IconButton>
        </div>
      </div>
    </nav>
  );
}
