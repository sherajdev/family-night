// Builds the browser demo: the real app from public/ with an in-browser game engine instead of Supabase.
//   node scripts/build-demo.mjs [folder]     default: dist/demo
// The result is static files with no database and no keys. Questions come from content/GAMES.md (first two of
// each round, without the Family round), photos from content/pictures/.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(process.argv[2] || join(root, 'dist/demo'));
const data = JSON.parse(execFileSync(process.execPath, [join(root, 'scripts/sync-content.mjs'), '--json'], { encoding: 'utf8' }));

cpSync(join(root, 'public'), out, { recursive: true });
mkdirSync(join(out, 'demo/pictures'), { recursive: true });
for (const f of ['demo.css', 'demo.js', 'engine.js']) cpSync(join(root, 'demo', f), join(out, 'demo', f));
cpSync(join(root, 'demo/index.html'), join(out, 'index.html'));
cpSync(join(root, 'demo/client.js'), join(out, 'assets/js/client.js'));

const seen = {};
const questions = data.questions.filter((q) => q.enabled && q.category !== 'Family' && (seen[q.category] = (seen[q.category] || 0) + 1) <= 2);
const pictures = readdirSync(join(root, 'content/pictures')).filter((f) => /^\d+.*\.jpe?g$/i.test(f)).sort((a, b) => parseInt(a) - parseInt(b))
  .filter((f) => data.pictures[parseInt(f) - 1])
  .map((f) => { cpSync(join(root, 'content/pictures', f), join(out, 'demo/pictures', f)); return { ...data.pictures[parseInt(f) - 1], src: 'demo/pictures/' + f }; });
writeFileSync(join(out, 'demo/content.js'), `export default ${JSON.stringify({ schedule: data.schedule, themes: data.themes, questions, pictures }, null, 1)};\n`);

// The demo must never carry a real backend address or key.
const config = join(out, 'assets/js/config.js');
writeFileSync(config, readFileSync(config, 'utf8')
  .replace(/SUPABASE_URL = '[^']*'/, "SUPABASE_URL = ''").replace(/SUPABASE_ANON_KEY =\s*'[^']*'/, "SUPABASE_ANON_KEY = ''"));
console.log(`Demo built in ${out}: ${questions.length} questions, ${pictures.length} pictures`);
