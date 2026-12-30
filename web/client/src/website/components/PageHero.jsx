import React from 'react';

export function PageHero({ title, children, visual, action }) {
  return (
    <section className={`page-hero${visual ? ' has-visual' : ''}`}>
      <div className="wrap">
        <div>
          <h1>{title}</h1>
          <p>{children}</p>
          {action}
        </div>
        {visual}
      </div>
    </section>
  );
}
