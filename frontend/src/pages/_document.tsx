// _document.tsx - Document HTML de base
// Personnalise le HTML initial pour OpenProvena

import Document, { Html, Head, Main, NextScript, DocumentContext } from 'next/document';
import frTranslations from '@/locales/fr.json';
import enTranslations from '@/locales/en.json';

interface OpenProvenaDocumentProps {
  locale: string;
}

/**
 * Document HTML racine.
 * Doit rester un composant de classe : Next.js exige que `getInitialProps`
 * soit porté par `Document` pour injecter correctement les styles et les
 * données de la page côté serveur.
 */
export default class OpenProvenaDocument extends Document<OpenProvenaDocumentProps> {
  render() {
    const locale = this.props.locale ?? 'fr';
    const translations = locale === 'en' ? enTranslations : frTranslations;
    const skipLabel = translations.accessibility?.skip_to_content ?? 'Skip to main content';

    return (
      <Html lang={locale}>
        <Head>
          <meta httpEquiv="Content-Type" content="text/html; charset=utf-8" />

          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
          />

          <meta name="theme-color" content="#f97316" />
          <meta name="msapplication-navbutton-color" content="#f97316" />
          <meta name="apple-mobile-web-app-status-bar-style" content="default" />

          <link rel="manifest" href="/manifest.json" />

          <link rel="apple-touch-icon" href="/icons/icon-180x180.png" />
          <link rel="apple-touch-icon" sizes="152x152" href="/icons/icon-152x152.png" />
          <link rel="apple-touch-icon" sizes="180x180" href="/icons/icon-180x180.png" />
          <link rel="apple-touch-icon" sizes="167x167" href="/icons/icon-167x167.png" />

          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
          <link rel="icon" sizes="any" href="/favicon.ico" />

          <link
            rel="search"
            type="application/opensearchdescription+xml"
            title="OpenProvena Search"
            href="/opensearch.xml"
          />
        </Head>
        <body className="antialiased bg-cream-50">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary-600 focus:text-white focus:rounded-lg"
          >
            {skipLabel}
          </a>

          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}

OpenProvenaDocument.getInitialProps = async (ctx: DocumentContext) => {
  const initialProps = await Document.getInitialProps(ctx);
  return { ...initialProps, locale: ctx.locale ?? 'fr' };
};
