/** Where the other parts of the demo are. The packaged prototype opens from any folder, so its links are relative. */
export const PACKAGED = import.meta.env.VITE_PACKAGED === 'true';
export const websiteUrl = (path = '/') => (PACKAGED ? `../index.html#${path}` : path);
export const phoneAppUrl = (go = '/') => `${PACKAGED ? '../' : '/'}app-preview/index.html?go=${go}`;
