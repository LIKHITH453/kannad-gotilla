import fs from 'node:fs';

const here = new URL('.', import.meta.url);
let html = fs.readFileSync(new URL('deck.html', here), 'utf8');

for (const name of ['landing-en', 'ride-250', 'agreed']) {
  const base64 = fs.readFileSync(new URL(`assets/${name}.png`, here)).toString('base64');
  html = html.split(`assets/${name}.png`).join(`data:image/png;base64,${base64}`);
}

fs.writeFileSync(new URL('index.html', here), html);
console.log(`wrote pitch/index.html (${Math.round(html.length / 1024)} KB)`);
