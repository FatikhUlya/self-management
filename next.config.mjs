/** @type {import('next').NextConfig} */

// Baseline security headers. The CSP covers only the directives that can't
// break third-party scripts (Supabase, Google Identity); tighten script-src
// later with nonces if needed.
const securityHeaders = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Old addresses keep working (bookmarks, links in notes). Temporary (307)
  // so they can be changed later without browsers caching them for good.
  async redirects() {
    return [
      { source: '/projects', destination: '/tasks', permanent: false },
      { source: '/projects/tasks', destination: '/tasks', permanent: false },
      { source: '/projects/manage', destination: '/tasks/projects', permanent: false },
      { source: '/projects/milestones', destination: '/tasks/projects', permanent: false },
      { source: '/capture', destination: '/tasks/inbox', permanent: false },
      { source: '/journal/today', destination: '/journal', permanent: false },
      { source: '/journal/write', destination: '/reviews', permanent: false },
      { source: '/journal/entries', destination: '/reviews/history', permanent: false },
      { source: '/goals/annual', destination: '/goals', permanent: false },
      { source: '/goals/manage', destination: '/goals', permanent: false },
      { source: '/mirror/goals', destination: '/goals', permanent: false },
      { source: '/habits/analytics', destination: '/habits/stats', permanent: false },
      { source: '/habits/manage', destination: '/habits', permanent: false },
      { source: '/planning', destination: '/tasks/calendar?view=day', permanent: false },
      { source: '/planning/add', destination: '/tasks/calendar', permanent: false },
      { source: '/planning/month', destination: '/tasks/calendar?view=month', permanent: false },
      { source: '/planning/timeline', destination: '/tasks/calendar?view=day', permanent: false },
      { source: '/focus', destination: '/tasks', permanent: false },
      { source: '/reviews/write', destination: '/reviews', permanent: false },
      { source: '/reviews/period', destination: '/reviews', permanent: false },
      { source: '/reports', destination: '/reviews', permanent: false },
      { source: '/finance/record', destination: '/finance/transactions?new=1', permanent: false },
      { source: '/finance/ledger', destination: '/finance/transactions', permanent: false },
      { source: '/finance/wealth', destination: '/finance/accounts', permanent: false },
      { source: '/finance/goals', destination: '/finance/savings', permanent: false },
      { source: '/health/metrics', destination: '/health/body', permanent: false },
      { source: '/learning/schedule', destination: '/learning', permanent: false },
      { source: '/work/applications', destination: '/work', permanent: false },
      { source: '/work/visits', destination: '/work/notes?type=site_visit', permanent: false },
      { source: '/work/portfolio', destination: '/work/notes?type=case_study', permanent: false },
      { source: '/work/meetings', destination: '/work/notes?type=meeting', permanent: false },
      { source: '/mirror', destination: '/self', permanent: false },
      { source: '/mirror/new', destination: '/self/assessments/new', permanent: false },
      { source: '/mirror/feedback', destination: '/self/feedback', permanent: false },
      { source: '/rules', destination: '/self/principles', permanent: false },
      { source: '/rules/decisions', destination: '/self/decisions', permanent: false },
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
