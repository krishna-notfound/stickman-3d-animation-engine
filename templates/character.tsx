/** NAME: say in one line who this is. See it with: npm run shot -- NAME */
import React from 'react';
import { character } from '../engine';
import { Showcase } from '../demo/Showcase';

export const DESIGN = character({
  build: 'normal',                                                    // normal tall short round thin kid boss
  hair: { style: 'curly', color: '#7c4526' },
  wear: [
    { style: 'checked shirt', color: '#2f7f6b', accent: '#1d5a4b' },
    { style: 'trousers', color: '#4a4038' },
    { style: 'straw hat', color: '#e8c46a', accent: '#2f7f6b' },
    { style: 'boots', color: '#5a3a28' },
  ],
});

export const demo = { id: 'NAME', width: 1600, height: 1200, frames: 60, component: () => <Showcase look={DESIGN} /> };
