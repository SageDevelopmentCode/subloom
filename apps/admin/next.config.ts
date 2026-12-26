import type { NextConfig } from 'next';

const supabase = new URL(process.env.SUPABASE_URL || 'http://127.0.0.1:55321').origin;

const config: NextConfig = {
  poweredByHeader: false,
  // Keeps the development badge off the Sign out link.
  devIndicators: { position: 'bottom-right' },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "base-uri 'self'",
              "object-src 'none'",
              "frame-ancestors 'none'",
              "form-action 'self'",
              `img-src 'self' data: ${supabase}`,
              `frame-src 'self' ${supabase}`,
            ].join('; '),
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Links to papers carry a short-lived key, so never tell another site where someone came from.
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default config;
