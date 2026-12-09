// Context provider pour la gestion de la langue
// Permet de basculer entre FR et EN dans toute l'application

import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/router';
import type { Locale } from '@/types';
import frTranslations from '@/locales/fr.json';
import enTranslations from '@/locales/en.json';

// Type pour les traductions
type Translations = typeof frTranslations;

// Contenu des traductions par locale
const translations: Record<Locale, Translations> = {
  fr: frTranslations,
  en: enTranslations,
};

// Interface du contexte
interface LanguageContextType {
  locale: Locale;
  t: Translations;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

// Création du contexte
const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

// Clés des drapeaux par locale
const FLAGS: Record<Locale, string> = {
  fr: '🇫🇷',
  en: '🇬🇧',
};

// Props du provider
interface LanguageProviderProps {
  children: ReactNode;
  initialLocale?: Locale;
}

/**
 * Provider de langue pour OpenProvena
 * Gère la locale active et les traductions
 */
export function LanguageProvider({ children, initialLocale = 'fr' }: LanguageProviderProps) {
  const router = useRouter();
  // La locale active vient du routing i18n de Next.js (préfixe d'URL).
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  // Le provider n'est pas remonté lors d'un changement de locale : sans cette
  // synchronisation, l'URL passait en /en mais les textes restaient en français.
  useEffect(() => {
    const active = (router.locale as Locale | undefined) ?? initialLocale;
    setLocaleState(active);
    document.documentElement.lang = active;
  }, [router.locale, initialLocale]);

  /**
   * Change la locale, met à jour l'URL et mémorise la préférence.
   * La navigation est centralisée ici pour éviter un double push.
   */
  const setLocale = useCallback(
    (newLocale: Locale) => {
      setLocaleState(newLocale);
      document.documentElement.lang = newLocale;

      // Cookie lu par la détection de locale de Next.js
      document.cookie = `NEXT_LOCALE=${newLocale};path=/;max-age=31536000;samesite=lax`;
      localStorage.setItem('openprovena-locale', newLocale);

      if (router.locale && router.locale !== newLocale) {
        void router.push(
          { pathname: router.pathname, query: router.query },
          router.asPath,
          { locale: newLocale }
        );
      }
    },
    [router]
  );

  /**
   * Bascule entre FR et EN
   */
  const toggleLocale = useCallback(() => {
    const newLocale = locale === 'fr' ? 'en' : 'fr';
    setLocale(newLocale);
  }, [locale, setLocale]);

  // Valeur du contexte
  const contextValue: LanguageContextType = {
    locale,
    t: translations[locale],
    setLocale,
    toggleLocale,
  };

  return (
    <LanguageContext.Provider value={contextValue}>
      {children}
    </LanguageContext.Provider>
  );
}

/**
 * Hook pour utiliser le contexte de langue
 */
export function useLanguage(): LanguageContextType {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

/**
 * Hook pour les traductions - version simplifiée
 * @param key - Chemin de la clé (ex: 'nav.home')
 */
export function useTranslation() {
  const { t, locale } = useLanguage();

  /**
   * Obtient une traduction par clé
   */
  const getTranslation = useCallback(
    (key: string): string => {
      const keys = key.split('.');
      // @ts-expect-error - Navigation dynamique dans l'objet
      let value: unknown = keys.reduce((obj, k) => obj?.[k], t);
      // Retourne la clé elle-même si non trouvée
      return typeof value === 'string' ? value : key;
    },
    [t]
  );

  return {
    t: getTranslation,
    locale,
    translations: t,
    isRTL: false, // Français et anglais sont LTR
    flags: FLAGS,
  };
}

export { FLAGS };
