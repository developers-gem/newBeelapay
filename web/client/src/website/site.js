const env = import.meta.env;
const trim = (url) => url.replace(/\/+$/, '');

/** Everything that differs between environments, or changes on launch day. See .env.example. */
export const site = {
  url: trim(env.VITE_SITE_URL || 'http://localhost:5173'),
  // The packaged prototype opens from any folder and keeps its page after a "#".
  appUrl: env.VITE_PACKAGED === 'true' ? 'app/index.html#' : '/app',
  phonePreviewUrl: env.VITE_PACKAGED === 'true' ? 'app-preview/index.html' : '/app-preview/index.html',
  apiUrl: trim(env.VITE_API_BASE_URL || '/api/v1'),
  launched: env.VITE_LAUNCHED === 'true',
  // The app's pages in the two stores. Empty until it is published there.
  androidAppUrl: env.VITE_ANDROID_APP_URL || '',
  iphoneAppUrl: env.VITE_IPHONE_APP_URL || '',
  supportEmail: env.VITE_SUPPORT_EMAIL || 'info@beelagroup.com',
  supportPhone: env.VITE_SUPPORT_PHONE || '',
};

/** The site's main button: early access until launch, then account opening. */
export const primaryAction = site.launched
  ? { label: 'Open an account', href: `${site.appUrl}/register` }
  : { label: 'Get early access', to: '/contact' };
