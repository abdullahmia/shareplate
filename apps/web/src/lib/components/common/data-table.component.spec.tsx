import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DataTable } from './data-table.component';

describe('DataTable component', () => {
  it('renders rows when data is provided', () => {
    render(
      <DataTable
        columns={[{ key: 'title', header: 'Food Title', render: (r) => r.title }]}
        data={[{ id: '1', title: 'Warm Rice & Lentils' }]}
        rowKey={(r) => r.id}
      />,
    );

    expect(screen.getByText('Warm Rice & Lentils')).toBeInTheDocument();
  });

  it('renders EmptyState when data is empty', () => {
    render(
      <DataTable
        columns={[{ key: 'title', header: 'Food Title', render: (r: { id: string; title: string }) => r.title }]}
        data={[]}
        rowKey={(r) => r.id}
        emptyTitle="No listings available"
      />,
    );

    expect(screen.getByText('No listings available')).toBeInTheDocument();
  });
});
