import React from 'react';
import train from '../photos/vision.webp';

/** The client's vision and mission statement, with the artwork from their poster. */
export function Vision() {
  return (
    <section className="band vision" id="vision">
      <div className="wrap">
        <div>
          <h2>Our vision and mission</h2>
          <p className="slogan"><span>Beyond Borders.</span> <span>Beyond Payments.</span> <span>Powering Africa.</span></p>
          <p><strong>The African payment gateway train has left the station.</strong></p>
          <p>We want to be of continental significance, connecting economic growth with the digital economy of the future.</p>
        </div>
        <img src={train} alt="A BeelaPay train leaving a station, beside a map of Africa joined up by lines of light" width="1055" height="931" loading="lazy" />
      </div>
    </section>
  );
}
