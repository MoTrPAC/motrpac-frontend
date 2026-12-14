import React from 'react';
import { describe, expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders, testUser, mockActions } from '../../testUtils/test-utils';
import { Navbar } from '../navbar';

describe('Navbar', () => {
  test('renders without authentication by default', () => {
    renderWithProviders(<Navbar />);
    
    // Should show login button instead of logout
    expect(screen.queryByText(/log out/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument();
    
    // Should show Downloads nav link
    expect(screen.getByText(/browse data/i)).toBeInTheDocument();
  });

  test('displays user info and logout button when authenticated', () => {
    renderWithProviders(
      <Navbar
        profile={testUser}
        isAuthenticated={true}
        {...mockActions}
      />
    );

    expect(screen.getByText(/log out/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /avatar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /avatar/i })).toBeInTheDocument();
  });

  test('renders internal user specific navigation items', () => {
    renderWithProviders(
      <Navbar
        profile={testUser}
        isAuthenticated={true}
        {...mockActions}
      />
    );

    expect(screen.getByText(/biospecimen/i)).toBeInTheDocument();
    
    // Verify dropdown menus exist
    expect(screen.getByText(/browse data/i)).toBeInTheDocument();
    expect(screen.getByText(/data visualization/i)).toBeInTheDocument();
    expect(screen.getByText(/resources/i)).toBeInTheDocument();
    expect(screen.getByText(/learn/i)).toBeInTheDocument();
    expect(screen.getByText(/about/i)).toBeInTheDocument();
  });

  test('shows Dashboard link for authenticated users with access', () => {
    renderWithProviders(
      <Navbar
        profile={testUser}
        isAuthenticated={true}
        {...mockActions}
      />
    );

    expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
  });

  test('hides Dashboard link for unauthenticated users', () => {
    renderWithProviders(<Navbar />);

    expect(screen.queryByText(/dashboard/i)).not.toBeInTheDocument();
  });

  test('hides Dashboard link for users without access', () => {
    const noAccessUser = {
      ...testUser,
      user_metadata: { ...testUser.user_metadata, hasAccess: false },
    };

    renderWithProviders(
      <Navbar
        profile={noAccessUser}
        isAuthenticated={true}
        {...mockActions}
      />
    );

    expect(screen.queryByText(/dashboard/i)).not.toBeInTheDocument();
  });

  test('renders public Human Phenotype Data Dictionary link in Browse Data menu when unauthenticated', () => {
    renderWithProviders(<Navbar />);

    const link = screen.getByRole('link', {
      name: /human phenotype data dictionary/i,
      hidden: true,
    });
    expect(link).toHaveAttribute('href', '/data-dictionary/phenotype/human');
  });
});
