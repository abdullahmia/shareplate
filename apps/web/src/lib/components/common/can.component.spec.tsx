import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSessionStore } from '@/lib/stores/session.store';
import { Can } from './can.component';

describe('Can component (FR-04)', () => {
  it('renders children when user role is permitted', () => {
    useSessionStore.setState({
      user: {
        id: '1',
        name: 'Donor User',
        role: 'donor',
        status: 'active',
        language: 'en',
      },
      isAuthenticated: true,
    });

    render(
      <Can roles={['donor']}>
        <span>Post Surplus Food</span>
      </Can>,
    );

    expect(screen.getByText('Post Surplus Food')).toBeInTheDocument();
  });

  it('renders fallback when user role is not permitted', () => {
    useSessionStore.setState({
      user: {
        id: '2',
        name: 'Recipient User',
        role: 'recipient',
        status: 'active',
        language: 'en',
      },
      isAuthenticated: true,
    });

    render(
      <Can roles={['admin']} fallback={<span>Access Denied</span>}>
        <span>Admin Secret</span>
      </Can>,
    );

    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
    expect(screen.getByText('Access Denied')).toBeInTheDocument();
  });
});
