import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Armchair,
  Box,
  Building2,
  Car,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  DoorOpen,
  ExternalLink,
  Factory,
  FileText,
  Globe,
  Home,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Menu,
  Package,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getLicensingEmail, getPreviewOrigin } from '../api/apiClient';
import { TriadLogo } from '../components/TriadLogo';
import { LandingConfiguratorPreview } from '../components/LandingConfiguratorPreview';

type LicenseModelId = 'white-label' | 'enterprise' | 'buyout';

interface LicenseOption {
  id: LicenseModelId;
  title: string;
  badge: string;
  summary: string;
  idealFor: string;
}

const LICENSE_OPTIONS: LicenseOption[] = [
  {
    id: 'white-label',
    title: 'White-Label Commercial License',
    badge: 'Per Inquiry',
    summary:
      'Operate Triad under your own brand as a multi-tenant SaaS for your customers with full source access and unlimited tenants.',
    idealFor: 'SaaS founders, agencies & industry verticals',
  },
  {
    id: 'enterprise',
    title: 'Enterprise Private Deployment',
    badge: 'Per Inquiry',
    summary:
      'Deploy internally across multiple product lines or dealer networks with custom ERP/CRM integration and dedicated infrastructure.',
    idealFor: 'Manufacturers & multi-brand groups',
  },
  {
    id: 'buyout',
    title: 'Full Platform Buyout & IP Transfer',
    badge: 'Per Inquiry',
    summary:
      'Acquire full source ownership, Kubernetes & Docker infrastructure templates, and direct engineering handover.',
    idealFor: 'Strategic product teams & M&A buyers',
  },
];

const PRODUCT_VERTICALS = [
  {
    icon: Home,
    title: 'Architecture & Outdoor',
    desc: 'Pergolas, carports, modular sheds, fencing & garden studios.',
  },
  {
    icon: Armchair,
    title: 'Furniture & Interiors',
    desc: 'Modular sofas, kitchens, cabinetry, shelving & lighting.',
  },
  {
    icon: Factory,
    title: 'Industrial & Equipment',
    desc: 'Enclosures, machinery, conveyors & modular trade booths.',
  },
  {
    icon: DoorOpen,
    title: 'Doors, Windows & Glazing',
    desc: 'Parametric dimensions, hardware finishes & glass options.',
  },
  {
    icon: Car,
    title: 'Automotive & Mobility',
    desc: 'Trailers, camper builds, marine & custom racks.',
  },
  {
    icon: Package,
    title: 'Retail & Bespoke Goods',
    desc: 'Custom hardware, sports gear, displays & packaging.',
  },
];

const CAPABILITIES = [
  {
    icon: Box,
    title: 'Visual No-Code 3D Editor',
    desc: 'Browser-based @triad/editor-mvp studio where tenants upload GLB models and visually bind dimensions, colors, and modules.',
  },
  {
    icon: ShieldCheck,
    title: 'Server-Authoritative Pricing',
    desc: 'Shared JSONLogic evaluator delivers instant client estimates backed by tamper-proof server-side quote verification.',
  },
  {
    icon: Globe,
    title: 'Effortless Website Embed & Domains',
    desc: 'Go live via a single responsive iframe snippet or point a custom domain with automated DNS verification and TLS.',
  },
  {
    icon: FileText,
    title: 'Immutable Quotes, Leads & PDFs',
    desc: 'Every customer quote stores an immutable config snapshot, generates branded PDFs, and triggers CRM webhooks.',
  },
  {
    icon: Smartphone,
    title: 'Mobile AR & Async Asset Pipeline',
    desc: 'BullMQ/Redis worker cluster handles glTF optimization, thumbnail renders, iOS USDZ Quick Look, and Android AR.',
  },
  {
    icon: Lock,
    title: 'Enterprise Security & RBAC',
    desc: 'RS256 JWT rotation, TOTP MFA, scoped API keys, Owner/Admin/Editor/Billing roles, and Turnstile bot protection.',
  },
];

const ARCHITECTURE_MODULES = [
  {
    name: 'Admin Studio SPA',
    path: 'services/admin-ui',
    desc: 'Multi-tenant dashboard, visual 3D binding studio, pricing rule builder, domain DNS manager, and lead/quote pipeline.',
    tags: ['React 19', 'TypeScript', 'Three.js / R3F', 'Tailwind CSS'],
  },
  {
    name: 'Embedded Preview Runtime',
    path: 'services/preview-ui',
    desc: 'Lightweight customer-facing 3D configurator with iframe postMessage bridge, wizard/sidebar modes, and AR modal.',
    tags: ['React Three Fiber', 'WebGL', 'USDZ / WebXR', 'JSONLogic'],
  },
  {
    name: 'Multi-Tenant Core API',
    path: 'services/api',
    desc: 'Host-isolated REST API managing auth, organizations, asset signing, authoritative pricing, PDFs, and Stripe billing.',
    tags: ['NestJS', 'Prisma', 'PostgreSQL', 'RS256 JWT'],
  },
  {
    name: 'Worker & K8s Infrastructure',
    path: 'services/worker · infra/',
    desc: 'Headless queue workers for asset optimization and conversions, packaged with Docker Compose and Helm/K8s charts.',
    tags: ['Redis + BullMQ', 'S3 / MinIO', 'Docker', 'Helm / K8s'],
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'License & Brand the Entire SaaS',
    desc: 'Acquire a full platform license and launch Triad under your own domain, brand, and pricing model.',
  },
  {
    step: '02',
    title: 'Customers Build Any 3D Configurator Visually',
    desc: 'Your tenants upload .glb models and bind dimensions, colors, modules, and pricing in the no-code browser editor.',
  },
  {
    step: '03',
    title: 'Deploy Effortlessly to Any Website',
    desc: 'Customers publish to a custom domain or drop an embed snippet onto their website in minutes — no developers needed.',
  },
  {
    step: '04',
    title: 'Capture 3D/AR Quotes & Scale Your SaaS',
    desc: 'Shoppers configure in real time and download authoritative PDF quotes while you monetize unlimited tenants.',
  },
];

const DELIVERABLES = [
  'Full TypeScript Monorepo (Admin UI, Preview SPA, Core API, Worker, Shared Packages)',
  'Production Dockerfiles, Docker Compose & Helm / Kubernetes Deployment Charts',
  'Multi-Tenant Billing, Auth, MFA, RBAC & Custom Domain Verification Built-In',
  'Zero Per-Tenant Royalties — Monetize Unlimited Customers Under Your Brand',
  'Architecture Walkthrough, Deployment Guidance & Engineering Handover',
];

const SAMPLE_DSL_JSON = `{
  "meta": { "id": "pergola_v1", "name": "Bioclimatic Pergola" },
  "fields": [
    { "id": "width", "type": "dimension", "min": 2, "max": 8, "unit": "m" },
    { "id": "roofType", "type": "enum", "options": ["bioclimatic", "glass"] }
  ],
  "bindings": [
    {
      "fieldId": "width",
      "stages": [{ "name": "scale", "actions": [{ "type": "scaleByDimension" }] }]
    }
  ],
  "pricing": {
    "currency": "EUR",
    "base_price_cents": 420000,
    "rules": [{ "type": "per_unit", "fieldId": "width", "rate_cents": 38000 }]
  }
}`;

const HomePage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const previewUrl = `${getPreviewOrigin()}/?demo=true`;
  const licensingEmail = getLicensingEmail();

  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [company, setCompany] = useState('');
  const [selectedModel, setSelectedModel] = useState<LicenseModelId>('white-label');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submittedInquiry, setSubmittedInquiry] = useState<{
    fullName: string;
    workEmail: string;
    company: string;
    modelTitle: string;
    notes: string;
  } | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const selectedModelObj = useMemo(
    () => LICENSE_OPTIONS.find((m) => m.id === selectedModel) ?? LICENSE_OPTIONS[0],
    [selectedModel],
  );

  const buildInquiryBrief = (data: {
    fullName: string;
    workEmail: string;
    company: string;
    modelTitle: string;
    notes: string;
  }) => {
    return [
      'Triad Platform License Inquiry',
      '--------------------------------',
      `Name: ${data.fullName}`,
      `Work Email: ${data.workEmail}`,
      `Company / Organization: ${data.company}`,
      `Licensing Model: ${data.modelTitle}`,
      `Deployment Scope & Notes: ${data.notes || 'Not specified'}`,
    ].join('\n');
  };

  const mailtoHref = useMemo(() => {
    if (!submittedInquiry) {
      const subject = encodeURIComponent(`Triad Platform License Inquiry — ${selectedModelObj.title}`);
      return `mailto:${licensingEmail}?subject=${subject}`;
    }
    const subject = encodeURIComponent(
      `Triad License Inquiry: ${submittedInquiry.company} (${submittedInquiry.modelTitle})`,
    );
    const body = encodeURIComponent(buildInquiryBrief(submittedInquiry));
    return `mailto:${licensingEmail}?subject=${subject}&body=${body}`;
  }, [licensingEmail, selectedModelObj.title, submittedInquiry]);

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = fullName.trim();
    const trimmedEmail = workEmail.trim();
    const trimmedCompany = company.trim();

    if (!trimmedName || !trimmedEmail || !trimmedCompany) {
      setFormError('Please enter your name, work email, and company name.');
      return;
    }

    setSubmittedInquiry({
      fullName: trimmedName,
      workEmail: trimmedEmail,
      company: trimmedCompany,
      modelTitle: selectedModelObj.title,
      notes: notes.trim(),
    });
  };

  const handleCopyBrief = () => {
    if (!submittedInquiry) return;
    const text = buildInquiryBrief(submittedInquiry);
    navigator.clipboard?.writeText(text);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2400);
  };

  return (
    <div className="min-h-dvh bg-white text-slate-900 flex flex-col">
      {/* Sticky Frosted Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <Link to="/" aria-label="Triad Home" className="shrink-0">
            <TriadLogo size="md" surface="light" className="[&_img]:h-6 sm:[&_img]:h-8" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#platform" className="hover:text-primary transition-colors">
              Platform
            </a>
            <a href="#architecture" className="hover:text-primary transition-colors">
              Architecture
            </a>
            <a href="#workflow" className="hover:text-primary transition-colors">
              Workflow
            </a>
            <a href="#license-inquiry" className="hover:text-primary transition-colors">
              Licensing
            </a>
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-primary transition-colors"
            >
              Live Demo
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="hidden sm:inline-flex text-sm font-medium text-slate-700 hover:text-primary px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
                >
                  Open Studio
                </Link>
                <a
                  href="#license-inquiry"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
                >
                  License Inquiry
                </a>
              </>
            ) : (
              <>
                <Link
                  to="/sign-in"
                  className="hidden sm:inline-flex text-sm font-medium text-slate-700 hover:text-primary px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
                >
                  Sign In
                </Link>
                <a
                  href="#license-inquiry"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
                >
                  Request License
                </a>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center p-2 -mr-1 rounded-lg text-slate-700 hover:bg-slate-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200/80 bg-white px-4 py-3 space-y-1">
            <a
              href="#platform"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-primary"
            >
              Platform
            </a>
            <a
              href="#architecture"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-primary"
            >
              Architecture
            </a>
            <a
              href="#workflow"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-primary"
            >
              Workflow
            </a>
            <a
              href="#license-inquiry"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-primary"
            >
              Licensing
            </a>
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-primary"
            >
              <span>Live Demo</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <div className="pt-2 border-t border-slate-100 sm:hidden">
              {isAuthenticated ? (
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-primary hover:bg-sky-50"
                >
                  Open Studio
                </Link>
              ) : (
                <Link
                  to="/sign-in"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-primary hover:bg-sky-50"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-sky-50/40 to-white bg-arch-grid border-b border-slate-200/70">
          {/* Subtle Ambient Glows */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-secondary/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-20 right-0 w-[28rem] h-[28rem] rounded-full bg-primary/10 blur-3xl"
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6 sm:space-y-7 min-w-0">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl sm:rounded-full text-xs font-semibold bg-sky-50 text-primary-dark border border-sky-200 shadow-xs">
                <KeyRound className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Turnkey 3D Configurator SaaS · Full Platform License Sold Per Inquiry</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[3.4rem] font-heading font-bold tracking-tight text-slate-950 leading-[1.1]">
                License a turnkey SaaS where customers{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00A8E8] via-[#007BFF] to-[#004B9A]">
                  create &amp; deploy any 3D configurator
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Triad is a complete multi-tenant SaaS platform licensed as a whole per inquiry —
                enabling your customers to visually build interactive 3D configurators for{' '}
                <strong className="font-semibold text-slate-900">any product</strong> in our no-code
                editor and deploy them effortlessly onto their websites via a{' '}
                <strong className="font-semibold text-slate-900">
                  1-line embed or custom domain
                </strong>
                .
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
                <a
                  href="#license-inquiry"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-sm shadow-glow transition-all"
                >
                  Inquire About Licensing
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-sm shadow-xs transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-primary" />
                  Try Live 3D Pergola Demo
                </a>
              </div>

              {/* Technical Proof Strip */}
              <div className="pt-4 border-t border-slate-200/80 grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-medium text-slate-600">
                {[
                  'Visual No-Code 3D Editor',
                  'Any Product or Industry',
                  'Effortless Website Embed',
                  'Ready-to-Sell Multi-Tenant SaaS',
                ].map((item) => (
                  <div key={item} className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 min-w-0">
              <LandingConfiguratorPreview />
            </div>
          </div>
        </section>

        {/* Platform Capabilities Section */}
        <section id="platform" className="py-14 sm:py-20 lg:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10 sm:space-y-14">
            <div className="max-w-3xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                One Visual Editor. Any 3D Product.
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-heading font-bold text-slate-950">
                Empower your customers to create all types of 3D configurators &amp; deploy them effortlessly
              </h2>
              <p className="mt-4 text-base text-slate-600 leading-relaxed">
                Whether your SaaS serves outdoor living brands, modular furniture makers, or
                industrial manufacturers, customers upload their own 3D models, wire rules visually
                without code, and go live on their website in minutes.
              </p>
            </div>

            {/* Product Verticals Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {PRODUCT_VERTICALS.map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="p-5 rounded-2xl bg-sky-50/40 border border-sky-100 flex items-start gap-4"
                >
                  <div className="w-10 h-10 rounded-xl bg-white border border-sky-200/80 flex items-center justify-center shrink-0 shadow-xs">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-heading font-semibold text-sm text-slate-900">{title}</h3>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Effortless Website Deployment Banner */}
            <div className="rounded-2xl bg-slate-950 text-white p-5 sm:p-8 border border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 space-y-2 min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary-light">
                  Effortless Website Deployment
                </span>
                <h3 className="font-heading font-bold text-xl sm:text-2xl text-white">
                  Live on any customer website in two ways
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Once a customer finishes configuring in the studio, publishing takes one click —
                  ready for Shopify, Webflow, WordPress, or custom storefronts.
                </p>
              </div>
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                <div className="p-4 sm:p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2 min-w-0">
                  <div className="text-xs font-semibold text-secondary-light">
                    1-Line Website Embed
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Drop a responsive iframe into any storefront page with automatic resize and{' '}
                    <code className="text-sky-300">postMessage</code> price &amp; quote events.
                  </p>
                  <pre className="mt-2 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-sky-200 overflow-x-auto scrollbar-dark">
                    <code>{`<iframe src="https://config.brand.com/?embed=true" />`}</code>
                  </pre>
                </div>
                <div className="p-4 sm:p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2 min-w-0">
                  <div className="text-xs font-semibold text-secondary-light">
                    Instant Custom Domains
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Point a CNAME/TXT record (<code className="text-sky-300 break-all">configure.brand.com</code>)
                    for automated DNS verification, host-isolated tenant routing, and automatic TLS.
                  </p>
                </div>
              </div>
            </div>

            {/* Core SaaS Capabilities */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="group p-6 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/90 hover:border-primary/40 hover:shadow-md transition-all"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary/10 to-secondary/15 border border-primary/20 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="font-heading font-semibold text-lg text-slate-900">{title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Full-Stack Architecture Showcase (Dark Contrast Band) */}
        <section id="architecture" className="py-14 sm:py-20 lg:py-24 bg-slate-950 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-7 space-y-8 min-w-0">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-secondary-light">
                  <Cpu className="w-3.5 h-3.5" />
                  Full-Stack Monorepo Architecture
                </span>
                <h2 className="mt-2 text-3xl sm:text-4xl font-heading font-bold text-white">
                  Cleanly modularized TypeScript services ready to deploy anywhere
                </h2>
                <p className="mt-3 text-slate-300 text-base leading-relaxed">
                  Licensees receive a complete, maintainable PNPM workspace separating the studio
                  editor, customer preview SPA, NestJS API, background worker, and shared DSL
                  validator packages.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {ARCHITECTURE_MODULES.map((mod) => (
                  <div
                    key={mod.name}
                    className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3"
                  >
                    <div>
                      <div className="text-[11px] font-mono text-secondary-light">{mod.path}</div>
                      <h3 className="font-heading font-semibold text-base text-white mt-0.5">
                        {mod.name}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{mod.desc}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {mod.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] font-medium text-slate-300 border border-slate-700/80"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 min-w-0">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl">
                <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
                    <Code2 className="w-4 h-4 text-secondary-light shrink-0" />
                    pergola_v1.json
                  </div>
                  <span className="text-[11px] font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    Safe JSON DSL · Zero eval()
                  </span>
                </div>
                <pre className="p-4 sm:p-5 text-xs font-mono text-sky-100/90 overflow-x-auto scrollbar-dark leading-relaxed">
                  <code>{SAMPLE_DSL_JSON}</code>
                </pre>
                <div className="px-4 sm:px-5 py-3.5 bg-slate-950/70 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Validated identically on client &amp; NestJS server</span>
                  <span className="text-secondary-light font-mono">@triad/config</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* End-to-End Workflow Section */}
        <section id="workflow" className="py-14 sm:py-20 lg:py-24 bg-slate-50 border-y border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                From License To Live Storefronts
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-heading font-bold text-slate-950">
                How your organization runs on Triad
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-sky-50 text-primary-dark font-mono text-xs font-bold border border-sky-200">
                      STEP {item.step}
                    </div>
                    <h3 className="mt-4 font-heading font-semibold text-base text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Platform Licensing Section — Sold Per Inquiry (Replaces SaaS Pricing) */}
        <section id="license-inquiry" className="py-14 sm:py-20 lg:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-primary-dark border border-sky-200">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                Commercial Licensing · Sold Per Inquiry
              </span>
              <h2 className="mt-4 text-3xl sm:text-4xl font-heading font-bold text-slate-950">
                License the Entire Triad SaaS Platform
              </h2>
              <p className="mt-3 text-base text-slate-600 leading-relaxed">
                Instead of per-seat SaaS subscriptions, you are licensing the{' '}
                <strong className="font-semibold text-slate-900">complete SaaS product</strong> —
                the visual 3D editor, multi-tenant admin portal, embeddable 3D/AR configurator
                runtime, and full API/worker stack. Commercial terms are quoted directly per inquiry.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              {/* Left: 3 Engagement Options + Deliverables */}
              <div className="lg:col-span-6 space-y-6">
                <div className="space-y-4">
                  {LICENSE_OPTIONS.map((option) => {
                    const isSelected = option.id === selectedModel;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setSelectedModel(option.id)}
                        className={`w-full text-left p-5 rounded-2xl border transition-all ${
                          isSelected
                            ? 'bg-sky-50/70 border-primary ring-2 ring-primary/15 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-heading font-semibold text-base text-slate-900">
                            {option.title}
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-900 text-white">
                            {option.badge}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                          {option.summary}
                        </p>
                        <div className="mt-3 text-xs font-medium text-primary-dark">
                          Ideal for: {option.idealFor}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Included Deliverables */}
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700">
                    <Layers className="w-4 h-4 text-primary" />
                    Included in Every Platform License
                  </div>
                  <ul className="space-y-2.5">
                    {DELIVERABLES.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Right: Platform License Inquiry Form */}
              <div className="lg:col-span-6 min-w-0">
                <div className="p-5 sm:p-8 rounded-2xl bg-white border border-slate-200 shadow-xl shadow-slate-900/5">
                  <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100">
                    <div>
                      <TriadLogo size="sm" surface="light" />
                      <h3 className="mt-3 font-heading font-bold text-xl text-slate-950">
                        Request Platform License Terms
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Tell us how you plan to deploy or commercialize Triad.
                      </p>
                    </div>
                  </div>

                  {submittedInquiry ? (
                    <div className="pt-6 space-y-5" data-testid="license-inquiry-confirmation">
                      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
                        <div className="text-sm text-emerald-950">
                          <div className="font-semibold">License inquiry brief prepared</div>
                          <p className="mt-1 text-emerald-800">
                            Send this brief directly via your email client or copy it to share with
                            our licensing team at{' '}
                            <span className="font-semibold">{licensingEmail}</span>.
                          </p>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 whitespace-pre-wrap break-words overflow-x-auto">
                        {buildInquiryBrief(submittedInquiry)}
                      </div>

                      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                        <a
                          href={mailtoHref}
                          className="w-full sm:w-auto sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-semibold shadow-sm transition-colors"
                        >
                          <Mail className="w-4 h-4" />
                          Send via Email Client
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyBrief}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors"
                        >
                          {copiedBrief ? (
                            <Check className="w-4 h-4 text-success" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          {copiedBrief ? 'Copied' : 'Copy Inquiry Brief'}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSubmittedInquiry(null)}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Submit Another Inquiry
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleInquirySubmit} className="pt-6 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="inquiry-name"
                            className="block text-xs font-semibold text-slate-700 mb-1.5"
                          >
                            Full Name *
                          </label>
                          <input
                            id="inquiry-name"
                            type="text"
                            required
                            placeholder="Alex Mercer"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="inquiry-email"
                            className="block text-xs font-semibold text-slate-700 mb-1.5"
                          >
                            Work Email *
                          </label>
                          <input
                            id="inquiry-email"
                            type="email"
                            required
                            placeholder="alex@company.com"
                            value={workEmail}
                            onChange={(e) => setWorkEmail(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="inquiry-company"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Company / Organization *
                        </label>
                        <input
                          id="inquiry-company"
                          type="text"
                          required
                          placeholder="Acme Architectural Systems"
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="inquiry-model"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Licensing Model
                        </label>
                        <select
                          id="inquiry-model"
                          value={selectedModel}
                          onChange={(e) => setSelectedModel(e.target.value as LicenseModelId)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                        >
                          {LICENSE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.title} (Per Inquiry)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="inquiry-notes"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Deployment Scope &amp; Notes
                        </label>
                        <textarea
                          id="inquiry-notes"
                          rows={3}
                          placeholder="Share target launch timeline, expected tenants or product lines, and hosting preferences..."
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                        />
                      </div>

                      {formError && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-error-dark">
                          {formError}
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-sm shadow-glow transition-colors"
                      >
                        <Send className="w-4 h-4" />
                        Prepare License Inquiry
                      </button>

                      <p className="text-center text-xs text-slate-500 pt-1">
                        Or email us directly at{' '}
                        <a
                          href={`mailto:${licensingEmail}?subject=${encodeURIComponent('Triad Platform License Inquiry')}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {licensingEmail}
                        </a>
                      </p>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-3 max-w-sm">
            <TriadLogo size="sm" surface="dark" />
            <p className="text-xs text-slate-400 leading-relaxed">
              Multi-tenant 3D product configurator SaaS with visual bindings, authoritative
              JSONLogic pricing, custom domains, and automated PDF quoting. Licensed per inquiry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-medium text-slate-300">
            <a href="#platform" className="hover:text-white transition-colors">
              Platform
            </a>
            <a href="#architecture" className="hover:text-white transition-colors">
              Architecture
            </a>
            <a href="#workflow" className="hover:text-white transition-colors">
              Workflow
            </a>
            <a href="#license-inquiry" className="hover:text-white transition-colors">
              Licensing
            </a>
            <a href={previewUrl} target="_blank" rel="noreferrer" className="hover:text-white">
              Live Demo
            </a>
            <Link to="/sign-in" className="hover:text-white transition-colors">
              Studio Sign In
            </Link>
            <a
              href={`mailto:${licensingEmail}`}
              className="text-secondary-light hover:underline break-all"
            >
              {licensingEmail}
            </a>
          </div>
        </div>
        <div className="border-t border-slate-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} Triad. All rights reserved.</span>
            <span>Full Commercial Platform License · Sold Per Inquiry</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
