import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomePage from '../HomePage';
import { TriadLogo } from '../../components/TriadLogo';

jest.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
    organizations: [],
    activeOrg: null,
  }),
}));

jest.mock('../../api/apiClient', () => ({
  __esModule: true,
  getPreviewOrigin: () => 'http://localhost:3001',
  getLicensingEmail: () => 'adamvsk.b@gmail.com',
}));

describe('HomePage', () => {
  const renderHome = () =>
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

  it('renders the official Triad logo across header, inquiry card, and footer', () => {
    renderHome();
    const logos = screen.getAllByAltText('Triad');
    expect(logos.length).toBeGreaterThanOrEqual(3);
    for (const img of logos) {
      expect(img).toHaveAttribute('src', '/triad_logo_horizontal.png');
    }
  });

  it('positions the entire SaaS platform as licensed per inquiry without SaaS trial pricing', () => {
    renderHome();
    expect(screen.getByText('License the Entire Triad SaaS Platform')).toBeInTheDocument();
    expect(screen.getAllByText('Per Inquiry').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText(/Start Free Trial/i)).not.toBeInTheDocument();
  });

  it('updates live estimated price when toggling interactive preview options', () => {
    renderHome();
    const priceEl = screen.getByTestId('landing-preview-price');
    expect(priceEl).toHaveTextContent('€7,980');

    const glassWallsToggle = screen.getByRole('switch', { name: /Sliding Glass Walls/i });
    fireEvent.click(glassWallsToggle);

    expect(priceEl).toHaveTextContent('€9,430');
  });

  it('prepares a pre-filled mailto license inquiry brief on submit', () => {
    renderHome();

    fireEvent.click(screen.getByText('Full Platform Buyout & IP Transfer'));

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: 'Jane Doe' },
    });
    fireEvent.change(screen.getByLabelText(/Work Email/i), {
      target: { value: 'jane@enterprise.io' },
    });
    fireEvent.change(screen.getByLabelText(/Company \/ Organization/i), {
      target: { value: 'Enterprise Group' },
    });
    fireEvent.change(screen.getByLabelText(/Deployment Scope/i), {
      target: { value: 'Global self-hosted deployment' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Prepare License Inquiry/i }));

    const confirmation = screen.getByTestId('license-inquiry-confirmation');
    expect(confirmation).toBeInTheDocument();
    expect(confirmation).toHaveTextContent('Jane Doe');
    expect(confirmation).toHaveTextContent('Full Platform Buyout & IP Transfer');

    const mailtoLink = screen.getByRole('link', { name: /Send via Email Client/i });
    expect(mailtoLink).toHaveAttribute(
      'href',
      expect.stringContaining('mailto:adamvsk.b@gmail.com'),
    );
  });

  it('inverts the logo cleanly on dark backgrounds without a white bubble wrapper', () => {
    const { container } = render(<TriadLogo surface="dark" />);
    const img = screen.getByAltText('Triad');
    expect(img.style.filter).toContain('invert(1)');
    expect(img.style.filter).toContain('hue-rotate(180deg)');
    expect(container.innerHTML).not.toContain('bg-white');
  });

  it('communicates building all types of 3D configurators and effortless website deployment', () => {
    renderHome();
    expect(screen.getByText(/One Visual Editor\. Any 3D Product\./i)).toBeInTheDocument();
    expect(screen.getByText(/Effortless Website Deployment/i)).toBeInTheDocument();
    expect(screen.getByText(/1-Line Website Embed/i)).toBeInTheDocument();
    expect(screen.getByText(/Instant Custom Domains/i)).toBeInTheDocument();
  });
});
