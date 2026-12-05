export type SupportedLocale = 'en' | 'de' | 'fr' | 'es';

const DICTIONARIES: Record<SupportedLocale, Record<string, string>> = {
  en: {
    estimatedPrice: 'Estimated Price',
    details: 'Details',
    generateQuote: 'Generate a Quote',
    addToCart: 'Add to Cart',
    addedToCart: 'Added to Cart',
    shareConfig: 'Share',
    linkCopied: 'Link Copied',
    viewInAr: 'View in AR',
    wizardMode: 'Wizard Mode',
    allControls: 'All Controls',
    previous: 'Previous',
    nextStep: 'Next Step',
    loadingModel: 'Loading 3D model...',
    loadingConfigurator: 'Loading 3D Configurator...',
    enabled: 'Enabled',
    disabled: 'Disabled',
    sku: 'SKU',
    qty: 'Qty',
  },
  de: {
    estimatedPrice: 'Geschätzter Preis',
    details: 'Details',
    generateQuote: 'Angebot anfordern',
    addToCart: 'In den Warenkorb',
    addedToCart: 'Hinzugefügt',
    shareConfig: 'Teilen',
    linkCopied: 'Link kopiert',
    viewInAr: 'In AR ansehen',
    wizardMode: 'Assistent',
    allControls: 'Alle Optionen',
    previous: 'Zurück',
    nextStep: 'Weiter',
    loadingModel: '3D-Modell wird geladen...',
    loadingConfigurator: '3D-Konfigurator wird geladen...',
    enabled: 'Aktiviert',
    disabled: 'Deaktiviert',
    sku: 'SKU',
    qty: 'Menge',
  },
  fr: {
    estimatedPrice: 'Prix estimé',
    details: 'Détails',
    generateQuote: 'Demander un devis',
    addToCart: 'Ajouter au panier',
    addedToCart: 'Ajouté au panier',
    shareConfig: 'Partager',
    linkCopied: 'Lien copié',
    viewInAr: 'Voir en AR',
    wizardMode: 'Mode guidé',
    allControls: 'Tous les contrôles',
    previous: 'Précédent',
    nextStep: 'Suivant',
    loadingModel: 'Chargement du modèle 3D...',
    loadingConfigurator: 'Chargement du configurateur 3D...',
    enabled: 'Activé',
    disabled: 'Désactivé',
    sku: 'SKU',
    qty: 'Qté',
  },
  es: {
    estimatedPrice: 'Precio estimado',
    details: 'Detalles',
    generateQuote: 'Solicitar presupuesto',
    addToCart: 'Añadir al carrito',
    addedToCart: 'Añadido al carrito',
    shareConfig: 'Compartir',
    linkCopied: 'Enlace copiado',
    viewInAr: 'Ver en AR',
    wizardMode: 'Modo guiado',
    allControls: 'Todos los controles',
    previous: 'Anterior',
    nextStep: 'Siguiente',
    loadingModel: 'Cargando modelo 3D...',
    loadingConfigurator: 'Cargando configurador 3D...',
    enabled: 'Activado',
    disabled: 'Desactivado',
    sku: 'SKU',
    qty: 'Cant.',
  },
};

export function resolveLocale(raw?: string | null): SupportedLocale {
  const code = (raw || '').trim().toLowerCase().slice(0, 2);
  if (code === 'de' || code === 'fr' || code === 'es') return code;
  return 'en';
}

export function getTranslator(locale: SupportedLocale): (key: string) => string {
  const dict = DICTIONARIES[locale] || DICTIONARIES.en;
  return (key: string) => dict[key] ?? DICTIONARIES.en[key] ?? key;
}

export function getIntlLocale(locale: SupportedLocale): string {
  switch (locale) {
    case 'de':
      return 'de-DE';
    case 'fr':
      return 'fr-FR';
    case 'es':
      return 'es-ES';
    default:
      return 'en-US';
  }
}
