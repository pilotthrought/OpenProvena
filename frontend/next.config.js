// @ts-check
// Configuration Next.js pour OpenProvena
// Support i18n, optimisation d'images, et sécurité

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Output standalone pour Docker
  output: 'standalone',

  // Activation du support i18n pour FR/EN
  i18n: {
    locales: ['fr', 'en'],
    defaultLocale: 'fr',
    localeDetection: false,
  },

  // En production, nginx proxifie /api/ vers le backend (voir docker/conf.d).
  // Ce rewrite sert au développement local (`npm run dev`) et reste inoffensif
  // en production puisque nginx intercepte /api/ avant Next.js.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET || 'http://localhost:8000';
    return [
      {
        source: '/api/:path*',
        destination: `${target}/api/:path*`,
      },
    ];
  },

  // Configuration des en-têtes de sécurité
  async headers() {
    return [
      {
        // Applique les headers de sécurité à toutes les routes
        source: '/:path*',
        headers: [
          {
            // Protection contre le clickjacking
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            // Protection contre le sniffing de type MIME
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            // Referrer Policy stricte
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            // Content Security Policy
            key: 'Content-Security-Policy',
            // Les polices Google (Space Grotesk, Inter) sont chargées via
            // fonts.googleapis.com / fonts.gstatic.com : sans ces sources, la
            // typographie du thème serait bloquée par le navigateur.
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https:; frame-ancestors 'none';",
          },
          {
            // Permissions Policy
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ];
  },
  // Configuration des images distantes autorisées
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
    // Formats d'images optimisés
    formats: ['image/avif', 'image/webp'],
  },
  // Compression automatique
  compress: true,
};

module.exports = nextConfig;
