import { pages, render } from '../website/entry-server.jsx';
import { sectionsOf } from './AddedSections.jsx';
import { EVERYWHERE } from '../website/content.js';
import { keyOf, linkKey, pictureName } from './websiteContent.js';

const NAMES = {
  '/': 'Home', '/personal': 'Personal', '/family': 'Family', '/anaya': 'Anaya', '/business': 'Business', '/card': 'Cards', '/phone-app': 'App', '/any-phone': 'Any phone (*247#)',
  '/fees': 'Fees', '/security': 'Security', '/help': 'Help', '/about': 'About', '/contact': 'Contact', '/privacy': 'Privacy', '/terms': 'Terms',
};
/** What a text is, by the first of these around it. */
const KINDS = [
  ['h1', 'Title'], ['h2', 'Heading'], ['h3', 'Small heading'], ['a.button', 'Button'], ['button', 'Button'], ['summary', 'Question'], ['details p', 'Answer'],
  ['figure, .exchange, .growth, .till', 'Example'], ['label', 'Form field'], ['option', 'Choice'], ['a', 'Link'], ['li', 'List item'], ['.fine, small', 'Small print'],
];
/** Working examples write these themselves, so there is nothing to edit. */
const LIVE = '.exchange dd, .exchange output, .exchange b, .exchange button, .exchange .error, .growth option, .growth .door, .basic-phone, .bank-card, .menu, script, style';

const DRAWN = {
  'drawing:card-anaya': 'Anaya Card', 'drawing:card-personal': 'Personal Card', 'drawing:card-entrepreneurs': 'Entrepreneurs Card', 'drawing:card-family': 'Family Card', 'drawing:card-personal-back': 'Back of the card',
  'drawing:till': 'Payment QR code', 'drawing:family': 'Family wallet example', 'drawing:savings': 'Savings example', 'drawing:exchange': 'Exchange calculator', 'drawing:growth': 'Savings calculator',
  'drawing:basic-phone': 'Basic phone', 'drawing:live-phone': 'Live app',
};
const nameOf = (picture) => DRAWN[picture.dataset.picture] || (picture.matches('.closing > img, .hero-mark') && 'Large mark in the background') || picture.alt || picture.closest('li')?.textContent || 'Picture';

function fieldsOf(element, scope) {
  const fields = [];
  const add = (field) => fields.some((f) => f.kind === field.kind && f.key === field.key) || fields.push(field);
  const addText = (node) => {
    const text = node.nodeValue.trim();
    const parent = node.parentElement;
    if (!/[\p{L}\d]/u.test(text) || /^20\d\d$/.test(text) || parent.closest(LIVE)) return;
    add({ kind: 'texts', key: keyOf(scope, text), original: text, name: KINDS.find(([selector]) => parent.closest(selector))?.[1] || 'Text' });
  };
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.currentNode; node; node = walker.nextNode()) {
    if (node.nodeType !== Node.TEXT_NODE && node.dataset.picture) {
      add({ kind: 'pictures', key: keyOf(scope, node.dataset.picture), original: node.getAttribute('src') || '', name: nameOf(node) }); // a drawing has no file
    }
    if (node.nodeType === Node.TEXT_NODE) {
      addText(node);
    } else if (node.tagName === 'A') {
      const words = [...node.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim());
      const label = words?.nodeValue.trim() || '';
      if (words) addText(words); // a button's words come before where it goes
      const to = node.getAttribute('href');
      add({ kind: 'links', key: linkKey(scope, to, label), original: to, name: `“${label || node.querySelector('img')?.alt || node.querySelector('h3')?.textContent || 'Picture'}” opens` });
    }
    if (node.placeholder) add({ kind: 'texts', key: keyOf(scope, node.placeholder), original: node.placeholder, name: 'Hint in the form' });
  }
  return fields;
}
const section = (id, element, scope, title) => ({ id, title: title || element.querySelector('h1, h2, h3')?.textContent || 'Section', fields: fieldsOf(element, scope) });

/** Every page, section, text, link and picture of the website, read from the pages themselves as they are before any edit. */
export function listWebsite() {
  const read = (path) => new DOMParser().parseFromString(render(path), 'text/html');
  const home = read('/');
  const list = pages.map(({ path, title, description }) => ({
    path, title, description, name: NAMES[path] || path,
    sections: sectionsOf(read(path).getElementById('main')).map(([id, element]) => section(id, element, path)),
  }));
  const shared = [section('header', home.querySelector('.header'), EVERYWHERE, 'Menu and top line'), section('footer', home.querySelector('.footer'), EVERYWHERE, 'Footer')];
  // The same words twice on a page change together, so the editor says so.
  for (const parts of [...list.map((p) => p.sections), shared]) {
    const times = {};
    for (const { kind, key } of parts.flatMap((s) => s.fields)) times[kind + key] = (times[kind + key] || 0) + 1;
    for (const field of parts.flatMap((s) => s.fields)) field.places = times[field.kind + field.key];
  }
  const pictures = {};
  for (const { fields } of [...list.flatMap((p) => p.sections), ...shared]) {
    for (const { kind, original } of fields) if (kind === 'pictures' && original) pictures[pictureName(original)] = original;
  }
  return { pages: list, shared, pictures: Object.values(pictures) };
}
