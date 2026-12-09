// Page Documentation - Hub
// Point d'entrée de la documentation, entièrement traduit FR/EN

import React from 'react';
import Link from 'next/link';
import { DocsLayout } from '@/components/Layout';
import SEO from '@/components/SEO';
import { useLanguage } from '@/contexts/LanguageContext';

const GITHUB_URL = 'https://github.com/pilotthrought/OpenProvena';

export default function DocsPage() {
  const { t } = useLanguage();

  return (
    <DocsLayout>
      <SEO title={t.docs.title} description={t.docs.subtitle} canonical="/docs" />

      <h1 className="font-display text-3xl md:text-4xl font-bold text-secondary-900 mb-3">
        {t.docs.title}
      </h1>
      <p className="text-secondary-600 mb-10">{t.docs.subtitle}</p>

      <section id="introduction" className="mb-10 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold text-secondary-900 mb-3">
          {t.docs.intro_title}
        </h2>
        <p className="text-secondary-600 leading-relaxed">{t.docs.intro_text}</p>
      </section>

      <section id="ai-detection" className="mb-10 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold text-secondary-900 mb-3">
          {t.docs.ai_title}
        </h2>
        <p className="text-secondary-600 leading-relaxed mb-3">{t.docs.ai_text}</p>
        <Link href="/docs/ai-detection" className="font-medium text-primary-700 hover:text-primary-800">
          {t.docs.ai_link} →
        </Link>
      </section>

      <section id="api" className="mb-10 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold text-secondary-900 mb-3">
          {t.docs.api_title}
        </h2>
        <p className="text-secondary-600 leading-relaxed mb-3">{t.docs.api_text}</p>
        <a
          href="/api/v1/docs"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary-700 hover:text-primary-800"
        >
          {t.docs.api_link} →
        </a>
      </section>

      <section id="authentication" className="mb-10 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold text-secondary-900 mb-3">
          {t.docs.auth_title}
        </h2>
        <p className="text-secondary-600 leading-relaxed">{t.docs.auth_text}</p>
      </section>

      <section id="sdks" className="scroll-mt-24">
        <h2 className="font-display text-2xl font-bold text-secondary-900 mb-3">
          {t.docs.sdks_title}
        </h2>
        <p className="text-secondary-600 leading-relaxed mb-3">{t.docs.sdks_text}</p>
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary-700 hover:text-primary-800"
        >
          {t.docs.sdks_link} →
        </a>
      </section>
    </DocsLayout>
  );
}
