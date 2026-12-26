// Works out the slow shapes of the eyes scene once and saves them. Used by sync.sh: node save-shapes.mjs <folder with js/ and three> <file to write>
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const [folder, out] = process.argv.slice(2), from = f => import(pathToFileURL(resolve(folder, 'js', f)));
const { startRecording, pack } = await from('saved.js'), record = startRecording();
const { buildMonitors } = await from('monitors3d.js'), { buildCave } = await from('cave.js');
buildCave(buildMonitors());
const file = gzipSync(pack(record), { level: 9 }); writeFileSync(out, file); console.log(`eyes: saved ${record.length} shapes, ${(file.length / 1e6).toFixed(1)} MB`);
