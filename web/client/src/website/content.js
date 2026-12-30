import { createContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEMO } from '../demo/demoMode.js';
import { readContent } from '../demo/websiteContent.js';
import { useEditorPreview } from '../demo/editorPreview.js';

/** The menu and the footer belong to every page; anything else belongs to the page it is on. */
export const EVERYWHERE = 'everywhere';
const NONE = {};

/** What the website editor changed, and which page is being drawn. */
export const WebsiteContent = createContext({ content: NONE, scope: EVERYWHERE });

/** Demo only for now: a normal build always shows what is written in the pages. */
function useDemoContent() {
  const navigate = useNavigate();
  const [content, setContent] = useState(NONE); // the built page first, so it matches its HTML
  useEffect(() => {
    setContent(readContent());
    const listen = ({ data, source }) => {
      if (source !== window.parent || !data?.beelapayContent) return;
      setContent(data.beelapayContent);
      if (data.path && data.path !== listen.path) navigate(data.path);
      listen.path = data.path;
    };
    const reread = () => setContent(readContent()); // published from another tab
    window.addEventListener('message', listen);
    window.addEventListener('storage', reread);
    if (window.parent !== window) window.parent.postMessage('beelapay-content?', '*');
    return () => {
      window.removeEventListener('message', listen);
      window.removeEventListener('storage', reread);
    };
    // Only once: `navigate` changes with every page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEditorPreview(content);
  return content;
}

export const useWebsiteContent = DEMO ? useDemoContent : () => NONE;
