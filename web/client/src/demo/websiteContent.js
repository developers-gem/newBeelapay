import { browserStorage as storage } from '../api/storage.js';

/**
 * What the website editor changed. Kept in this browser only.
 * {
 *   texts, links, pictures: { 'page|original': new },   see keyOf, linkKey, pictureName
 *   sections: { page: { order: [ids], hidden: [ids], added: [{ id, look, title, text, picture, button, link }] } },
 *   search: { page: { title, description } },
 *   questions: [[question, answer]],                     added to Help
 * }
 */
const KEY = 'beelapay.website.2';
export const readContent = () => JSON.parse(storage.get(KEY) || '{}');
export function saveContent(content) {
  storage.set(KEY, JSON.stringify(content));
  // In the packaged prototype the page around us passes it on to the website beside us.
  if (window.parent !== window) window.parent.postMessage({ beelapayPublish: content }, '*');
}

export const keyOf = (scope, original) => `${scope}|${original}`;
export const linkKey = (scope, to, label) => keyOf(scope, `${to}|${label}`);
/** A picture's name without the folder and the letters a build adds. Small pictures built into the page have none. */
export function pictureName(src) {
  if (typeof src !== 'string' || src.startsWith('data:')) return null;
  const file = src.split(/[?#]/)[0].split('/').pop().replace(/\.\w+$/, '');
  return src.includes('/src/') ? file : file.replace(/-[\w-]{8}$/, '');
}
export const isSafeLink = (to) => /^(\/(?!\/)|https?:\/\/|mailto:|tel:|#|\?)/i.test(to);
