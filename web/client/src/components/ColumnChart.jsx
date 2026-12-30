import React, { useState } from 'react';

/** One value per day or month. The value of the last column shows until another is pointed at or focused. */
export function ColumnChart({ values, labels, format = (v) => v.toLocaleString('en'), height = 160, label }) {
  const [active, setActive] = useState(values.length - 1);
  const max = Math.max(1, ...values);
  const every = Math.ceil(labels.length / 7); // room for about seven labels
  return (
    <figure aria-label={label}>
      <figcaption className="text-sm text-ink-500">
        <span className="figure mr-2 text-xl font-semibold text-brand-900">{format(values[active] ?? 0)}</span>
        {labels[active]}
      </figcaption>
      <div className="mt-3 flex items-end gap-[3px]" style={{ height }} onMouseLeave={() => setActive(values.length - 1)}>
        {values.map((v, i) => (
          <button
            key={labels[i]}
            type="button"
            aria-label={`${labels[i]}: ${format(v)}`}
            className="flex h-full min-w-0 flex-1 items-end justify-center rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
          >
            <span className={`block w-full max-w-[34px] rounded-t-md transition ${i === active ? 'bg-brand-700' : 'bg-brand-300'}`} style={{ height: `${Math.max(2, (v / max) * 100)}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px] text-center text-xs text-ink-500" aria-hidden="true">
        {labels.map((l, i) => <span key={l} className="min-w-0 flex-1 whitespace-nowrap">{(labels.length - 1 - i) % every === 0 ? l : ''}</span>)}
      </div>
    </figure>
  );
}
