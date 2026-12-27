const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const html = fs.readFileSync('index.html', 'utf8');
const match = html.match(/<script\\s+type=["']module["'][^>]*>([\\s\\S]*?)<\\/script>/i);

if (!match) {
  console.error('Aucun script JavaScript module trouvé dans index.html.');
  process.exit(1);
}

const result = spawnSync(process.execPath, ['--check', '--input-type=module'], {
  input: match[1],
  encoding: 'utf8'
});

if (result.status !== 0) {
  process.stderr.write(result.stderr || result.stdout || 'Échec de vérification JavaScript.\\n');
  process.exit(result.status || 1);
}

console.log('Syntaxe du module JavaScript de index.html : OK');
