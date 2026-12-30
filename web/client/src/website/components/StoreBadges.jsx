import React from 'react';
import { Link } from 'react-router-dom';
import appStore from '../photos/app-store.svg';
import googlePlay from '../photos/google-play.svg';
import { site } from '../site.js';

/** The two stores' own badges. Until the app is published there, they go to `to` on this website. */
export function StoreBadges({ to = '/phone-app#download' }) {
  const badges = [
    [site.androidAppUrl, <img key="android" src={googlePlay} alt="Get it on Google Play" width="180" height="53" />],
    [site.iphoneAppUrl, <img key="iphone" src={appStore} alt="Download on the App Store" width="180" height="53" />],
  ];
  return (
    <div className="stores">
      {badges.map(([href, badge]) => (href ? <a key={badge.key} href={href}>{badge}</a> : <Link key={badge.key} to={to}>{badge}</Link>))}
    </div>
  );
}
