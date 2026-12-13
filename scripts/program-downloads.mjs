import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, lstat, open, rename, rm } from 'node:fs/promises';
import { archiveName, programs } from '../src/data/programs.mjs';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const versionPattern = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
const hashPattern = /^[0-9a-f]{64}$/;
const imagePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;
const zipSignature = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const archiveFolder = new URL('../software-archives/', import.meta.url);
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const isDimension = value => Number.isSafeInteger(value) && value > 0;

function isDescriptionBlock(block) {
  if (typeof block === 'string') return hasText(block);
  if (!block || typeof block !== 'object') return false;
  switch (block.type) {
    case 'heading': return hasText(block.text);
    case 'download':
    case 'contact': return true;
    case 'gallery':
      return Array.isArray(block.images) && block.images.length > 0
        && block.images.every(image => image && typeof image.file === 'string'
          && imagePattern.test(image.file) && hasText(image.alt)
          && isDimension(image.width) && isDimension(image.height));
    default: return false;
  }
}

function validateCatalog() {
  if (!Array.isArray(programs)) throw new Error('The programs catalog must be an array.');
  const slugs = new Set();
  for (const [index, program] of programs.entries()) {
    if (!program || typeof program !== 'object'
      || typeof program.slug !== 'string' || program.slug.length > 64 || !slugPattern.test(program.slug)
      || typeof program.version !== 'string' || !versionPattern.test(program.version)
      || typeof program.sha256 !== 'string' || !hashPattern.test(program.sha256)
      || !hasText(program.title) || !hasText(program.summary)
      || !Array.isArray(program.description) || !program.description.length
      || !program.description.every(isDescriptionBlock)) {
      throw new Error(`Invalid program catalog entry at index ${index}.`);
    }
    if (slugs.has(program.slug)) throw new Error(`Duplicate program slug: ${program.slug}`);
    const controls = program.description.filter(block => typeof block !== 'string' && block.type !== 'heading');
    if (new Set(controls.map(block => block.type)).size !== controls.length) {
      throw new Error(`Duplicate program control: ${program.slug}`);
    }
    slugs.add(program.slug);
  }
}

async function verifyZip(path, expectedHash) {
  const file = await open(path, 'r');
  try {
    const signature = Buffer.alloc(zipSignature.length);
    await file.read(signature, 0, signature.length, 0);
    if (!signature.equals(zipSignature)) throw new Error('Expected a non-empty ZIP archive.');
  } finally {
    await file.close();
  }

  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest('hex') !== expectedHash) throw new Error('Archive SHA-256 does not match the catalog.');
}

export function programDownloads() {
  return {
    name: 'program-downloads',
    hooks: {
      'astro:build:start': validateCatalog,
      'astro:build:done': async ({ dir }) => {
        for (const program of programs) {
          const name = archiveName(program);
          const source = new URL(name, archiveFolder);
          const destination = new URL(`program-files/${name}`, dir);
          const pending = new URL(`program-files/${name}.part`, dir);
          try {
            if (!(await lstat(source)).isFile()) throw new Error('The source must be a regular file.');
            await copyFile(source, pending);
            await verifyZip(pending, program.sha256);
            await rename(pending, destination);
          } catch (error) {
            await rm(pending, { force: true });
            throw new Error(`Cannot publish ${name}: ${error.message}`, { cause: error });
          }
        }
      },
    },
  };
}
