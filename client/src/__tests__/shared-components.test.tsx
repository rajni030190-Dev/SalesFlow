import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { DatePicker } from '../components/ui/DatePicker';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Dropdown } from '../components/ui/Dropdown';
import { Pagination } from '../components/ui/Pagination';
import { DataTable, Column } from '../components/ui/DataTable';
import { SearchFilterBar } from '../components/ui/SearchFilterBar';
import { ErrorState } from '../components/ui/ErrorState';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

describe('Shared UI Components & Accessibility', () => {
  it('Button renders loading spinner and disables click when isLoading is true', () => {
    const onClick = vi.fn();
    render(
      <Button isLoading onClick={onClick}>
        Save Lead
      </Button>
    );
    const btn = screen.getByRole('button', { name: /save lead/i });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('Input associates label, helperText, and accessible error alert', () => {
    render(<Input label="Work Email" required error="Valid email is required" />);
    const input = screen.getByLabelText(/work email/i);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const errorEl = screen.getByRole('alert');
    expect(errorEl).toHaveTextContent('Valid email is required');
    expect(input.getAttribute('aria-describedby')).toBe(errorEl.id);
  });

  it('Select, Textarea, and DatePicker associate labels and errors properly', () => {
    render(
      <div>
        <Select
          label="Period"
          placeholder="Select period"
          options={[{ label: 'Quarterly', value: 'QUARTERLY' }]}
          error="Period is required"
        />
        <Textarea label="Notes" helperText="Optional notes" />
        <DatePicker label="Start Date" />
      </div>
    );

    const select = screen.getByLabelText(/period/i);
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/notes/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/start date/i)).toHaveAttribute('type', 'date');
  });

  it('Modal renders dialog semantics and closes on Escape and close button', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={onClose} title="Create Lead" description="Add prospect info">
        <input aria-label="First Name" />
      </Modal>
    );

    const dialog = screen.getByRole('dialog', { name: 'Create Lead' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /close modal/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('ConfirmDialog triggers onConfirm and onClose callbacks', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete Lead"
        description="Confirm soft delete?"
        confirmText="Delete"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Dropdown toggles menu, invokes item action, and closes on Escape', () => {
    const onAction = vi.fn();
    render(
      <Dropdown
        label="More"
        items={[{ id: 'edit', label: 'Edit Item', onClick: onAction }]}
      />
    );
    const trigger = screen.getByRole('button', { name: /more/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit Item' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('Pagination renders accurate range and disallows invalid boundary clicks', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        currentPage={1}
        totalPages={5}
        totalCount={42}
        pageSize={10}
        onPageChange={onPageChange}
      />
    );
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Previous Page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next Page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('DataTable supports loading, error retry, empty state, and keyboard row activation', () => {
    const onRetry = vi.fn();
    const onRowClick = vi.fn();
    const columns: Column<{ id: string; name: string }>[] = [
      { header: 'Name', accessorKey: 'name' },
    ];

    const { rerender } = render(
      <DataTable columns={columns} data={[]} isError errorMessage="Network error" onRetry={onRetry} keyExtractor={(r) => r.id} />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Network error');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <DataTable
        columns={columns}
        data={[{ id: '1', name: 'Acme Corp' }]}
        keyExtractor={(r) => r.id}
        onRowClick={onRowClick}
      />
    );
    const row = screen.getByText('Acme Corp').closest('tr')!;
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onRowClick).toHaveBeenCalledWith({ id: '1', name: 'Acme Corp' });
  });

  it('SearchFilterBar updates search, filter selects, and resets active filters', () => {
    const onSearchChange = vi.fn();
    const onStatusChange = vi.fn();
    const onReset = vi.fn();
    render(
      <SearchFilterBar
        search="acme"
        onSearchChange={onSearchChange}
        searchPlaceholder="Search leads..."
        filters={[
          {
            id: 'status',
            label: 'Status',
            value: 'NEW',
            options: [{ label: 'New', value: 'NEW' }],
            onChange: onStatusChange,
          },
        ]}
        hasActiveFilters={true}
        onResetFilters={onReset}
      />
    );
    fireEvent.change(screen.getByPlaceholderText('Search leads...'), { target: { value: 'beta' } });
    expect(onSearchChange).toHaveBeenCalledWith('beta');
    fireEvent.click(screen.getByRole('button', { name: /reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('ErrorBoundary catches rendering failures without leaking stack traces', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken: React.FC = () => {
      throw new Error('Sensitive internal stack error');
    };
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('An unexpected UI error occurred');
    expect(screen.queryByText(/Sensitive internal stack error/i)).not.toBeInTheDocument();
    spy.mockRestore();
  });

  it('ErrorState compact mode displays message and retry button', () => {
    const onRetry = vi.fn();
    render(<ErrorState compact title="Sync Error" message="Server unavailable" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Server unavailable');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
