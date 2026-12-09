// Layout principal pour OpenProvena
// Structure de base avec Header, Footer et contenu

import React, { ReactNode } from 'react';
import Link from 'next/link';
import Header from './Header';
import Footer from './Footer';
import { useLanguage } from '@/contexts/LanguageContext';
import { resolvePath } from '@/lib/i18n';

interface LayoutProps {
  children: ReactNode;
  showFooter?: boolean;
  fullWidth?: boolean;
}

export default function Layout({ children, showFooter = true }: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-cream-50">
      <Header />

      <main id="main-content" className="flex-1" role="main">
        {children}
      </main>

      {showFooter && <Footer />}
    </div>
  );
}

const DOC_LINKS = [
  { key: 'layouts.docs.introduction', href: '/docs#introduction' },
  { key: 'layouts.docs.api', href: '/docs#api' },
  { key: 'layouts.docs.authentication', href: '/docs#authentication' },
  { key: 'layouts.docs.sdks', href: '/docs#sdks' },
  { key: 'footer.ai_detection', href: '/docs/ai-detection' },
];

export function DocsLayout({ children }: { children: ReactNode }) {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-cream-50">
      <Header />

      <div className="flex-1 flex">
        <aside className="hidden lg:block w-64 flex-shrink-0 border-r border-secondary-200 bg-white">
          <nav className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto p-6">
            <h3 className="font-display font-bold text-secondary-900 mb-4">
              {resolvePath(t, 'layouts.docs.title')}
            </h3>
            <ul className="space-y-1">
              {DOC_LINKS.map((link) => (
                <li key={link.key}>
                  <Link href={link.href} className="nav-link block">
                    {resolvePath(t, link.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <main className="flex-1 p-4 sm:p-8" role="main">
          <article className="max-w-4xl mx-auto bg-white rounded-2xl shadow-card border border-secondary-200 p-6 sm:p-10">
            {children}
          </article>
        </main>
      </div>

      <Footer />
    </div>
  );
}

const DASHBOARD_LINKS = [
  { key: 'layouts.dashboard.overview', href: '/dashboard' },
  { key: 'layouts.dashboard.analyses', href: '/dashboard#recent' },
  { key: 'layouts.dashboard.favorites', href: '/dashboard#quick-actions' },
  { key: 'layouts.dashboard.alerts', href: '/dashboard#narratives' },
];

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col bg-cream-50">
      <Header />

      <div className="flex-1 flex">
        <aside className="hidden lg:block w-64 flex-shrink-0 bg-white border-r border-secondary-200">
          <nav className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto p-4">
            <ul className="space-y-1">
              {DASHBOARD_LINKS.map((link) => (
                <li key={link.key}>
                  <Link href={link.href} className="nav-link block">
                    {resolvePath(t, link.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <main className="flex-1 p-4 sm:p-6" role="main">
          {children}
        </main>
      </div>

      <Footer />
    </div>
  );
}
