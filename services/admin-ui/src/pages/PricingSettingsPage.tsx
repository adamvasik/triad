import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { Config, PricingEngine, PricingRule } from '@triad/config';
import { useAuth } from '../auth/AuthContext';
import { listConfigs, updateConfig } from '../api/apiClient';

const CentsInput: React.FC<{
  cents: number;
  disabled?: boolean;
  onChangeCents: (next: number) => void;
  className?: string;
}> = ({ cents, disabled, onChangeCents, className }) => {
  const [draft, setDraft] = useState(() => (cents / 100).toFixed(2));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft((cents / 100).toFixed(2));
    }
  }, [cents, focused]);

  return (
    <input
      type="number"
      step="0.01"
      min="0"
      disabled={disabled}
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseFloat(draft);
        const normalized = Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : 0;
        onChangeCents(normalized);
        setDraft((normalized / 100).toFixed(2));
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        const parsed = parseFloat(e.target.value);
        if (Number.isFinite(parsed) && parsed >= 0) {
          onChangeCents(Math.round(parsed * 100));
        }
      }}
      className={className}
    />
  );
};

const FormulaExpressionInput: React.FC<{
  expression: any;
  disabled?: boolean;
  onCommit: (nextExpr: any) => void;
}> = ({ expression, disabled, onCommit }) => {
  const [text, setText] = useState(() => JSON.stringify(expression));
  const [jsonError, setJsonError] = useState('');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(JSON.stringify(expression));
      setJsonError('');
    }
  }, [expression, focused]);

  return (
    <div className="min-w-0 w-full sm:flex-1 sm:min-w-[220px] space-y-1">
      <input
        type="text"
        disabled={disabled}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          try {
            const parsed = JSON.parse(raw);
            setJsonError('');
            onCommit(parsed);
          } catch {
            setJsonError('Invalid JSON expression');
          }
        }}
        className={`w-full font-mono border rounded px-2 py-1 text-xs bg-white ${
          jsonError ? 'border-red-400' : 'border-neutral-300'
        }`}
      />
      {jsonError && <div className="text-[11px] text-error-dark">{jsonError}</div>}
    </div>
  );
};

const PricingSettingsPage: React.FC = () => {
  const { activeOrg } = useAuth();
  const [configs, setConfigs] = useState<any[]>([]);
  const [selectedConfigId, setSelectedConfigId] = useState<string>('');
  const [currency, setCurrency] = useState('EUR');
  const [basePriceCents, setBasePriceCents] = useState(0);
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [simFields, setSimFields] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const canEditPricing = activeOrg?.role !== 'BILLING';

  useEffect(() => {
    const load = async () => {
      if (!activeOrg) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const { data } = await listConfigs(activeOrg.id);
        setConfigs(data || []);
        if (data?.length > 0) {
          selectConfig(data[0]);
        }
      } catch (err: any) {
        setError(err.response?.data?.message || 'Failed to load configurators.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [activeOrg?.id]);

  const selectConfig = (record: any) => {
    setSelectedConfigId(record.id);
    const json: Config = record.jsonConfig;
    setCurrency(json.pricing?.currency || 'EUR');
    setBasePriceCents(json.pricing?.base_price_cents || 0);
    setRules(json.pricing?.rules || []);
    const defaults: Record<string, any> = {};
    for (const f of json.fields || []) {
      defaults[f.id] = f.default;
    }
    setSimFields(defaults);
  };

  const selectedRecord = configs.find((c) => c.id === selectedConfigId);

  const simulatedPrice = useMemo(() => {
    if (!selectedRecord) return { total_cents: 0, breakdown: [] };
    const cfg: Config = {
      ...selectedRecord.jsonConfig,
      pricing: {
        base_price_cents: basePriceCents,
        currency,
        rules,
      },
    };
    try {
      return new PricingEngine(cfg).compute(simFields, {});
    } catch {
      return { total_cents: 0, breakdown: [] };
    }
  }, [selectedRecord, basePriceCents, currency, rules, simFields]);

  const handleAddRule = (type: 'per_meter' | 'option_fixed' | 'formula') => {
    const firstField = selectedRecord?.jsonConfig?.fields?.[0]?.id || 'width';
    if (type === 'per_meter') {
      setRules((prev) => [...prev, { type: 'per_meter', field_id: firstField, rate_cents: 10000 }]);
    } else if (type === 'option_fixed') {
      setRules((prev) => [
        ...prev,
        { type: 'option_fixed', field_id: firstField, opt_value: 'glass', amount_cents: 50000 },
      ]);
    } else {
      setRules((prev) => [
        ...prev,
        {
          type: 'formula',
          label: 'Custom Formula',
          expression: { '*': [{ var: `fields.${firstField}` }, 10000] },
        },
      ]);
    }
  };

  const handleUpdateRule = (index: number, patch: any) => {
    setRules((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const handleSave = async () => {
    if (!activeOrg || !selectedRecord || !canEditPricing) return;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const updatedJson = {
        ...selectedRecord.jsonConfig,
        pricing: {
          base_price_cents: Math.round(basePriceCents),
          currency,
          rules,
        },
      };
      const { data } = await updateConfig(activeOrg.id, selectedRecord.id, {
        jsonConfig: updatedJson,
      });
      setConfigs((prev) => prev.map((c) => (c.id === data.id ? data : c)));
      setMessage('Pricing rules saved.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save pricing rules.');
    } finally {
      setSaving(false);
    }
  };

  const fmt = (cents: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);

  if (loading) {
    return <div className="p-4 sm:p-6 lg:p-8 text-sm text-neutral-500">Loading pricing engine...</div>;
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-neutral-900">
            Authoritative Pricing Engine
          </h1>
          <p className="text-sm text-neutral-500">
            Configure base price, per-unit rates, and option modifiers enforced server-side on quotes.
          </p>
        </div>
        {canEditPricing && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !selectedRecord}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-sm font-semibold disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Pricing Rules'}
          </button>
        )}
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-error-dark">
          {error}
        </div>
      )}

      {configs.length === 0 ? (
        <div className="bg-white p-8 rounded-xl border border-neutral-200 text-sm text-neutral-500">
          Create a configurator first to edit its pricing rules.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6 min-w-0">
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Configurator
                  </label>
                  <select
                    value={selectedConfigId}
                    onChange={(e) => {
                      const rec = configs.find((c) => c.id === e.target.value);
                      if (rec) selectConfig(rec);
                    }}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {configs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (v{c.version})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Base Price ({currency})
                  </label>
                  <CentsInput
                    cents={basePriceCents}
                    disabled={!canEditPricing}
                    onChangeCents={setBasePriceCents}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Currency
                  </label>
                  <select
                    value={currency}
                    disabled={!canEditPricing}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD ($)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading font-semibold text-neutral-900">Pricing Rules</h2>
                {canEditPricing && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddRule('per_meter')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-neutral-300 text-xs font-medium hover:bg-neutral-50"
                    >
                      <Plus className="w-3.5 h-3.5" /> Per Unit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddRule('option_fixed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-neutral-300 text-xs font-medium hover:bg-neutral-50"
                    >
                      <Plus className="w-3.5 h-3.5" /> Option Fixed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddRule('formula')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-neutral-300 text-xs font-medium hover:bg-neutral-50"
                    >
                      <Plus className="w-3.5 h-3.5" /> Formula
                    </button>
                  </div>
                )}
              </div>

              {rules.length === 0 ? (
                <p className="text-sm text-neutral-500">No rules added yet.</p>
              ) : (
                <div className="space-y-3">
                  {rules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-lg border border-neutral-200 bg-neutral-50 flex flex-wrap items-center gap-3"
                    >
                      <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded bg-neutral-200 text-neutral-700">
                        {rule.type}
                      </span>

                      {rule.type === 'per_meter' && (
                        <>
                          <select
                            value={rule.field_id}
                            disabled={!canEditPricing}
                            onChange={(e) => handleUpdateRule(idx, { field_id: e.target.value })}
                            className="border border-neutral-300 rounded px-2 py-1 text-sm bg-white w-full sm:w-auto max-w-full"
                          >
                            {(selectedRecord?.jsonConfig?.fields || []).map((f: any) => (
                              <option key={f.id} value={f.id}>
                                {f.label} ({f.id})
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1.5 text-sm">
                            <span>Rate ({currency}):</span>
                            <CentsInput
                              cents={rule.rate_cents}
                              disabled={!canEditPricing}
                              onChangeCents={(next) => handleUpdateRule(idx, { rate_cents: next })}
                              className="w-28 border border-neutral-300 rounded px-2 py-1 text-sm bg-white"
                            />
                          </div>
                        </>
                      )}

                      {rule.type === 'option_fixed' && (
                        <>
                          <select
                            value={rule.field_id}
                            disabled={!canEditPricing}
                            onChange={(e) => handleUpdateRule(idx, { field_id: e.target.value })}
                            className="border border-neutral-300 rounded px-2 py-1 text-sm bg-white w-full sm:w-auto max-w-full"
                          >
                            {(selectedRecord?.jsonConfig?.fields || []).map((f: any) => (
                              <option key={f.id} value={f.id}>
                                {f.label} ({f.id})
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            disabled={!canEditPricing}
                            placeholder="Option value"
                            value={String(rule.opt_value)}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const parsed =
                                raw === 'true' ? true : raw === 'false' ? false : raw;
                              handleUpdateRule(idx, { opt_value: parsed });
                            }}
                            className="w-full sm:w-36 border border-neutral-300 rounded px-2 py-1 text-sm bg-white"
                          />
                          <div className="flex items-center gap-1.5 text-sm">
                            <span>Amount ({currency}):</span>
                            <CentsInput
                              cents={rule.amount_cents}
                              disabled={!canEditPricing}
                              onChangeCents={(next) => handleUpdateRule(idx, { amount_cents: next })}
                              className="w-28 border border-neutral-300 rounded px-2 py-1 text-sm bg-white"
                            />
                          </div>
                        </>
                      )}

                      {rule.type === 'formula' && (
                        <>
                          <input
                            type="text"
                            disabled={!canEditPricing}
                            placeholder="Label"
                            value={rule.label || ''}
                            onChange={(e) => handleUpdateRule(idx, { label: e.target.value })}
                            className="w-full sm:w-36 border border-neutral-300 rounded px-2 py-1 text-sm bg-white"
                          />
                          <FormulaExpressionInput
                            expression={rule.expression}
                            disabled={!canEditPricing}
                            onCommit={(expression) => handleUpdateRule(idx, { expression })}
                          />
                        </>
                      )}

                      {canEditPricing && (
                        <button
                          type="button"
                          onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove pricing rule"
                          className="ml-auto p-2 text-neutral-400 hover:text-error"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Price Simulator */}
          <div className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200 space-y-5 h-fit min-w-0">
            <h2 className="font-heading font-semibold text-neutral-900">
              Live Quote Simulator
            </h2>
            <div className="space-y-3">
              {(selectedRecord?.jsonConfig?.fields || []).map((f: any) => (
                <div key={f.id}>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    {f.label}
                  </label>
                  {f.type === 'enum' ? (
                    <select
                      value={simFields[f.id] ?? f.default}
                      onChange={(e) =>
                        setSimFields((prev) => ({ ...prev, [f.id]: e.target.value }))
                      }
                      className="w-full border border-neutral-300 rounded px-2.5 py-1.5 text-sm bg-white"
                    >
                      {(f.options || []).map((opt: string) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'boolean' ? (
                    <input
                      type="checkbox"
                      checked={Boolean(simFields[f.id])}
                      onChange={(e) =>
                        setSimFields((prev) => ({ ...prev, [f.id]: e.target.checked }))
                      }
                    />
                  ) : f.type === 'scalar' || f.type === 'dimension' ? (
                    <input
                      type="number"
                      step={f.step || 0.1}
                      value={simFields[f.id] ?? f.default}
                      onChange={(e) =>
                        setSimFields((prev) => ({
                          ...prev,
                          [f.id]: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="w-full border border-neutral-300 rounded px-2.5 py-1.5 text-sm"
                    />
                  ) : (
                    <input
                      type="text"
                      value={simFields[f.id] ?? f.default}
                      onChange={(e) =>
                        setSimFields((prev) => ({ ...prev, [f.id]: e.target.value }))
                      }
                      className="w-full border border-neutral-300 rounded px-2.5 py-1.5 text-sm"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-neutral-200 pt-4 space-y-2">
              {simulatedPrice.breakdown.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-3 text-xs text-neutral-600">
                  <span className="min-w-0 break-words">{item.label}</span>
                  <span className="shrink-0 tabular-nums">{fmt(item.amount_cents)}</span>
                </div>
              ))}
              <div className="flex justify-between gap-3 font-bold text-base text-neutral-900 pt-2 border-t border-neutral-200">
                <span>Total</span>
                <span className="shrink-0 tabular-nums">{fmt(simulatedPrice.total_cents)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PricingSettingsPage;
