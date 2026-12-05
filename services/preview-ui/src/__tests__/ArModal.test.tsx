import React from 'react';
import { render, screen } from '@testing-library/react';
import { ArModal } from '../components/ArModal';

describe('ArModal', () => {
  it('renders iOS Quick Look link containing an img element and Android Scene Viewer link', () => {
    render(
      <ArModal
        open={true}
        onClose={jest.fn()}
        productName="Garden Pergola"
        asset={{
          id: 'asset-1',
          type: 'glb',
          url: '/api/public/assets/asset-1/file',
          usdzUrl: '/api/public/assets/asset-1/file?variant=usdz',
        }}
      />,
    );

    const arLink = screen.getByRole('link', { name: /Launch iOS Quick Look/i });
    expect(arLink).toHaveAttribute('rel', 'ar');
    expect(arLink).toHaveAttribute(
      'href',
      '/api/public/assets/asset-1/file?variant=usdz',
    );
    expect(arLink.querySelector('img')).not.toBeNull();

    expect(
      screen.getByRole('link', { name: /Launch Android Scene Viewer/i }),
    ).toBeInTheDocument();
  });
});
