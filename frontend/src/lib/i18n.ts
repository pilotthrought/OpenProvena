// Utilitaires d'internationalisation partagés
// Évite la duplication de la résolution de clés dans chaque composant.

import type { Locale } from '@/types';

type Dictionary = Record<string, unknown>;

/**
 * Résout une clé pointée (`hero.title`) dans un dictionnaire de traductions.
 * Retourne la clé elle-même si elle est absente, ce qui rend les oublis visibles
 * plutôt que d'afficher `undefined`.
 */
export function resolvePath(dictionary: Dictionary, key: string): string {
  const value = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Dictionary | undefined)?.[part], dictionary);

  return typeof value === 'string' ? value : key;
}

/**
 * Remplace les jetons `{n}` d'un gabarit de traduction.
 */
export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, token) =>
    token in values ? String(values[token]) : match
  );
}

/**
 * Formate une date selon la locale active, sans dépendance externe.
 */
export function formatDate(date: Date | string, locale: Locale): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return '';

  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(value);
}

/**
 * Formate un nombre selon la locale active (séparateurs de milliers).
 */
export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-US').format(value);
}
