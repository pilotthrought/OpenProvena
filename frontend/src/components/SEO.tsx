// Composant SEO pour OpenProvena
// Gère les meta tags, les URLs canoniques, les alternates hreflang et le schema.org

import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useLanguage } from '@/contexts/LanguageContext';
import type { Locale } from '@/types';

const SITE_URL = 'https://openprovena.org';

// Next.js sert la locale par défaut sans préfixe (/explorer) et les autres
// avec préfixe (/en/explorer). Toute URL construite doit suivre cette règle,
// sinon elle pointe vers une page inexistante (/fr/en/explorer) ou redirigée.
const DEFAULT_LOCALE: Locale = 'fr';
const LOCALE_PREFIX: Record<Locale, string> = { fr: '', en: '/en' };

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  /** Chemin absolu depuis la racine, sans préfixe de locale (ex. `/explorer`). */
  canonical?: string;
  locale?: Locale;
  /** Pages sans valeur d'indexation : résultats de recherche, espace personnel. */
  noindex?: boolean;
  /**
   * N'émet ni canonical, ni hreflang, ni og:url. Réservé à la page 404 : son
   * canonique pointait vers `/404`, une URL qui n'existe pas et que Google
   * finissait par crawler.
   */
  omitCanonical?: boolean;
}

/**
 * Sépare le préfixe de locale du chemin réel.
 * `/en/explorer` -> { locale: 'en', path: '/explorer' }
 */
function splitLocale(asPath: string): { locale: Locale; path: string } {
  const withoutHash = asPath.split('#')[0].split('?')[0] || '/';
  const clean = withoutHash.replace(/\/+$/, '') || '/';
  const match = clean.match(/^\/(fr|en)(\/.*)?$/);
  if (!match) return { locale: DEFAULT_LOCALE, path: clean };
  return { locale: match[1] as Locale, path: match[2] || '/' };
}

/**
 * URL absolue d'un chemin pour une locale donnée.
 * absoluteUrl('/explorer', 'en') -> https://openprovena.org/en/explorer
 */
function absoluteUrl(path: string, locale: Locale): string {
  const suffix = path === '/' ? '' : path;
  return `${SITE_URL}${LOCALE_PREFIX[locale]}${suffix}`;
}

/**
 * Schéma Organization pour le Rich Snippet
 */
const ORGANIZATION_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'OpenProvena',
  url: SITE_URL,
  logo: `${SITE_URL}/icons/icon-512x512.png`,
  description: 'Open standard for assessing information credibility',
  sameAs: [
    'https://github.com/pilotthrought/OpenProvena',
    'https://twitter.com/openprovena',
    'https://linkedin.com/company/openprovena',
  ],
};

/**
 * Schéma WebApplication
 */
const WEBAPP_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'OpenProvena',
  description: 'Open source platform for information credibility analysis',
  url: SITE_URL,
  applicationCategory: 'UtilityApplication',
  operatingSystem: 'Web Browser',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

/**
 * Composant SEO
 */
export default function SEO({
  title,
  description,
  keywords,
  ogImage = '/og-image.png',
  ogType = 'website',
  canonical,
  locale,
  noindex = false,
  omitCanonical = false,
}: SEOProps) {
  const { t } = useLanguage();
  const router = useRouter();

  // Locale de la page courante : l'URL fait foi, le contexte ne sert que de
  // repli (le provider peut être monté avant la synchronisation du router).
  const fromPath = splitLocale(router.asPath);
  const pageLocale = (locale ?? (router.locale as Locale | undefined) ?? fromPath.locale) as Locale;

  // Chemin de référence : la prop `canonical` si fournie, sinon l'URL réelle
  // débarrassée de son préfixe de locale.
  const pagePath = canonical ?? fromPath.path;

  const pageTitle = title
    ? title.includes('OpenProvena')
      ? title
      : `${title} | OpenProvena`
    : t.meta.title;

  const metaDescription = description || t.meta.description;
  const metaKeywords = keywords || t.meta.keywords;

  const canonicalUrl = absoluteUrl(pagePath, pageLocale);
  const ogImageUrl = ogImage.startsWith('http') ? ogImage : `${SITE_URL}${ogImage}`;

  return (
    <Head>
      {/* Meta tags de base */}
      <title>{pageTitle}</title>
      <meta name="description" content={metaDescription} />
      <meta name="keywords" content={metaKeywords} />
      <meta name="author" content="OpenProvena" />
      <meta name="robots" content={noindex ? 'noindex, follow' : 'index, follow'} />
      <meta name="language" content={pageLocale.toUpperCase()} />

      {/* Canonical : chaque page et chaque locale ont la leur */}
      {!omitCanonical && <link rel="canonical" href={canonicalUrl} />}

      {/* Alternates multilingues */}
      {!omitCanonical && (
        <>
          <link rel="alternate" hrefLang="fr" href={absoluteUrl(pagePath, 'fr')} />
          <link rel="alternate" hrefLang="en" href={absoluteUrl(pagePath, 'en')} />
          <link rel="alternate" hrefLang="x-default" href={absoluteUrl(pagePath, 'fr')} />
        </>
      )}

      {/* Open Graph */}
      <meta property="og:type" content={ogType} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={metaDescription} />
      {!omitCanonical && <meta property="og:url" content={canonicalUrl} />}
      <meta property="og:site_name" content="OpenProvena" />
      <meta property="og:image" content={ogImageUrl} />
      <meta property="og:locale" content={pageLocale === 'fr' ? 'fr_FR' : 'en_US'} />
      <meta
        property="og:locale:alternate"
        content={pageLocale === 'fr' ? 'en_US' : 'fr_FR'}
      />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content="@openprovena" />
      <meta name="twitter:creator" content="@openprovena" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={metaDescription} />
      <meta name="twitter:image" content={ogImageUrl} />

      {/* Favicon et icônes */}
      <link rel="icon" href="/favicon.ico" sizes="any" />
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/icons/icon-180x180.png" />

      {/* Theme color pour mobile */}
      <meta name="theme-color" content="#f97316" />
      <meta name="msapplication-TileColor" content="#f97316" />

      {/* Geo tags */}
      <meta name="geo.region" content="FR" />
      <meta name="geo.placename" content="OpenProvena" />

      {/* Schema.org JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(ORGANIZATION_SCHEMA),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(WEBAPP_SCHEMA),
        }}
      />

      {/* Schema BreadcrumbList */}
      {!omitCanonical && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                {
                  '@type': 'ListItem',
                  position: 1,
                  name: 'Home',
                  item: absoluteUrl('/', pageLocale),
                },
                ...(pagePath !== '/'
                  ? [
                      {
                        '@type': 'ListItem',
                        position: 2,
                        name: pageTitle,
                        item: canonicalUrl,
                      },
                    ]
                  : []),
              ],
            }),
          }}
        />
      )}
    </Head>
  );
}
