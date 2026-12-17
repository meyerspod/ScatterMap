// Simple line icons, drawn on a 48x48 grid. Each entry is the inner SVG markup.
// They use currentColor so a card can tint them.
'use strict';

var ICONS = {
  sun: '<circle cx="24" cy="24" r="8"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M9.9 9.9l4.2 4.2M33.9 33.9l4.2 4.2M9.9 38.1l4.2-4.2M33.9 14.1l4.2-4.2"/>',
  moon: '<path d="M34 31A14 14 0 1 1 19 10a11 11 0 0 0 15 21z"/>',
  star: '<polygon points="24,8 28.4,18.9 40.2,19.8 31.1,27.3 34,38.8 24,32.5 14,38.8 16.9,27.3 7.8,19.8 19.6,18.9"/>',
  toothbrush: '<rect x="26" y="10" width="16" height="7" rx="2"/><path d="M29 10V5M33 10V5M37 10V5M30 17L11 40"/>',
  shirt: '<path d="M17 8L9 13 5 22l7 3 2-4v19h20V21l2 4 7-3-4-9-8-5c-2 4-12 4-14 0z"/>',
  bed: '<path d="M5 38V12M5 30h38v8M43 30v-5a4 4 0 0 0-4-4H22v9"/><rect x="9" y="22" width="9" height="6" rx="3"/>',
  book: '<path d="M24 12c-5-4-13-4-18-2v28c5-2 13-2 18 2 5-4 13-4 18-2V10c-5-2-13-2-18 2zM24 12v28"/>',
  bowl: '<path d="M6 22h36c0 10-8 16-18 16S6 32 6 22zM18 42h12M18 16c0-3 3-3 3-6M27 16c0-3 3-3 3-6"/>',
  backpack: '<path d="M14 18a10 10 0 0 1 20 0v22a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2zM20 9a4 4 0 0 1 8 0M18 28h12v8H18z"/>',
  shoes: '<path d="M5 34V24c0-3 3-4 5-2 4 3 8 3 11-1l3-3c4 4 10 8 17 10 2 1 3 3 3 6zM5 34h39v4H5zM23 24l3 3M19 26l3 3"/>',
  bath: '<path d="M4 24h40v4c0 7-6 12-13 12H17C10 40 4 35 4 28zM12 40l-2 4M36 40l2 4M10 24V11a4 4 0 0 1 8 0"/><circle cx="26" cy="17" r="2"/><circle cx="32" cy="12" r="2.5"/><circle cx="36" cy="19" r="1.5"/>',
  toys: '<rect x="6" y="26" width="16" height="16" rx="2"/><rect x="26" y="26" width="16" height="16" rx="2"/><rect x="16" y="8" width="16" height="16" rx="2"/>',
  wash: '<path d="M24 6S12 20 12 29a12 12 0 0 0 24 0C36 20 24 6 24 6z"/>',
  drink: '<path d="M12 8h24l-3 34H15zM13.5 20h21"/>',
  pencil: '<path d="M8 40l2-9L32 9l7 7-22 22zM28 13l7 7M10 31l7 7"/>',
  paw: '<ellipse cx="24" cy="33" rx="9" ry="7"/><circle cx="11" cy="22" r="4"/><circle cx="19" cy="13" r="4"/><circle cx="29" cy="13" r="4"/><circle cx="37" cy="22" r="4"/>',
  plate: '<circle cx="26" cy="25" r="15"/><circle cx="26" cy="25" r="9"/><path d="M6 8v12M4 8v7a2 2 0 0 0 4 0V8M6 20v20"/>',
  toilet: '<rect x="10" y="6" width="12" height="14" rx="2"/><path d="M8 22h32c0 8-6 12-12 12l2 8H16l2-8c-6-1-10-6-10-12z"/>',
  comb: '<ellipse cx="18" cy="18" rx="11" ry="9"/><path d="M26 25l14 15"/><circle cx="14" cy="15" r="1"/><circle cx="20" cy="14" r="1"/><circle cx="16" cy="21" r="1"/><circle cx="22" cy="20" r="1"/>',
  broom: '<path d="M32 4l-8 20M12 24h20l6 18H6zM14 30l-2 12M22 30v12M30 30l2 12"/>',
  trophy: '<path d="M16 8h16v10a8 8 0 0 1-16 0zM16 12h-6a5 5 0 0 0 6 8M32 12h6a5 5 0 0 1-6 8M24 26v8M18 34h12v6H18z"/>',
  gift: '<rect x="8" y="20" width="32" height="22" rx="1"/><rect x="6" y="14" width="36" height="7" rx="1"/><path d="M24 14v28M24 14c-4-8-12-6-8 0M24 14c4-8 12-6 8 0"/>',
  apple: '<path d="M24 14c-6-5-16-2-15 10 1 12 9 19 15 15 6 4 14-3 15-15 1-12-9-15-15-10zM24 14c0-4 2-7 5-8M27 10c3-3 7-3 9-1-2 3-6 3-9 1z"/>',
  coat: '<path d="M17 7l-9 5-2 28h7l1-16v18h20V24l1 16h7l-2-28-9-5-7 7zM24 14v28"/>',
  music: '<path d="M18 36V10l20-4v26"/><circle cx="14" cy="36" r="4"/><circle cx="34" cy="32" r="4"/>',
  check: '<path d="M10 25l10 10 18-22"/>',
  timer: '<circle cx="24" cy="27" r="15"/><path d="M24 27v-9M20 6h8M24 6v6"/>',
  heart: '<path d="M24 40C10 30 6 22 8 16c2-6 10-8 16-1 6-7 14-5 16 1 2 6-2 14-16 24z"/>',
  bus: '<rect x="8" y="7" width="32" height="29" rx="4"/><path d="M8 24h32M12 11h24v9H12z"/><circle cx="15" cy="39" r="3"/><circle cx="33" cy="39" r="3"/>',
  cake: '<path d="M8 26h32v14H8zM8 32c4 3 8 3 12 0s8-3 12 0 6 3 8 0M14 26v-6M24 26v-6M34 26v-6M14 16c-2-2 0-4 0-6 0 2 2 4 0 6zM24 16c-2-2 0-4 0-6 0 2 2 4 0 6zM34 16c-2-2 0-4 0-6 0 2 2 4 0 6z"/>',
  ball: '<circle cx="24" cy="24" r="17"/><path d="M24 17l6 4.5-2.3 7h-7.4l-2.3-7zM24 17V7M30 21.5l9-3M27.7 28.5l5.5 8M20.3 28.5l-5.5 8M18 21.5l-9-3"/>',
  calendar: '<rect x="7" y="10" width="34" height="31" rx="3"/><path d="M7 19h34M16 6v8M32 6v8"/><rect x="14" y="25" width="6" height="5" rx="1"/>',
  house: '<path d="M6 22L24 8l18 14M11 18v23h26V18M20 41V29h8v12"/>',
  plane: '<path d="M43 7L5 21l13 5 4 14 6-9 10 6zM18 26L43 7"/>',
  people: '<circle cx="17" cy="15" r="6"/><circle cx="33" cy="17" r="5"/><path d="M5 40c0-8 5-13 12-13s12 5 12 13M29 28c7-1 13 3 13 12"/>',
  hourglass: '<path d="M13 6h22M13 42h22M16 6c0 10 15 12 15 18s-15 8-15 18M32 6c0 10-15 12-15 18s15 8 15 18"/><path d="M19 38h10l-5-5z"/>',
  x: '<path d="M14 14l20 20M34 14L14 34"/>',
  plus: '<path d="M24 10v28M10 24h28"/>',
  minus: '<path d="M10 24h28"/>',
  back: '<path d="M30 10L16 24l14 14"/>',
  next: '<path d="M18 10l14 14-14 14"/>',
  gear: '<circle cx="24" cy="24" r="6"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M9.9 9.9l4.2 4.2M33.9 33.9l4.2 4.2M9.9 38.1l4.2-4.2M33.9 14.1l4.2-4.2"/>',
  // Weather
  cloud: '<path d="M14 37h21a8.5 8.5 0 0 0 1.5-16.9A12 12 0 0 0 13.6 19 9 9 0 0 0 14 37z"/>',
  partsun: '<circle cx="16" cy="16" r="6"/><path d="M16 4v3M4 16h3M7.5 7.5l2.1 2.1M24.5 7.5l-2.1 2.1M7.5 24.5l2.1-2.1"/><path d="M20 40h17a7 7 0 0 0 1.2-13.9A10 10 0 0 0 19.4 25 7.5 7.5 0 0 0 20 40z"/>',
  rain: '<path d="M14 31h21a8 8 0 0 0 1.4-15.9A11.5 11.5 0 0 0 14 14.4 8.3 8.3 0 0 0 14 31z"/><path d="M16 37l-2 5M25 37l-2 5M34 37l-2 5"/>',
  snow: '<path d="M14 29h21a8 8 0 0 0 1.4-15.9A11.5 11.5 0 0 0 14 12.4 8.3 8.3 0 0 0 14 29z"/><path d="M14 35v8M10.5 37l7 4M10.5 41l7-4M34 35v8M30.5 37l7 4M30.5 41l7-4"/><circle cx="24" cy="40" r="1.5"/>',
  sleet: '<path d="M14 29h21a8 8 0 0 0 1.4-15.9A11.5 11.5 0 0 0 14 12.4 8.3 8.3 0 0 0 14 29z"/><path d="M15 35l-2 5M33 35l-2 5"/><circle cx="23" cy="37" r="1.5"/><circle cx="21" cy="43" r="1.5"/>',
  storm: '<path d="M14 29h21a8 8 0 0 0 1.4-15.9A11.5 11.5 0 0 0 14 12.4 8.3 8.3 0 0 0 14 29z"/><path d="M26 29l-6 8h8l-5 8"/>',
  fog: '<path d="M15 30h19a6.5 6.5 0 0 0 1.1-12.9A9.5 9.5 0 0 0 15 16.5 6.8 6.8 0 0 0 15 30z"/><path d="M8 36h32M12 42h24"/>',
  wind: '<path d="M5 18h25a5 5 0 1 0-5-5M5 26h33a5 5 0 1 1-5 5M5 34h15"/>',
  speaker: '<path d="M7 18h8l11-9v30l-11-9H7z"/><path d="M32 18a8 8 0 0 1 0 12M37 13a15 15 0 0 1 0 22"/>',
  // Clothes
  hat: '<path d="M10 33a14 14 0 0 1 28 0"/><rect x="7" y="33" width="34" height="8" rx="3"/><circle cx="24" cy="14" r="3.5"/><path d="M18 22v6M24 21v7M30 22v6"/>',
  gloves: '<path d="M18 40V19a6.5 6.5 0 0 1 13 0v4a4 4 0 0 1 8 0v7c0 6-4 10-9 10z"/><path d="M18 40h12M17 44h15"/><path d="M18 27c-4-3-8-1-7 3l4 7"/>',
  scarf: '<path d="M9 13c10 6 20 6 30 0v8c-10 6-20 6-30 0z"/><path d="M27 23v19h8V20M27 37h8M27 32h8"/>',
  jacket: '<path d="M18 7l-9 4-4 17 6 2 2-8v19h22V22l2 8 6-2-4-17-9-4-3 5-3 4-3-4z"/><path d="M24 16v25M27 27h3"/>',
  hoodie: '<path d="M17 11l-8 3-4 13 6 2 3-6v18h20V23l3 6 6-2-4-13-8-3"/><path d="M17 12c0-8 14-8 14 0 0 4-3 6-7 6s-7-2-7-6z"/><path d="M18 33h12v5H18zM22 18v6M26 18v6"/>',
  raincoat: '<path d="M16 12l-7 4-4 18 6 1 3-8v15h20V27l3 8 6-1-4-18-7-4"/><path d="M16 13c0-9 16-9 16 0 0 4-4 6-8 6s-8-2-8-6z"/><path d="M24 19v23"/><path d="M40 6l-2 4M44 12l-2 4"/>',
  boots: '<path d="M13 6h14v23l11 4c3 1 5 3 5 6v3H13z"/><path d="M13 36h30M13 12h14"/>',
  pants: '<path d="M14 6h20l3 36h-9l-4-23-4 23h-9z"/><path d="M14 12h20"/>',
  shorts: '<path d="M12 11h24l3 22H28l-4-11-4 11H9z"/><path d="M12 17h24"/>',
  longsleeve: '<path d="M17 8L9 12 4 37l6 1 4-15v17h20V23l4 15 6-1-5-25-8-4c-2 4-12 4-14 0z"/>',
  sunscreen: '<rect x="14" y="17" width="20" height="26" rx="4"/><path d="M19 17v-6h10v6M21 6h6v5"/><circle cx="24" cy="30" r="4"/><path d="M24 22v2M24 36v2M16 30h2M30 30h2"/>',
  sunhat: '<path d="M13 29c0-9 5-14 11-14s11 5 11 14"/><path d="M4 30c3 4 10 6 20 6s17-2 20-6c-4-1-10-1-20-1s-16 0-20 1z"/><path d="M13 27h22"/>'
};

var ICON_LABELS = {
  sun: 'Sun', moon: 'Moon', star: 'Star', toothbrush: 'Toothbrush', shirt: 'Shirt / pajamas',
  bed: 'Bed', book: 'Book', bowl: 'Breakfast bowl', backpack: 'Backpack', shoes: 'Shoes',
  bath: 'Bath', toys: 'Toys', wash: 'Wash hands', drink: 'Drink water', pencil: 'Homework',
  paw: 'Pet', plate: 'Meal', toilet: 'Potty', comb: 'Hairbrush', broom: 'Clean up',
  trophy: 'Trophy', gift: 'Gift', apple: 'Snack', coat: 'Coat', music: 'Music',
  heart: 'Heart', bus: 'School bus', timer: 'Timer', cake: 'Birthday cake', ball: 'Sports',
  calendar: 'Calendar', house: 'House', plane: 'Trip', people: 'Friends / family'
};

function icon(name, cls) {
  var body = ICONS[name] || ICONS.star;
  return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 48 48" fill="none" stroke="currentColor" ' +
    'stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
}
