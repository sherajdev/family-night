// Public Supabase settings. The publishable (or legacy anon) key is safe to ship: every table is locked by RLS
// and all writes go through SECURITY DEFINER functions (see supabase/migrations).
export const SUPABASE_URL = 'https://YOUR-PROJECT-REF.supabase.co';
export const SUPABASE_ANON_KEY =
  'YOUR-PUBLISHABLE-KEY';

// Shown on the lobby screen and encoded in the QR code. Falls back to the current origin.
export const PUBLIC_PLAY_URL = location.origin + '/play.html';

export const EVENT_TITLE = 'Family Night';
export const HOSTS = 'Alex & Sam';
export const CATEGORY_ORDER = ['Kids Movies', '2026 Highlights', 'Singapore Fun', 'Around the World', 'Family'];
// Round icons are drawn SVG badges: see icons.js (badge) and themes.js (themeFor).
export const CATEGORY_ICONS = {};

// Flashback card on the host home screen: a video of an earlier family night, played full screen on the TV.
// Sources, first one found wins: a YouTube link pasted on the Flashback screen (or set youtube here; the video
// must be Public or Unlisted with embedding allowed), an MP4 picked on the Flashback screen (kept in this
// browser, any size, nothing uploaded), or a file of 25 MB or less at public/assets/video/flashback.mp4.
export const FLASHBACK = { title: 'Last Family Night', subtitle: 'Highlights', youtube: '', url: 'assets/video/flashback.mp4' };
