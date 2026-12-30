import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../components/Button.jsx';
import { isSafeLink, pictureName } from './websiteContent.js';

const LABEL = 'text-sm font-medium text-ink-700';
const LOOKS = [['', 'White'], ['indigo-pale', 'Pale'], ['mint', 'Mint'], ['indigo', 'Indigo']];

/** One text, link or picture. It takes the focus when someone clicks it in the preview. */
export function Field({ field, value, edited, pages, pictures, picked, onChange }) {
  const box = useRef(null);
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => {
    // Words inside an example are their own field; anywhere else on it means the example itself.
    const isPicture = picked?.picture && field.key.endsWith(`|${picked.picture}`);
    const isIt = picked && (field.kind === 'texts' ? picked.text === latest.current : field.kind === 'pictures' && isPicture);
    if (!isIt) return;
    box.current.scrollIntoView({ block: 'center' });
    box.current.querySelector('input, textarea, button').focus();
  }, [picked, field]);

  return (
    <div ref={box} className={edited ? 'border-l-4 border-mint-ink pl-3' : ''}>
      {field.kind === 'texts' && <TextField name={field.name} value={value} original={field.original} onChange={onChange} />}
      {field.kind === 'links' && <LinkField name={field.name} value={value} pages={pages} onChange={onChange} />}
      {field.kind === 'pictures' && <PictureField name={field.name} value={value} pictures={pictures} drawn={!field.original} optional={!field.original} onChange={onChange} />}
      {field.places > 1 && <p className="mt-1 text-xs text-ink-500">Used in {field.places} sections. They change together.</p>}
    </div>
  );
}

function TextField({ name, value, original = '', onChange }) {
  const long = original.length > 46;
  const Box = long ? 'textarea' : 'input';
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{name}</label>
      <Box id={id} className="input-field mt-1.5" rows={long ? Math.min(7, Math.ceil(original.length / 40) + 1) : undefined} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** A page of the website, or any other address. */
function LinkField({ name, value, pages, onChange }) {
  const id = useId();
  const [other, setOther] = useState(false);
  const known = pages.some((p) => p.path === value);
  const typing = other || !known;
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{name}</label>
      <select id={id} className="input-field mt-1.5" value={typing ? 'other' : value} onChange={(e) => { setOther(e.target.value === 'other'); if (e.target.value !== 'other') onChange(e.target.value); }}>
        {pages.map((p) => <option key={p.path} value={p.path}>{p.name} page</option>)}
        <option value="other">Another address</option>
      </select>
      {typing && <input className="input-field mt-1.5" aria-label={`${name}: address`} value={value} onChange={(e) => onChange(e.target.value)} />}
      {typing && !isSafeLink(value) && <p className="mt-1 text-xs text-danger">Start with https://, mailto:, tel: or /. Until then the old link stays.</p>}
    </div>
  );
}

/** Makes an uploaded picture small enough for a web page. */
async function shrink(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(picture.width, picture.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: picture.width * scale, height: picture.height * scale });
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.82);
}

function PictureField({ name, value, pictures, onChange, optional, drawn }) {
  const [choosing, setChoosing] = useState(false);
  const [problem, setProblem] = useState('');
  const choose = (picture) => {
    onChange(picture);
    setChoosing(false);
    setProblem('');
  };
  const upload = async (e) => {
    try {
      choose(await shrink(e.target.files[0]));
    } catch {
      setProblem('This file could not be opened. Use a JPG, PNG or WebP picture.');
    }
  };
  return (
    <div>
      <p className={LABEL}>Picture{name && <span className="font-normal text-ink-500">: {name}</span>}</p>
      <div className="mt-1.5 flex items-center gap-3">
        {value && <img src={value} alt="" className="h-16 w-20 rounded bg-ink-300 object-contain" />}
        <Button type="button" size="sm" variant="secondary" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{value ? 'Change picture' : drawn ? 'Use a picture instead' : 'Add a picture'}</Button>
        {optional && value && <Button type="button" size="sm" variant="ghost" onClick={() => choose('')}>{drawn ? 'Back to the original' : 'Remove'}</Button>}
      </div>
      {choosing && (
        <div className="mt-3 rounded-md border border-ink-100 bg-white p-3">
          <label className={LABEL}>Upload from this computer
            <input type="file" accept="image/*" className="mt-1.5 block w-full text-sm" onChange={upload} />
          </label>
          <p className={`mt-3 ${LABEL}`}>Or use one from the website</p>
          <div className="mt-1.5 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto">
            {pictures.map((src) => (
              <button key={src} type="button" aria-label={`Use ${pictureName(src).replace(/-/g, ' ')}`} onClick={() => choose(src)} className="rounded border border-ink-100 bg-surface-100 p-1 hover:border-brand-500">
                <img src={src} alt="" loading="lazy" className="h-16 w-full object-contain" />
              </button>
            ))}
          </div>
        </div>
      )}
      {problem && <p role="alert" className="mt-1 text-xs text-danger">{problem}</p>}
    </div>
  );
}

/** Everything in a section made here. */
export function AddedFields({ section, pages, pictures, onChange }) {
  return (
    <>
      <TextField name="Heading" value={section.title} onChange={(title) => onChange({ title })} />
      <label className={LABEL}>Text
        <textarea className="input-field mt-1.5" rows={5} value={section.text} onChange={(e) => onChange({ text: e.target.value })} />
      </label>
      <label className={LABEL}>Background
        <select className="input-field mt-1.5" value={section.look} onChange={(e) => onChange({ look: e.target.value })}>{LOOKS.map(([look, name]) => <option key={look} value={look}>{name}</option>)}</select>
      </label>
      <PictureField value={section.picture} pictures={pictures} optional onChange={(picture) => onChange({ picture })} />
      <TextField name="Button (leave empty for none)" value={section.button} onChange={(button) => onChange({ button })} />
      {section.button && <LinkField name="Button opens" value={section.link} pages={pages} onChange={(link) => onChange({ link })} />}
    </>
  );
}

export function AddQuestion({ questions, onChange }) {
  const [question, setQuestion] = useState(['', '']);
  return (
    <form
      className="grid gap-3 border-t border-ink-100 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onChange([...questions, question]);
        setQuestion(['', '']);
      }}
    >
      <h2 className="text-sm font-semibold text-brand-900">Add a question to Help</h2>
      {questions.map(([q], i) => (
        <p key={`${q}${i}`} className="flex justify-between gap-3 text-sm text-ink-700">{q}<button type="button" className="font-medium text-danger" onClick={() => onChange(questions.filter((_, n) => n !== i))}>Remove</button></p>
      ))}
      <input className="input-field" required aria-label="Question" placeholder="Question" value={question[0]} onChange={(e) => setQuestion([e.target.value, question[1]])} />
      <textarea className="input-field" required rows={3} aria-label="Answer" placeholder="Answer" value={question[1]} onChange={(e) => setQuestion([question[0], e.target.value])} />
      <Button type="submit" size="sm" variant="secondary">Add question</Button>
    </form>
  );
}

/** What search engines and shared links show for a page. */
export function SearchFields({ page, value = {}, onChange }) {
  const set = (name, text) => {
    const { [name]: _, ...rest } = value;
    onChange(text === page[name] ? rest : { ...rest, [name]: text });
  };
  return (
    <details className="border-t border-ink-100 p-4">
      <summary className="cursor-pointer text-sm font-medium text-brand-900">Google and link preview</summary>
      <div className="mt-3 grid gap-4">
        <TextField name="Page title" value={value.title ?? page.title} original={page.title} onChange={(text) => set('title', text)} />
        <TextField name="Description" value={value.description ?? page.description} original={page.description} onChange={(text) => set('description', text)} />
      </div>
    </details>
  );
}
