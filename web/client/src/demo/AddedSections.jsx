import React, { useLayoutEffect } from 'react';
import { Action } from '../website/components/Action.jsx';
import { DEMO } from './demoMode.js';
import { isSafeLink } from './websiteContent.js';

/** Sections made in the website editor. */
export function AddedSections({ sections = [] }) {
  return sections.map(({ id, look, title, text, picture, button, link }) => (
    <section key={id} className={`band ${look}`} data-added={id}>
      <div className={picture ? 'wrap split' : 'wrap added'}>
        {picture && <img className="photo" src={picture} alt="" />}
        <div>
          <h2>{title}</h2>
          {text.split(/\n+/).filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}
          {button && isSafeLink(link) && <Action to={link} kind={look === 'indigo' ? 'light' : 'solid'}>{button}</Action>}
        </div>
      </div>
    </section>
  ));
}

/** A page's sections with their names: s0, s1… for the page's own, and the editor's name for an added one. */
export function sectionsOf(main) {
  let own = 0;
  return [...main.children].map((element) => {
    if (element.dataset.added) return [element.dataset.added, element];
    own += 1;
    return [`s${own - 1}`, element];
  });
}

/** Puts the sections in the editor's order and hides the hidden ones. */
function useDemoArrangement(main, path, content) {
  useLayoutEffect(() => {
    const { order = [], hidden = [] } = content.sections?.[path] || {};
    main.current.style.cssText = order.length ? 'display: flex; flex-direction: column' : '';
    sectionsOf(main.current).forEach(([id, { style }], i) => {
      const place = order.indexOf(id);
      style.order = order.length ? (place < 0 ? order.length + i : place) : '';
      style.display = hidden.includes(id) ? 'none' : '';
    });
  }, [main, path, content]);
}
const useBrowserArrangement = typeof window === 'undefined' ? () => {} : useDemoArrangement; // nothing to move while pages are being built
export const useArrangement = DEMO ? useBrowserArrangement : () => {};
