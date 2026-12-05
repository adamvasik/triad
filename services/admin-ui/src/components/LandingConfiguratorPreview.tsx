import React, { useMemo, useState } from 'react';
import { ExternalLink, ShieldCheck, Sliders, Sparkles } from 'lucide-react';
import { getPreviewOrigin } from '../api/apiClient';

type RoofType = 'bioclimatic' | 'glass' | 'textile';

interface ColorOption {
  id: string;
  label: string;
  hex: string;
  edgeHex: string;
}

const FRAME_COLORS: ColorOption[] = [
  { id: 'anthracite', label: 'Anthracite', hex: '#2B303A', edgeHex: '#181B22' },
  { id: 'matte-black', label: 'Matte Black', hex: '#16191D', edgeHex: '#090B0E' },
  { id: 'pure-white', label: 'Pure White', hex: '#E5E7EB', edgeHex: '#94A3B8' },
  { id: 'warm-bronze', label: 'Warm Bronze', hex: '#5C4B3B', edgeHex: '#3B2F24' },
];

const ROOF_OPTIONS: Array<{ id: RoofType; label: string; surchargeEur: number }> = [
  { id: 'bioclimatic', label: 'Bioclimatic', surchargeEur: 950 },
  { id: 'glass', label: 'Glass', surchargeEur: 1350 },
  { id: 'textile', label: 'Textile', surchargeEur: 450 },
];

const BASE_PRICE_EUR = 4200;
const WIDTH_RATE_EUR = 380;
const DEPTH_RATE_EUR = 320;
const GLASS_WALLS_EUR = 1450;

export const LandingConfiguratorPreview: React.FC = () => {
  const [width, setWidth] = useState<number>(4.5);
  const [depth, setDepth] = useState<number>(3.5);
  const [frameColorId, setFrameColorId] = useState<string>('anthracite');
  const [roofType, setRoofType] = useState<RoofType>('bioclimatic');
  const [glassWalls, setGlassWalls] = useState<boolean>(false);

  const selectedColor =
    FRAME_COLORS.find((c) => c.id === frameColorId) ?? FRAME_COLORS[0];
  const selectedRoof =
    ROOF_OPTIONS.find((r) => r.id === roofType) ?? ROOF_OPTIONS[0];

  const pricing = useMemo(() => {
    const widthCost = Math.round(width * WIDTH_RATE_EUR);
    const depthCost = Math.round(depth * DEPTH_RATE_EUR);
    const roofCost = selectedRoof.surchargeEur;
    const wallsCost = glassWalls ? GLASS_WALLS_EUR : 0;
    const total = BASE_PRICE_EUR + widthCost + depthCost + roofCost + wallsCost;
    return {
      total,
      breakdown: [
        { label: 'Base frame', amount: BASE_PRICE_EUR },
        { label: `Width (${width.toFixed(1)}m)`, amount: widthCost },
        { label: `Depth (${depth.toFixed(1)}m)`, amount: depthCost },
        { label: `${selectedRoof.label} roof`, amount: roofCost },
        ...(glassWalls ? [{ label: 'Glass walls', amount: wallsCost }] : []),
      ],
    };
  }, [width, depth, selectedRoof, glassWalls]);

  // Isometric projection helper for crisp reactive architectural preview
  const iso = useMemo(() => {
    const height = 2.6;
    const scale = 25;
    const originX = 225;
    const originY = 175;
    const cos = 0.866;
    const sin = 0.44;

    const project = (x: number, y: number, z: number): [number, number] => {
      const cx = x - width / 2;
      const cz = z - depth / 2;
      const px = originX + (cx - cz) * cos * scale;
      const py = originY + (cx + cz) * sin * scale - y * scale;
      return [Number(px.toFixed(1)), Number(py.toFixed(1))];
    };

    const p000 = project(0, 0, 0);
    const pW00 = project(width, 0, 0);
    const p00D = project(0, 0, depth);
    const pW0D = project(width, 0, depth);

    const p0H0 = project(0, height, 0);
    const pWH0 = project(width, height, 0);
    const p0HD = project(0, height, depth);
    const pWHD = project(width, height, depth);

    const roofPoly = `${p0H0.join(',')} ${pWH0.join(',')} ${pWHD.join(',')} ${p0HD.join(',')}`;
    const shadowPoly = `${p000.join(',')} ${pW00.join(',')} ${pW0D.join(',')} ${p00D.join(',')}`;

    // Front-left glass wall (x: 0..width, z: depth) & front-right glass wall (x: width, z: 0..depth)
    const wallLeftPoly = `${p00D.join(',')} ${pW0D.join(',')} ${pWHD.join(',')} ${p0HD.join(',')}`;
    const wallRightPoly = `${pW00.join(',')} ${pW0D.join(',')} ${pWHD.join(',')} ${pWH0.join(',')}`;

    // Louvers along width axis
    const slatCount = Math.max(5, Math.round(width * 2));
    const slats = Array.from({ length: slatCount - 1 }, (_, i) => {
      const t = (i + 1) / slatCount;
      const sx = width * t;
      return {
        a: project(sx, height + 0.02, 0.08),
        b: project(sx, height + 0.02, depth - 0.08),
      };
    });

    // Cross ribs for textile / glass
    const ribCount = Math.max(3, Math.round(depth * 1.4));
    const ribs = Array.from({ length: ribCount - 1 }, (_, i) => {
      const t = (i + 1) / ribCount;
      const sz = depth * t;
      return {
        a: project(0.08, height + 0.02, sz),
        b: project(width - 0.08, height + 0.02, sz),
      };
    });

    // Dimension callout offsets below floor edges
    const dimWStart = project(0, -0.35, depth + 0.45);
    const dimWEnd = project(width, -0.35, depth + 0.45);
    const dimWMid: [number, number] = [
      (dimWStart[0] + dimWEnd[0]) / 2,
      (dimWStart[1] + dimWEnd[1]) / 2 + 12,
    ];

    const dimDStart = project(width + 0.45, -0.35, 0);
    const dimDEnd = project(width + 0.45, -0.35, depth);
    const dimDMid: [number, number] = [
      (dimDStart[0] + dimDEnd[0]) / 2 + 14,
      (dimDStart[1] + dimDEnd[1]) / 2 + 10,
    ];

    return {
      p000,
      pW00,
      p00D,
      pW0D,
      p0H0,
      pWH0,
      p0HD,
      pWHD,
      roofPoly,
      shadowPoly,
      wallLeftPoly,
      wallRightPoly,
      slats,
      ribs,
      dimWStart,
      dimWEnd,
      dimWMid,
      dimDStart,
      dimDEnd,
      dimDMid,
    };
  }, [width, depth]);

  const formatEur = (amount: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xl shadow-slate-900/10 overflow-hidden">
      {/* Top Studio Bar */}
      <div className="px-4 py-3 bg-slate-950 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            Example Configurator · Built in Triad Editor
          </span>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 shrink-0">
          <ShieldCheck className="w-3 h-3 shrink-0" />
          JSONLogic Verified
        </span>
      </div>

      {/* Isometric 3D Architectural Viewport */}
      <div className="relative bg-gradient-to-b from-slate-50 via-sky-50/40 to-slate-100/70 border-b border-slate-200 px-3 sm:px-4 pt-3 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500 font-mono mb-1">
          <span>MODEL: PERGOLA_V1.GLB</span>
          <span>
            {width.toFixed(1)}m × {depth.toFixed(1)}m · {selectedColor.label}
          </span>
        </div>

        <svg
          viewBox="0 0 450 245"
          className="w-full aspect-[450/245] h-auto max-h-56 select-none"
          role="img"
          aria-label={`Interactive pergola preview ${width.toFixed(1)}m by ${depth.toFixed(1)}m`}
        >
          <defs>
            <linearGradient id="triad-glass-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.32" />
              <stop offset="50%" stopColor="#E0F2FE" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.24" />
            </linearGradient>
            <linearGradient id="triad-textile-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="50%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
          </defs>

          {/* Ground Patio Shadow */}
          <polygon
            points={iso.shadowPoly}
            fill="#0F172A"
            fillOpacity="0.08"
            stroke="#94A3B8"
            strokeOpacity="0.35"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {/* Back Pillars (drawn behind roof & glass) */}
          <line
            x1={iso.p000[0]}
            y1={iso.p000[1]}
            x2={iso.p0H0[0]}
            y2={iso.p0H0[1]}
            stroke={selectedColor.edgeHex}
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <line
            x1={iso.p000[0]}
            y1={iso.p000[1]}
            x2={iso.p0H0[0]}
            y2={iso.p0H0[1]}
            stroke={selectedColor.hex}
            strokeWidth="4.5"
            strokeLinecap="round"
          />

          {/* Back-left & Back-right Pillars */}
          {[
            [iso.pW00, iso.pWH0],
            [iso.p00D, iso.p0HD],
          ].map(([bot, top], idx) => (
            <g key={idx}>
              <line
                x1={bot[0]}
                y1={bot[1]}
                x2={top[0]}
                y2={top[1]}
                stroke={selectedColor.edgeHex}
                strokeWidth="7"
                strokeLinecap="round"
              />
              <line
                x1={bot[0]}
                y1={bot[1]}
                x2={top[0]}
                y2={top[1]}
                stroke={selectedColor.hex}
                strokeWidth="5"
                strokeLinecap="round"
              />
            </g>
          ))}

          {/* Optional Glass Side Walls */}
          {glassWalls && (
            <g>
              <polygon
                points={iso.wallLeftPoly}
                fill="url(#triad-glass-grad)"
                stroke="#0284C7"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
              <polygon
                points={iso.wallRightPoly}
                fill="url(#triad-glass-grad)"
                stroke="#0284C7"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
            </g>
          )}

          {/* Roof Surface */}
          {roofType === 'bioclimatic' && (
            <g>
              <polygon
                points={iso.roofPoly}
                fill={selectedColor.hex}
                fillOpacity="0.22"
                stroke={selectedColor.edgeHex}
                strokeWidth="1.5"
              />
              {iso.slats.map((slat, i) => (
                <line
                  key={i}
                  x1={slat.a[0]}
                  y1={slat.a[1]}
                  x2={slat.b[0]}
                  y2={slat.b[1]}
                  stroke={selectedColor.hex}
                  strokeWidth="2.4"
                  strokeOpacity="0.9"
                />
              ))}
            </g>
          )}

          {roofType === 'glass' && (
            <g>
              <polygon
                points={iso.roofPoly}
                fill="url(#triad-glass-grad)"
                stroke="#0EA5E9"
                strokeOpacity="0.65"
                strokeWidth="1.5"
              />
              {iso.ribs.map((rib, i) => (
                <line
                  key={i}
                  x1={rib.a[0]}
                  y1={rib.a[1]}
                  x2={rib.b[0]}
                  y2={rib.b[1]}
                  stroke="#0284C7"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
              ))}
            </g>
          )}

          {roofType === 'textile' && (
            <g>
              <polygon
                points={iso.roofPoly}
                fill="url(#triad-textile-grad)"
                fillOpacity="0.94"
                stroke="#94A3B8"
                strokeWidth="1.5"
              />
              {iso.ribs.map((rib, i) => (
                <line
                  key={i}
                  x1={rib.a[0]}
                  y1={rib.a[1]}
                  x2={rib.b[0]}
                  y2={rib.b[1]}
                  stroke="#94A3B8"
                  strokeOpacity="0.65"
                  strokeWidth="1.3"
                />
              ))}
            </g>
          )}

          {/* Perimeter Top Beams */}
          {[
            [iso.p0H0, iso.pWH0],
            [iso.pWH0, iso.pWHD],
            [iso.pWHD, iso.p0HD],
            [iso.p0HD, iso.p0H0],
          ].map(([a, b], idx) => (
            <g key={idx}>
              <line
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke={selectedColor.edgeHex}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <line
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke={selectedColor.hex}
                strokeWidth="5.2"
                strokeLinecap="round"
              />
            </g>
          ))}

          {/* Front-most Pillar */}
          <line
            x1={iso.pW0D[0]}
            y1={iso.pW0D[1]}
            x2={iso.pWHD[0]}
            y2={iso.pWHD[1]}
            stroke={selectedColor.edgeHex}
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <line
            x1={iso.pW0D[0]}
            y1={iso.pW0D[1]}
            x2={iso.pWHD[0]}
            y2={iso.pWHD[1]}
            stroke={selectedColor.hex}
            strokeWidth="5.2"
            strokeLinecap="round"
          />

          {/* Dimension Callout Lines */}
          <g className="text-[10px] font-mono" fill="#0369A1" stroke="#007BFF" strokeWidth="1.1">
            <line
              x1={iso.dimWStart[0]}
              y1={iso.dimWStart[1]}
              x2={iso.dimWEnd[0]}
              y2={iso.dimWEnd[1]}
              strokeDasharray="3 2"
            />
            <text
              x={iso.dimWMid[0]}
              y={iso.dimWMid[1]}
              stroke="none"
              textAnchor="middle"
              fontWeight="600"
            >
              W {width.toFixed(1)}m
            </text>

            <line
              x1={iso.dimDStart[0]}
              y1={iso.dimDStart[1]}
              x2={iso.dimDEnd[0]}
              y2={iso.dimDEnd[1]}
              strokeDasharray="3 2"
            />
            <text
              x={iso.dimDMid[0]}
              y={iso.dimDMid[1]}
              stroke="none"
              textAnchor="start"
              fontWeight="600"
            >
              D {depth.toFixed(1)}m
            </text>
          </g>
        </svg>
      </div>

      {/* Controls */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Dimensions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
              <label htmlFor="preview-width">Width</label>
              <span className="font-mono text-primary-dark font-semibold">{width.toFixed(1)}m</span>
            </div>
            <input
              id="preview-width"
              type="range"
              min={3}
              max={7}
              step={0.5}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
              <label htmlFor="preview-depth">Depth</label>
              <span className="font-mono text-primary-dark font-semibold">{depth.toFixed(1)}m</span>
            </div>
            <input
              id="preview-depth"
              type="range"
              min={2.5}
              max={5.5}
              step={0.5}
              value={depth}
              onChange={(e) => setDepth(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>
        </div>

        {/* Frame Finish & Roof Type */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <div className="text-xs font-medium text-slate-700 mb-2">Frame Finish</div>
            <div className="flex flex-wrap items-center gap-2">
              {FRAME_COLORS.map((c) => {
                const active = c.id === frameColorId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={c.label}
                    title={c.label}
                    onClick={() => setFrameColorId(c.id)}
                    className={`w-7 h-7 rounded-full border transition-transform shrink-0 ${
                      active
                        ? 'ring-2 ring-primary ring-offset-2 scale-105 border-slate-400'
                        : 'border-slate-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                );
              })}
              <span className="text-xs text-slate-500 ml-1 truncate">{selectedColor.label}</span>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 mb-2">Roof System</div>
            <div className="grid grid-cols-3 gap-1.5">
              {ROOF_OPTIONS.map((opt) => {
                const active = opt.id === roofType;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRoofType(opt.id)}
                    className={`px-1.5 sm:px-2 py-2 rounded-lg text-[11px] sm:text-xs font-medium border transition-colors truncate ${
                      active
                        ? 'bg-primary text-white border-primary shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Side Glass Walls Toggle + Live Price */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={glassWalls}
            onClick={() => setGlassWalls((v) => !v)}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
              glassWalls
                ? 'bg-sky-50 border-primary/40 text-primary-dark'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                glassWalls ? 'bg-primary' : 'bg-slate-300'
              }`}
            />
            <span>Sliding Glass Walls (+{formatEur(GLASS_WALLS_EUR)})</span>
          </button>

          <div className="ml-auto text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Estimated Quote
            </div>
            <div
              data-testid="landing-preview-price"
              className="text-2xl font-heading font-bold text-slate-900"
            >
              {formatEur(pricing.total)}
            </div>
          </div>
        </div>

        {/* Itemized Breakdown Pills */}
        <div className="flex flex-wrap gap-1.5">
          {pricing.breakdown.map((item) => (
            <span
              key={item.label}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] text-slate-600"
            >
              <span>{item.label}:</span>
              <span className="font-semibold text-slate-800">{formatEur(item.amount)}</span>
            </span>
          ))}
        </div>

        {/* Full WebGL Launch Link */}
        <a
          href={`${getPreviewOrigin()}/?demo=true`}
          target="_blank"
          rel="noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-secondary-light" />
          Launch Full WebGL 3D Demo
          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
        </a>
      </div>
    </div>
  );
};

export default LandingConfiguratorPreview;
