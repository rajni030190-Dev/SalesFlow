import React, { useState, useMemo } from 'react';
import { useAuditLogs } from '../../hooks/useAuditLogs';
import { getErrorMessage } from '../../lib/errors';
import { Badge } from '../../components/ui/Badge';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Pagination } from '../../components/ui/Pagination';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';

export const AuditLogsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, error, refetch } = useAuditLogs({
    page,
    limit: 20,
    action: actionFilter || undefined,
  });

  const logs = data?.logs || [];
  const meta = data?.meta || {};

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((log: any) => {
      const actor = log.user ? `${log.user.firstName} ${log.user.lastName}` : 'System Agent';
      return `${actor} ${log.action} ${log.entityType} ${log.entityId}`
        .toLowerCase()
        .includes(q);
    });
  }, [logs, search]);

  const actionVariant = (action: string) => {
    switch (action) {
      case 'CREATE':
        return 'success';
      case 'UPDATE':
      case 'STATUS_CHANGE':
        return 'info';
      case 'DELETE':
        return 'danger';
      case 'LOGIN':
        return 'primary';
      default:
        return 'neutral';
    }
  };

  const columns: Column<any>[] = [
    {
      header: 'Timestamp',
      cell: (log) => (
        <span className="text-slate-500 font-mono text-[11px]">
          {new Date(log.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      header: 'Actor',
      cell: (log) => (
        <div>
          <p className="font-semibold text-slate-800">
            {log.user ? `${log.user.firstName} ${log.user.lastName}` : 'System Agent'}
          </p>
          <p className="text-[10px] text-slate-400 font-normal">{log.user?.role || ''}</p>
        </div>
      ),
    },
    {
      header: 'Action',
      cell: (log) => (
        <Badge variant={actionVariant(log.action)} size="sm">
          {log.action}
        </Badge>
      ),
    },
    {
      header: 'Target Entity',
      cell: (log) => (
        <span className="font-semibold text-slate-700">
          {log.entityType}{' '}
          <span className="text-[10px] text-slate-400 font-mono">
            ({String(log.entityId).slice(0, 8)}...)
          </span>
        </span>
      ),
    },
    {
      header: 'Recorded Changes',
      cell: (log) => (
        <span className="text-slate-600 font-mono text-[10px] block max-w-xs truncate">
          {log.newValues || log.oldValues || '—'}
        </span>
      ),
    },
    {
      header: 'Client Network',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (log) => (
        <span className="text-slate-400 font-mono text-[10px]">
          {log.ipAddress || '127.0.0.1'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          Compliance & Audit Trail
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Immutable system audit logs recording authentication, resource modifications, and status changes
        </p>
      </div>

      <SearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter visible audit logs by actor or entity..."
        filters={[
          {
            id: 'action',
            label: 'Action',
            value: actionFilter,
            options: [
              { label: 'CREATE', value: 'CREATE' },
              { label: 'UPDATE', value: 'UPDATE' },
              { label: 'STATUS_CHANGE', value: 'STATUS_CHANGE' },
              { label: 'DELETE', value: 'DELETE' },
              { label: 'LOGIN', value: 'LOGIN' },
            ],
            onChange: (val) => {
              setActionFilter(val);
              setPage(1);
            },
          },
        ]}
        hasActiveFilters={Boolean(search || actionFilter)}
        onResetFilters={() => {
          setSearch('');
          setActionFilter('');
          setPage(1);
        }}
      />

      <div className="space-y-0">
        <DataTable
          columns={columns}
          data={filteredLogs}
          isLoading={isLoading}
          isError={isError}
          errorMessage={getErrorMessage(error, 'Failed to load audit logs.')}
          onRetry={() => refetch()}
          keyExtractor={(log) => log.id}
          ariaLabel="Audit logs table"
          emptyTitle="No audit events recorded"
          emptyDescription="Audit events matching your criteria will appear here automatically."
        />

        {!isError && (
          <Pagination
            currentPage={page}
            totalPages={meta.totalPages || 1}
            totalCount={meta.totalCount}
            pageSize={20}
            onPageChange={setPage}
            hasNextPage={meta.hasNextPage}
            hasPreviousPage={meta.hasPreviousPage}
          />
        )}
      </div>
    </div>
  );
};
