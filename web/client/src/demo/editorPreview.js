import { useEffect, useRef } from 'react';
import { sectionsOf } from './AddedSections.jsx';

const STYLE = `
  main > *, .header, .footer { cursor: pointer; }
  main > :hover, .header:hover, .footer:hover { outline: 3px dashed #0a6b45; outline-offset: -3px; }
  main > [data-chosen], .header[data-chosen], .footer[data-chosen] { outline: 4px solid #0a6b45; outline-offset: -4px; }`;
const parts = () => [['header', document.querySelector('.header')], ...sectionsOf(document.getElementById('main')), ['footer', document.querySelector('.footer')]];
const tell = (message) => window.parent.postMessage(message, '*');

/**
 * The website's side of the editor. Inside the editor's preview it lists what can be
 * edited, shows which section is open, and turns a click into "edit this".
 */
export function useEditorPreview(content) {
  const editing = useRef(false);
  const chosen = useRef(null);
  const show = (move) => parts().forEach(([id, element]) => {
    element.toggleAttribute('data-chosen', id === chosen.current);
    if (move && id === chosen.current) window.scrollBy({ top: element.getBoundingClientRect().top - 120, behavior: 'smooth' }); // scrollIntoView would move the editor around it too
  });

  useEffect(() => {
    const start = async () => {
      editing.current = true;
      document.head.append(Object.assign(document.createElement('style'), { textContent: STYLE }));
      const { listWebsite } = await import('./websiteList.js');
      tell({ beelapayList: listWebsite() });
    };
    const listen = ({ data, source }) => {
      if (source !== window.parent || !data?.beelapayEditing) return;
      if (!editing.current) start();
      const move = data.section !== chosen.current;
      chosen.current = data.section;
      setTimeout(() => show(move), 60); // after the page it belongs to is drawn
    };
    const pick = (event) => {
      if (!editing.current) return;
      const found = parts().find(([, element]) => element.contains(event.target));
      if (!found) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type !== 'click') return;
      const words = [...event.target.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim());
      chosen.current = found[0];
      show(false);
      tell({ beelapayPick: { section: found[0], text: words?.nodeValue.trim(), picture: event.target.closest('[data-picture]')?.dataset.picture } });
    };
    window.addEventListener('message', listen);
    for (const type of ['click', 'submit']) document.addEventListener(type, pick, true);
    return () => {
      window.removeEventListener('message', listen);
      for (const type of ['click', 'submit']) document.removeEventListener(type, pick, true);
    };
  }, []);

  useEffect(() => {
    if (editing.current) show(false);
  }, [content]);
}
