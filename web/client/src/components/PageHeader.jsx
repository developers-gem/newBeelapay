import React from 'react';

/**
 * Consistent page header: title, one-line description, optional right-hand
 * actions (a "New X" button, a date-range picker, etc). Before this
 * existed every page hand-rolled its own `<h1 className="text-2xl ...">`
 * block with slightly different spacing/typography — small drift that
 * added up across 25+ pages.
 */
export function PageHeader({ title, description, actions, eyebrow }) {
  return (
    <div className="page-header animate-fade-in">
      <div>
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-wider text-mint-ink">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-subtitle mt-1 max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export default PageHeader;
