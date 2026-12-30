import React, { useEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import '@fontsource-variable/noto-sans';
import './styles.css';
import { NOT_FOUND, pages } from './routes.jsx';
import { DEMO } from '../demo/demoMode.js';
import { AddedSections, useArrangement } from '../demo/AddedSections.jsx';
import { EVERYWHERE, WebsiteContent, useWebsiteContent } from './content.js';
import { Header } from './components/Header.jsx';
import { Footer } from './components/Footer.jsx';

export function App() {
  const { pathname, hash } = useLocation();
  const path = pathname.replace(/(.)\/$/, '$1');

  const content = useWebsiteContent();
  const main = useRef(null);
  useArrangement(main, path, content);

  useEffect(() => {
    document.title = content.search?.[path]?.title || (pages.find((p) => p.path === path) || NOT_FOUND).title;
  }, [path, content]);

  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [path, hash]);

  return (
    <WebsiteContent.Provider value={{ content, scope: EVERYWHERE }}>
      <a className="skip" href="#main">Skip to content</a>
      <Header key={path} />
      <main id="main" ref={main}>
        <WebsiteContent.Provider value={{ content, scope: path }}>
          <Routes>
            {pages.map(({ path: p, Component }) => <Route key={p} path={p} element={<Component />} />)}
            <Route path="*" element={<NOT_FOUND.Component />} />
          </Routes>
          {DEMO && <AddedSections sections={content.sections?.[path]?.added} />}
        </WebsiteContent.Provider>
      </main>
      <Footer />
    </WebsiteContent.Provider>
  );
}
