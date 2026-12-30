import React from 'react';
import { Action } from '../components/Action.jsx';
import { PageHero } from '../components/PageHero.jsx';

export function NotFound() {
  return <PageHero title="We can’t find that page" action={<Action to="/" kind="light">Go to the home page</Action>}>The address may be wrong, or the page may have moved.</PageHero>;
}
