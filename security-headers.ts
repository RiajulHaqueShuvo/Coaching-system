/**
 * Security headers for every page of the app: the one list used by Vercel (vercel.json),
 * Netlify (public/_headers) and the local preview server the browser tests run against, so the
 * tests check the same rules users get. A unit test fails if the three ever differ.
 */

/** Where the app may load things from. Anything not listed is blocked by the browser. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // Only the app's own scripts: no inline or injected scripts run, even if something slips through.
  "script-src 'self'",
  // Inline styles are needed by React's style attributes and the print layout; fonts from Google.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  // Photos are small data URLs today, files in Supabase Storage after Phase 2.
  "img-src 'self' data: blob: https://*.supabase.co",
  "media-src 'self' blob: https://*.supabase.co",
  // The database and its live updates.
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // No other site may show EduPilot inside a frame (stops click-tricking an admin).
  "frame-ancestors 'none'",
].join('; ')

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  // Browsers only use HTTPS for this site for two years after the first visit.
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Camera and microphone stay available to the app itself for live classes; nothing else.
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
}
