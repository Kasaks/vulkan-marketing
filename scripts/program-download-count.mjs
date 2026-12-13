import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { archiveUrl, programs } from '../src/data/programs.mjs';

const paths = process.argv.slice(2);
if (!paths.length) {
  console.error('Укажите файлы одного журнала доступа к сайту: node scripts/program-download-count.mjs access_log');
  process.exit(1);
}

const reports = new Map(programs.map(program => [
  archiveUrl(program), { title: program.title, version: program.version, responses200: 0, responses206: 0 }
]));
const request = /\] "GET (\/program-files\/[^?\s]+)(?:\?[^\s]*)? HTTP\/\d(?:\.\d)?" (200|206)\s/;

for (const path of paths) {
  const file = createReadStream(path);
  const input = path.endsWith('.gz') ? file.pipe(createGunzip()) : file;
  if (input !== file) file.on('error', error => input.destroy(error));
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    const match = request.exec(line);
    if (!match) continue;
    const report = reports.get(match[1]);
    if (report) report[match[2] === '200' ? 'responses200' : 'responses206']++;
  }
}

console.log(JSON.stringify([...reports.values()], null, 2));
