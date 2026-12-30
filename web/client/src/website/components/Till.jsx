import React from 'react';

// A QR-like pattern: the three corner markers and fixed filler. Deliberately not a scannable code.
const cells = [];
const inCorner = (x, y) => (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
for (let y = 0; y < 21; y += 1) {
  for (let x = 0; x < 21; x += 1) {
    if (!inCorner(x, y) && (x * 7 + y * 11 + ((x * y) % 5) * 3) % 5 < 2) cells.push(`M${x} ${y}h1v1h-1z`);
  }
}
const marker = (x, y) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;

export function Till() {
  return (
    <div className="till" role="img" aria-label="A payment request for 8,200 pounds shown as a QR code, now paid">
      <div aria-hidden="true">
        <p>Konyo Market</p>
        <strong>8,200.00 <small>SSP</small></strong>
        <svg viewBox="0 0 21 21" shapeRendering="crispEdges"><path fillRule="evenodd" d={[marker(0, 0), marker(14, 0), marker(0, 14), ...cells].join('')} /></svg>
        <p className="paid">Paid by Nyandeng</p>
      </div>
    </div>
  );
}
