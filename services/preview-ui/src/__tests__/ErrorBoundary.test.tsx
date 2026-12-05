import React from 'react';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from '../components/ErrorBoundary';

function ExplodingChild(): React.ReactElement {
  throw new Error('WebGL boom');
}

describe('Preview ErrorBoundary', () => {
  it('catches rendering errors and displays fallback UI', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <ErrorBoundary>
        <ExplodingChild />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Configurator Error')).toBeInTheDocument();
    expect(screen.getByText('WebGL boom')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reload Configurator/i })).toBeInTheDocument();
    spy.mockRestore();
  });
});
