import React from 'react';
import { Link } from 'react-router-dom';
import { primaryAction } from '../site.js';

/** A button-styled link: `to` stays on the website, `href` leaves it. */
export function Action({ to, href, children, kind = 'solid' }) {
  const className = `button ${kind}`;
  return to ? <Link className={className} to={to}>{children}</Link> : <a className={className} href={href}>{children}</a>;
}

export function PrimaryAction({ kind }) {
  return <Action to={primaryAction.to} href={primaryAction.href} kind={kind}>{primaryAction.label}</Action>;
}
