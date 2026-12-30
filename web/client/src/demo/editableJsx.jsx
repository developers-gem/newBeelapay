/**
 * Makes the whole website editable without marking up its pages. In a demo build,
 * vite.config.js gives the files in src/website this in place of React's own JSX
 * runtime. Each text, link and picture is then looked up by what the page says
 * originally, and the editor's version is shown if there is one.
 */
import { forwardRef, useContext } from 'react';
import * as runtime from 'react/jsx-runtime';
import { Link, NavLink } from 'react-router-dom';
import { BankCard } from '@beelapay/shared/bank-card';
import { WebsiteContent } from '../website/content.js';
import { isSafeLink, keyOf, linkKey, pictureName } from './websiteContent.js';

const isText = (child) => typeof child === 'string' && child.trim() !== '';
const list = (children) => (Array.isArray(children) ? children : [children]);
const labelOf = (children) => (list(children).find(isText) ?? '').trim();

const Editable = forwardRef(function Editable({ $as, $draw, ...props }, ref) {
  const { content, scope } = useContext(WebsiteContent);
  const { texts = {}, links = {}, pictures = {} } = content;
  const next = ref ? { ...props, ref } : { ...props };
  const word = (child) => {
    const edited = isText(child) ? texts[keyOf(scope, child.trim())] : undefined;
    return edited === undefined ? child : child.replace(child.trim(), () => edited); // keeps the spaces around it
  };
  if ('children' in props) next.children = Array.isArray(props.children) ? props.children.map(word) : word(props.children);
  if (props.placeholder) next.placeholder = word(props.placeholder);
  if ($as === 'img' && pictureName(props.src)) {
    next['data-picture'] = pictureName(props.src);
    next.src = pictures[keyOf(scope, pictureName(props.src))] ?? props.src;
  }
  for (const name of ['to', 'href']) {
    const link = props[name] && links[linkKey(scope, props[name], labelOf(props.children))];
    if (link && isSafeLink(link)) next[name] = link;
  }
  return $draw($as, next);
});

/** Cards, examples and small tools are drawn by the page. Each can give its place to a picture. */
const DRAWINGS = ['till', 'family', 'exchange', 'growth', 'basic-phone', 'live-phone'];
function drawingName(type, { className, kind = 'personal', side }) {
  if (type === BankCard) return `drawing:card-${kind}${side === 'back' ? '-back' : ''}`;
  const name = typeof type === 'string' && typeof className === 'string' && className.replace('family savings', 'savings').split(' ')[0];
  return name === 'savings' || DRAWINGS.includes(name) ? `drawing:${name}` : null;
}
function Drawing({ $name, children }) {
  const { content, scope } = useContext(WebsiteContent);
  const picture = content.pictures?.[keyOf(scope, $name)];
  if (picture) return <img className={$name.startsWith('drawing:card-') ? 'bank-card' : 'photo whole'} src={picture} alt="" data-picture={$name} />;
  return children;
}

function make(draw, type, props, key) {
  const link = type === Link || type === NavLink || type === 'a';
  const drawing = drawingName(type, props);
  if (drawing) return <Drawing key={key} $name={drawing}>{draw(type, { ...props, 'data-picture': drawing })}</Drawing>;
  const editable = link || type === 'img' || ((typeof type === 'string' || type === runtime.Fragment) && (props.placeholder || list(props.children).some(isText)));
  return editable ? draw(Editable, { $as: type, $draw: draw, ...props }, key) : draw(type, props, key);
}

export const Fragment = runtime.Fragment;
export const jsx = (type, props, key) => make(runtime.jsx, type, props, key);
export const jsxs = (type, props, key) => make(runtime.jsxs, type, props, key);
export const jsxDEV = (type, props, key, isStatic) => (isStatic ? jsxs : jsx)(type, props, key);
