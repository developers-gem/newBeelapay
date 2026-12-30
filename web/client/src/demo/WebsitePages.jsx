import React, { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell.jsx';
import { Badge } from '../components/Badge.jsx';
import { Button } from '../components/Button.jsx';
import { LoadingState } from '../components/States.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useToast } from '../components/Toast.jsx';
import { websiteUrl } from './addresses.js';
import { AddedFields, AddQuestion, Field, SearchFields } from './websiteFields.jsx';
import { readContent, saveContent } from './websiteContent.js';

const HEIGHT = 780;
const SCREENS = { Computer: 1280, Phone: 390 };
const tidy = (value) => (value && typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length ? undefined : value);

/** The CMS: every page and section of the website, with the real website beside it. */
export function WebsitePages() {
  const { showToast } = useToast();
  const [website, setWebsite] = useState(null); // everything there is to edit, sent by the website itself (websiteList.js)
  const [draft, setDraft] = useState(readContent);
  const [saved, setSaved] = useState(draft);
  const [path, setPath] = useState('/');
  const [open, setOpen] = useState('s0');
  const [screen, setScreen] = useState('Computer');
  const [picked, setPicked] = useState(null);
  const [width, setWidth] = useState(0);
  const frame = useRef(null);
  const box = useRef(null);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);

  // The preview may load after the first message, so the website also asks for the content when it starts.
  const send = () => frame.current?.contentWindow?.postMessage({ beelapayContent: draft, path, beelapayEditing: true, section: open }, '*');
  useEffect(send);
  useEffect(() => {
    const listen = ({ data, source }) => {
      if (source !== frame.current?.contentWindow) return;
      if (data === 'beelapay-content?') send();
      if (data?.beelapayList) setWebsite(data.beelapayList);
      if (data?.beelapayPick) {
        setOpen(data.beelapayPick.section);
        setPicked(data.beelapayPick);
      }
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  });
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const page = website?.pages.find((p) => p.path === path);
  const arrangement = { order: [], hidden: [], added: [], ...draft.sections?.[path] };
  const all = page ? [...page.sections, ...arrangement.added.map((a) => ({ ...a, added: true, fields: [] }))] : [];
  const { order } = arrangement;
  const sections = order.length ? [...all].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : all;

  const patch = (group, key, value) => setDraft((now) => {
    const { [key]: _, ...rest } = now[group] || {};
    const next = tidy(value) === undefined ? rest : { ...rest, [key]: value };
    const { [group]: __, ...others } = now;
    return tidy(next) ? { ...others, [group]: next } : others;
  });
  const arrange = (change) => patch('sections', path, { ...arrangement, ...change });
  const valueOf = ({ kind, key, original }) => draft[kind]?.[key] ?? original;
  const change = ({ kind, key, original }, value) => patch(kind, key, value === original ? undefined : value);
  const titleOf = (section) => {
    if (section.added) return section.title;
    const heading = section.fields.find((f) => f.kind === 'texts' && f.original === section.title.trim());
    return (heading && valueOf(heading)) || section.title;
  };
  const isEdited = (section) => section.fields.some((f) => draft[f.kind]?.[f.key] !== undefined);
  const reset = (section) => section.fields.forEach((f) => patch(f.kind, f.key, undefined));
  const move = (index, by) => {
    const ids = sections.map((s) => s.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    arrange({ order: ids });
  };
  const addAfter = (index) => {
    const id = `a${Date.now()}`;
    const ids = sections.map((s) => s.id);
    ids.splice(index + 1, 0, id);
    arrange({ order: ids, added: [...arrangement.added, { id, look: '', title: 'New section', text: 'Write what this section says.', picture: '', button: '', link: '/contact' }] });
    setOpen(id);
  };
  const remove = (id) => arrange({ order: order.filter((x) => x !== id), hidden: arrangement.hidden.filter((x) => x !== id), added: arrangement.added.filter((a) => a.id !== id) });
  const toggle = (id) => arrange({ hidden: arrangement.hidden.includes(id) ? arrangement.hidden.filter((x) => x !== id) : [...arrangement.hidden, id] });
  const publish = () => {
    saveContent(draft);
    setSaved(draft);
    showToast({ tone: 'success', message: 'Published. The website shows it now.' });
  };

  const row = (section, index) => {
    const isOpen = open === section.id;
    const hidden = arrangement.hidden.includes(section.id);
    const own = index !== undefined; // the menu and the footer stay where they are
    const name = titleOf(section);
    return (
      <li key={section.id} className={isOpen ? 'bg-surface-50' : ''}>
        <div className="flex items-center gap-1 pr-2">
          <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : section.id)} className="min-w-0 flex-1 px-4 py-3 text-left text-sm font-medium text-brand-900">
            <span className={`block truncate ${hidden ? 'text-ink-500 line-through' : ''}`}>{name}</span>
            {(hidden || section.added || isEdited(section)) && <span className="text-xs font-normal text-ink-500">{[hidden && 'Hidden', section.added && 'Added', isEdited(section) && 'Changed'].filter(Boolean).join(', ')}</span>}
          </button>
          {own && (
            <>
              <button type="button" className="h-9 w-8 rounded text-ink-700 hover:bg-surface-100 disabled:opacity-30" aria-label={`Move “${name}” up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
              <button type="button" className="h-9 w-8 rounded text-ink-700 hover:bg-surface-100 disabled:opacity-30" aria-label={`Move “${name}” down`} disabled={index === sections.length - 1} onClick={() => move(index, 1)}>↓</button>
              <button type="button" className="h-9 w-12 rounded text-xs font-medium text-brand-700 hover:bg-surface-100" aria-label={`${hidden ? 'Show' : 'Hide'} “${name}”`} onClick={() => toggle(section.id)}>{hidden ? 'Show' : 'Hide'}</button>
            </>
          )}
        </div>
        {isOpen && (
          <div className="grid gap-4 px-4 pb-5 pt-1">
            {section.added
              ? <AddedFields section={section} pages={website.pages} pictures={website.pictures} onChange={(next) => arrange({ added: arrangement.added.map((a) => (a.id === section.id ? { ...a, ...next } : a)) })} />
              : section.fields.map((field) => <Field key={`${field.kind}${field.key}`} field={field} value={valueOf(field)} edited={draft[field.kind]?.[field.key] !== undefined} pages={website.pages} pictures={website.pictures} picked={picked} onChange={(value) => change(field, value)} />)}
            <div className="flex flex-wrap gap-2">
              {own && <Button type="button" size="sm" variant="secondary" onClick={() => addAfter(index)}>Add a section below</Button>}
              {section.added && <Button type="button" size="sm" variant="ghost" onClick={() => remove(section.id)}>Delete section</Button>}
              {isEdited(section) && <Button type="button" size="sm" variant="ghost" onClick={() => reset(section)}>Back to the original</Button>}
            </div>
          </div>
        )}
      </li>
    );
  };

  const scale = Math.min(1, width / SCREENS[screen]);
  return (
    <AppShell>
      <PageHeader
        title="Website pages"
        description="Every page and section of the website. Click anything in the preview, or choose a section, then change it."
        actions={(
          <>
            <Badge tone={changed ? 'warning' : 'success'}>{changed ? 'Not published' : 'Published'}</Badge>
            {changed && <Button variant="secondary" onClick={() => setDraft(saved)}>Undo changes</Button>}
            <Button disabled={!changed} onClick={publish}>Publish</Button>
          </>
        )}
      />
      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="card !p-0 xl:max-h-[830px] xl:overflow-y-auto">
          <label className="block border-b border-ink-100 p-4 text-sm font-medium text-ink-700">Page
            <select className="input-field mt-1.5" value={path} disabled={!website} onChange={(e) => { setPath(e.target.value); setOpen('s0'); }}>
              {(website?.pages || [{ path: '/', name: 'Home' }]).map((p) => <option key={p.path} value={p.path}>{p.name}</option>)}
            </select>
          </label>
          {!page && <LoadingState label="Reading the website…" />}
          {page && (
            <>
              <h2 className="px-4 pt-4 text-xs font-semibold uppercase tracking-wider text-ink-500">Sections on this page</h2>
              <ul className="divide-y divide-ink-100">{sections.map(row)}</ul>
              {path === '/help' && <AddQuestion questions={draft.questions || []} onChange={(questions) => setDraft({ ...draft, questions })} />}
              <h2 className="border-t border-ink-100 px-4 pt-4 text-xs font-semibold uppercase tracking-wider text-ink-500">On every page</h2>
              <ul className="divide-y divide-ink-100">{website.shared.map((section) => row(section))}</ul>
              <SearchFields page={page} value={draft.search?.[path]} onChange={(value) => patch('search', path, value)} />
            </>
          )}
        </div>
        <div className="overflow-hidden rounded-lg border border-ink-300 bg-white">
          <div className="flex items-center justify-between gap-3 border-b border-ink-100 bg-surface-100 px-4 py-2 text-sm text-ink-700">
            <span>Preview: {page?.name || 'Home'}</span>
            <span role="group" aria-label="Preview size" className="flex gap-1">
              {Object.keys(SCREENS).map((name) => <button key={name} type="button" aria-pressed={screen === name} onClick={() => setScreen(name)} className="rounded px-3 py-1.5 font-medium aria-pressed:bg-brand-700 aria-pressed:text-white">{name}</button>)}
            </span>
          </div>
          <div ref={box} className="overflow-hidden" style={{ height: HEIGHT }}>
            <iframe ref={frame} title="Website preview" src={websiteUrl('/')} onLoad={send} className="block max-w-none origin-top-left" style={{ width: SCREENS[screen], height: HEIGHT / scale, transform: `scale(${scale})`, marginInline: screen === 'Phone' ? Math.max(0, (width - SCREENS.Phone) / 2) : 0 }} />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
