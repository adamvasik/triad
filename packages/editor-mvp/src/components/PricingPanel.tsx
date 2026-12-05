import React, { useState } from 'react';
import { ChevronDownIcon, ChevronRightIcon } from './Icons';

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
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="pricing-panel">
      <div
        className="pricing-panel-bar"
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {expanded ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--studio-text-secondary)' }}>
            Pricing Breakdown
          </span>
          <span className="studio-badge studio-badge--neutral">
            {priceResult.breakdown.length}{' '}
            {priceResult.breakdown.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="price-total">
          <strong style={{ fontSize: 12, color: 'var(--studio-text-secondary)' }}>Total:</strong>
          <strong style={{ fontSize: 14, color: 'var(--studio-text)' }}>
            {formatCurrency(priceResult.total_cents, currency)}
          </strong>
        </div>
      </div>

      {expanded && (
        <div className="pricing-panel-breakdown">
          {priceResult.breakdown.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--studio-text-muted)' }}>
              No pricing rules matched.
            </div>
          ) : (
            priceResult.breakdown.map((item, index) => (
              <div key={index} className="price-item">
                <span>{item.label}</span>
                <span style={{ fontWeight: 600, color: 'var(--studio-text)' }}>
                  {formatCurrency(item.amount_cents, currency)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
