import React from 'react';
import logo from '../brand/logo.svg';
import logoWhite from '../brand/logo-white.svg';
import mark from '../brand/mark.svg';
import markWhite from '../brand/mark-white.svg';

const ON_DARK = { ink: '#fff', logo: logoWhite, mark: markWhite, markOpacity: 0.17, chip: '#d5d1ec' };

/** Every ground is the brand indigo or a shade of it; no other colour is used on a card. */
export const CARD_STYLES = {
  anaya: { label: 'Anaya', ground: '#eeecf9', ink: '#30257f', logo, mark, markOpacity: 0.14, chip: '#c3bce6', holder: 'ANAYA DENG' },
  personal: { label: 'Personal', ground: '#30257f', ...ON_DARK, holder: 'NYANDENG DENG' },
  entrepreneurs: { label: 'Entrepreneurs', ground: '#1b1740', ...ON_DARK, holder: 'NYANDENG DENG', businessName: 'DENG TRADING' },
  family: { label: 'Family', ground: '#5d52b1', ...ON_DARK, holder: 'ACHOL DENG' },
};

/**
 * A BeelaPay Card at true proportions: 10 units = 1 mm on an ISO ID-1 card
 * (85.6 × 54 mm). Without `holder` it shows sample details; the sample number
 * is deliberately impossible. `last4` is for the app only: the printed card
 * keeps its number on the back. `artwork` marks the areas the issuer and
 * card network will fill.
 */
export function BankCard({ kind = 'personal', side = 'front', holder, businessName, last4, artwork = false, className = '', ...rest }) {
  const style = CARD_STYLES[kind];
  const names = holder ? { holder: holder.toUpperCase(), businessName: businessName?.toUpperCase() } : {};
  return (
    <svg {...rest} className={`bank-card ${className}`} viewBox="0 0 856 540" role="img" aria-label={`BeelaPay ${style.label} Card, ${last4 ? `ending ${last4}` : side}`}>
      <rect width="856" height="540" fill={style.ground} />
      {side === 'front' ? <Front {...style} {...names} last4={last4} artwork={artwork} /> : <Back {...style} artwork={artwork} />}
    </svg>
  );
}

function Front({ label, ink, logo: logoFile, mark: markFile, markOpacity, chip, holder, businessName, last4, artwork }) {
  return (
    <>
      {/* The logo's hexagon, enlarged to run off the right of the card. */}
      <image href={markFile} x="330" y="-150" width="720" height="840" opacity={markOpacity} />
      <image href={logoFile} x="54" y="44" width="265" height="80" />
      <text x="808" y="82" textAnchor="end" fill={ink} fontSize="27" fontWeight="600">{label}</text>
      <Chip fill={chip} />
      <g fill="none" stroke={ink} strokeWidth="7" strokeLinecap="round" transform="translate(196 262)">
        <path d="M0 -14a28 28 0 0 1 0 28" />
        <path d="M16 -27a54 54 0 0 1 0 54" />
        <path d="M32 -40a80 80 0 0 1 0 80" />
      </g>
      <g fill={ink} fontWeight="600">
        {/* A long name is squeezed to fit rather than cut off. */}
        <text x="58" y={businessName ? 448 : 484} fontSize="30" letterSpacing="1.5" {...fit(holder, 24)}>{holder}</text>
        {businessName && <text x="58" y="486" fontSize="24" letterSpacing="1.2" {...fit(businessName, 30)}>{businessName}</text>}
        {last4 && <text x="808" y="484" textAnchor="end" fontSize="34" letterSpacing="3">•••• {last4}</text>}
      </g>
      {artwork && <Reserved x={628} y={402} width={180} height={96} ink={ink} lines={['Card network', 'logo']} />}
    </>
  );
}

const fit = (text, maxLetters) => (text.length > maxLetters ? { textLength: 520, lengthAdjust: 'spacingAndGlyphs' } : {});

function Back({ ink, mark: markFile, markOpacity, artwork }) {
  return (
    <>
      <image href={markFile} x="-300" y="-150" width="720" height="840" opacity={markOpacity / 2} />
      <rect y="46" width="856" height="112" fill="#0f0b2e" />
      <g fill={ink}>
        <text x="58" y="268" fontSize="50" fontWeight="600" letterSpacing="4">0000 0000 0000 0000</text>
        <text x="58" y="322" fontSize="21">Expires</text>
        <text x="58" y="358" fontSize="31" fontWeight="600">00/00</text>
        <text x="236" y="322" fontSize="21">Security code</text>
        <text x="236" y="358" fontSize="31" fontWeight="600">000</text>
        <text x="58" y="444" fontSize="21">Lost this card? Freeze it in the BeelaPay app straight away.</text>
        {!artwork && <text x="58" y="478" fontSize="21">Found this card? Please contact BeelaPay.</text>}
      </g>
      {artwork && <Reserved x={58} y={466} width={740} height={48} ink={ink} lines={['Issuing bank’s legal wording and support number']} />}
    </>
  );
}

function Chip({ fill }) {
  return (
    <g transform="translate(58 214)">
      <rect width="118" height="94" rx="16" fill={fill} />
      <path d="M0 31h38M0 63h38M80 31h38M80 63h38M38 0v94M80 0v94M38 47h42" stroke="#5d52b1" strokeWidth="3" fill="none" />
    </g>
  );
}

function Reserved({ x, y, width, height, ink, lines }) {
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx="10" fill="none" stroke={ink} strokeWidth="2.5" strokeDasharray="9 8" />
      {lines.map((line, i) => (
        <text key={line} x={x + width / 2} y={y + height / 2 + 7 + (i - (lines.length - 1) / 2) * 27} textAnchor="middle" fill={ink} fontSize="21">{line}</text>
      ))}
    </g>
  );
}
