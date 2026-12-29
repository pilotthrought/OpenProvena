// Page 404 - renvoyée avec le statut HTTP 404 par Next.js.
// Elle évite le « soft 404 » : une page de retour avec des liens utiles,
// mais un vrai code d'erreur pour les moteurs de recherche.

import React from 'react';
import Link from 'next/link';
import Layout from '@/components/Layout';
import SEO from '@/components/SEO';
import { useLanguage } from '@/contexts/LanguageContext';

export default function NotFound() {
  const { locale } = useLanguage();
  const isFrench = locale === 'fr';

  return (
    <Layout>
      <SEO
        title={isFrench ? 'Page introuvable' : 'Page not found'}
        description={
          isFrench
            ? "Cette page n'existe pas ou a été déplacée."
            : 'This page does not exist or has been moved.'
        }
        noindex
        omitCanonical
      />

      <section className="py-24">
        <div className="container-main max-w-2xl mx-auto text-center">
          <p className="text-sm font-semibold tracking-widest uppercase text-primary-700 mb-4">
            404
          </p>
          <h1 className="text-4xl font-bold text-secondary-900 mb-4">
            {isFrench ? 'Cette page n’existe pas' : 'This page does not exist'}
          </h1>
          <p className="text-secondary-600 mb-10">
            {isFrench
              ? "Le lien est peut-être obsolète. Vous pouvez relancer une analyse ou consulter la documentation."
              : 'The link may be outdated. You can start a new analysis or read the documentation.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="btn-primary"
            >
              {isFrench ? 'Retour à l’accueil' : 'Back to home'}
            </Link>
            <Link
              href="/explorer"
              className="btn-secondary"
            >
              {isFrench ? 'Explorateur' : 'Explorer'}
            </Link>
            <Link
              href="/docs"
              className="btn-secondary"
            >
              {isFrench ? 'Documentation' : 'Documentation'}
            </Link>
          </div>
        </div>
      </section>
    </Layout>
  );
}
