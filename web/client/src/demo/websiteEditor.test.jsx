import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EVERYWHERE, WebsiteContent } from '../website/content.js';
import { pages } from '../website/routes.jsx';
import { Header } from '../website/components/Header.jsx';
import { Footer } from '../website/components/Footer.jsx';
import { listWebsite } from './websiteList.js';

const website = listWebsite();
const draw = (path, scope, content, children) => render(
  <MemoryRouter initialEntries={[path]}><WebsiteContent.Provider value={{ content, scope }}>{children}</WebsiteContent.Provider></MemoryRouter>,
).container;

/** Changes every field at once and checks that each change shows. */
function changeAll(listed, path, scope, children) {
  const fields = listed.filter((f, i) => listed.findIndex((other) => other.kind === f.kind && other.key === f.key) === i); // the same words twice change together
  const content = { texts: {}, links: {}, pictures: {} };
  const value = { texts: (i) => `Edited ${i}.`, links: (i) => `/edited-${i}`, pictures: (i) => `/edited-${i}.webp` };
  const isDrawing = ({ key }) => key.includes('|drawing:');
  const drawings = {}; // changed apart: a picture in its place takes the example's words with it
  fields.forEach((f, i) => { (isDrawing(f) ? drawings : content[f.kind])[f.key] = value[f.kind](i); });
  const html = draw(path, scope, content, children).innerHTML + draw(path, scope, { pictures: drawings }, children).innerHTML;
  return fields.filter(({ kind }, i) => !html.includes(value[kind](i))).map((f) => `${f.kind} ${f.key}`);
}

describe('website editor', () => {
  it('lists every page with its sections', () => {
    expect(website.pages.map((p) => p.path)).toEqual(pages.map((p) => p.path));
    for (const page of website.pages) {
      expect(page.sections.length).toBeGreaterThan(1);
      expect(page.name).not.toContain('/');
    }
  });

  it.each(website.pages.map((p) => [p.path, p]))('changes every text, link and picture on %s', (path, page) => {
    const { Component } = pages.find((p) => p.path === path);
    expect(changeAll(page.sections.flatMap((s) => s.fields), path, path, <Component />)).toEqual([]);
  });

  it.each(website.pages.map((p) => [p.path, p]))('leaves no picture or drawing out on %s', (path, page) => {
    const { Component } = pages.find((p) => p.path === path);
    const everything = Object.fromEntries(page.sections.flatMap((s) => s.fields).filter((f) => f.kind === 'pictures').map((f) => [f.key, '/replaced.webp']));
    const drawn = draw(path, path, { pictures: everything }, <Component />);
    expect([...drawn.querySelectorAll('img')].filter((img) => img.getAttribute('src') !== '/replaced.webp')).toEqual([]);
    expect([...drawn.querySelectorAll('svg, canvas, video, iframe')].map((e) => e.outerHTML.slice(0, 120))).toEqual([]);
  });

  it('changes the menu and the footer', () => {
    expect(changeAll(website.shared.flatMap((s) => s.fields), '/', EVERYWHERE, <><Header /><Footer /></>)).toEqual([]);
  });

  it('never uses a link that could run a script', () => {
    const { key } = website.shared[0].fields.find((f) => f.kind === 'links');
    expect(draw('/', EVERYWHERE, { links: { [key]: 'javascript:alert(1)' } }, <Header />).innerHTML).not.toContain('javascript:');
  });
});
