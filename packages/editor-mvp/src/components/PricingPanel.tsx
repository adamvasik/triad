import React from 'react';

interface PriceResult {
  total_cents: number;
  breakdown: { label: string; amount_cents: number }[];
}

interface PricingPanelProps {
  priceResult: PriceResult;
  currency: string;
}

const formatCurrency = (amount_cents: number, currency: string) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(amount_cents / 100);
};

export const PricingPanel: React.FC<PricingPanelProps> = ({ priceResult, currency }) => {
  return (
    <div className="pricing-panel">
      <h3>Pricing</h3>
      <div className="price-breakdown">
        {priceResult.breakdown.map((item, index) => (
          <div key={index} className="price-item">
            <span>{item.label}</span>
            <span>{formatCurrency(item.amount_cents, currency)}</span>
          </div>
        ))}
      </div>
      <div className="price-total">
        <strong>Total:</strong>
        <strong>{formatCurrency(priceResult.total_cents, currency)}</strong>
      </div>
    </div>
  );
};
