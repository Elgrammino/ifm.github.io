const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

// Usage: node tools/inline-game-art.cjs <extracted IFM-Minigames-Codex-WebP directory>
if (!process.argv[2]) throw new Error('Supply the extracted IFM-Minigames-Codex-WebP directory');
const source = path.resolve(process.argv[2]);
const readJSON = file => JSON.parse(readFileSync(path.join(source, file), 'utf8'));
const manifest = new Map(readJSON('assets-manifest.json').map(entry => [entry.path, entry]));
const barPoses = readJSON('bar-cat-frames.json');
const artBlock = /(<script id="game-art" type="application\/json">)\s*[\s\S]*?(<\/script>)/;

function assetURL(file) {
  const data = readFileSync(path.join(source, file));
  const record = manifest.get(file);
  if (!record || data.length !== record.bytes ||
      createHash('sha256').update(data).digest('hex') !== record.sha256) {
    throw new Error(`Asset differs from the archive manifest: ${file}`);
  }
  return `data:image/webp;base64,${data.toString('base64')}`;
}

const field = {
  background: 'assets/butterflies/field-background.webp',
  ball: 'assets/butterflies/ball.webp'
};
for (const color of ['blue', 'orange', 'pink', 'purple', 'yellow']) {
  for (let i = 1; i <= 4; i++) field[`${color}-${i}`] = `assets/butterflies/${color}-${i}.webp`;
}
for (const pose of [2, 3, 5, 6, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27, 30, 31]) {
  field[`cat-${pose}`] = `assets/shared/cat/${String(pose).padStart(2, '0')}.webp`;
}

const bar = {
  background: 'assets/cups/bar-background.webp',
  counter: 'assets/cups/bar-counter.webp',
  cup: 'assets/cups/cup.webp',
  broken: 'assets/cups/cup-broken.webp',
  spike: 'assets/cups/spike.webp',
  shadow: 'assets/cups/spike-shadow.webp'
};
for (const pose of barPoses) bar[`cat-${pose.frame}`] = pose.file;

const updated = Object.entries({ catoff: field, myra: bar }).map(([game, assets]) => {
  const file = path.join(__dirname, '..', 'assets', 'games', `${game}.html`);
  const sourceHTML = readFileSync(file, 'utf8');
  if (!artBlock.test(sourceHTML)) throw new Error(`Game art block missing: ${game}`);
  const art = Object.fromEntries(Object.entries(assets).map(([key, file]) => [key, assetURL(file)]));
  const html = sourceHTML.replace(artBlock, (_, before, after) =>
    `${before}\n${JSON.stringify(art, null, 2)}\n${after}`);
  return { file, html };
});
for (const { file, html } of updated) writeFileSync(file, html);
