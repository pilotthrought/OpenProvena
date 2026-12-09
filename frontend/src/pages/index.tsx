// Page d'accueil - Home
// Landing page principale d'OpenProvena

import React, { useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import SEO from '@/components/SEO';
import SearchBar from '@/components/SearchBar';
import FeatureCard, { getHomeFeatures } from '@/components/FeatureCard';
import TrustScore from '@/components/TrustScore';
import { useLanguage } from '@/contexts/LanguageContext';
import { resolvePath } from '@/lib/i18n';

const GITHUB_URL = 'https://github.com/pilotthrought/OpenProvena';

const DEMO_SCORES = [
  { domain: 'lemonde.fr', score: 85, level: 'high' as const },
  { domain: 'wikipedia.org', score: 92, level: 'very_high' as const },
  { domain: 'twitter.com', score: 45, level: 'medium' as const },
];

const STATS = [
  { value: '50M+', labelKey: 'home.stats_sources' },
  { value: '10K+', labelKey: 'home.stats_users' },
  { value: '99.9%', labelKey: 'home.stats_uptime' },
  { value: '50+', labelKey: 'home.stats_signals' },
];

export default function HomePage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = useCallback(
    async (query: string) => {
      setIsSearching(true);
      try {
        await router.push({ pathname: '/search', query: { q: query } });
      } catch (error) {
        console.error('Search navigation failed:', error);
        setIsSearching(false);
      }
    },
    [router]
  );

  return (
    <Layout>
      <SEO />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-halo" aria-hidden="true" />
        <div className="absolute inset-0 bg-grid opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden="true" />

        <div className="relative container-main pt-16 pb-20 md:pt-24 md:pb-28">
          <div className="flex justify-center mb-6">
            <span className="eyebrow">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              {t.home.badge}
            </span>
          </div>

          <h1 className="text-center font-display font-bold text-secondary-900 text-4xl sm:text-5xl lg:text-6xl tracking-tight max-w-4xl mx-auto leading-[1.05]">
            {t.home.hero_title_prefix}{' '}
            <span className="marker">{t.home.hero_title_highlight}</span>
          </h1>

          <p className="text-lg md:text-xl text-secondary-600 text-center max-w-2xl mx-auto mt-6 mb-10 leading-relaxed">
            {t.hero.subtitle}
          </p>

          <div className="max-w-3xl mx-auto mb-12">
            <SearchBar onSearch={handleSearch} isLoading={isSearching} size="large" />
          </div>

          <div className="flex flex-wrap justify-center items-center gap-3 md:gap-4">
            {DEMO_SCORES.map((item) => (
              <div
                key={item.domain}
                className="flex items-center gap-3 bg-white rounded-2xl pl-3 pr-5 py-2 border border-secondary-200 shadow-subtle"
              >
                <TrustScore
                  score={item.score}
                  trustLevel={item.level}
                  showLabel={false}
                  showBadge={false}
                  size="small"
                />
                <div>
                  <p className="font-medium text-secondary-900 text-sm">{item.domain}</p>
                  <p className="text-xs text-secondary-500">
                    {t.trust_levels[item.level]}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="pb-16">
        <div className="container-main">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-secondary-200 rounded-3xl overflow-hidden border border-secondary-200 shadow-card">
            {STATS.map((stat) => (
              <div key={stat.labelKey} className="bg-white px-6 py-8 text-center">
                <p className="font-display text-3xl md:text-4xl font-bold text-primary-600 mb-1">
                  {stat.value}
                </p>
                <p className="text-sm text-secondary-600">{resolvePath(t, stat.labelKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 bg-cream-100 border-y border-secondary-200/70">
        <div className="container-main">
          <div className="text-center mb-14">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-secondary-900 mb-4">
              {t.hero.features_title}
            </h2>
            <div className="divider-gradient mx-auto mb-6" />
            <p className="text-lg text-secondary-600 max-w-2xl mx-auto">
              {t.home.features_subtitle}
            </p>
          </div>

          <div className="grid-cards">
            {getHomeFeatures(t).map((feature) => (
              <FeatureCard
                key={feature.id}
                title={feature.title}
                description={feature.description}
                icon={feature.icon}
                link={feature.link}
              />
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 bg-cream-50">
        <div className="container-main">
          <div className="text-center mb-14">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-secondary-900 mb-4">
              {t.home.how_works_title}
            </h2>
            <div className="divider-gradient mx-auto" />
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {t.home.how_works_steps.map((step, index) => (
              <div
                key={step.title}
                className="relative bg-white rounded-2xl border border-secondary-200 p-7 shadow-subtle"
              >
                <div className="w-12 h-12 mb-5 bg-primary-500 rounded-xl flex items-center justify-center text-white font-display text-xl font-bold shadow-card">
                  {index + 1}
                </div>
                <h3 className="text-lg font-bold text-secondary-900 mb-2">{step.title}</h3>
                <p className="text-secondary-600 leading-relaxed">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="pb-20">
        <div className="container-main">
          <div className="relative overflow-hidden rounded-3xl bg-secondary-900 px-6 py-14 md:px-16 md:py-16 text-center">
            <div className="absolute inset-0 bg-halo opacity-70" aria-hidden="true" />
            <div className="relative">
              <h2 className="font-display text-3xl md:text-4xl font-bold text-white mb-4">
                {t.home.cta_title}
              </h2>
              <p className="text-lg text-secondary-300 mb-8 max-w-2xl mx-auto">
                {t.home.cta_text}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button onClick={() => router.push('/search')} className="btn-primary px-8 py-4">
                  {t.home.cta_button}
                </button>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-8 py-4 bg-white/10 text-white font-semibold rounded-xl border border-white/20 hover:bg-white/15 transition-colors duration-200 flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                  </svg>
                  {t.home.cta_github}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Open source */}
      <section className="pb-20 bg-cream-50">
        <div className="container-main">
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <div>
              <h2 className="font-display text-3xl font-bold text-secondary-900 mb-4">
                {t.home.opensource_title}
              </h2>
              <p className="text-secondary-600 mb-6 leading-relaxed">
                {t.home.opensource_text}
              </p>
              <ul className="space-y-3">
                {t.home.opensource_points.map((point) => (
                  <li key={point} className="flex items-center gap-3 text-secondary-700">
                    <svg className="w-5 h-5 text-emerald-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-secondary-900 rounded-3xl p-6 shadow-elevated">
              <div className="flex items-center gap-3 mb-4">
                <span className="w-2 h-2 rounded-full bg-red-400" />
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="ml-2 font-mono text-xs text-secondary-400">OpenProvena</span>
              </div>
              <pre className="bg-secondary-950/60 rounded-xl p-4 text-sm font-mono text-emerald-400 overflow-x-auto">
{`git clone ${GITHUB_URL}

cd OpenProvena/docker
docker compose up -d`}
              </pre>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
}
