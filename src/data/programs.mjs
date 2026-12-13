import catalog from './programs.json' with { type: 'json' };

/** @typedef {{ file: string, alt: string, width: number, height: number }} ProgramImage */
/** @typedef {string | { type: 'heading', text: string } | { type: 'gallery', images: ProgramImage[] } | { type: 'download' | 'contact' }} ProgramBlock */
/** @typedef {{ slug: string, title: string, summary: string, description: ProgramBlock[], version: string, sha256: string }} Program */

/** @type {Program[]} */
export const programs = catalog;

/** @param {Program} program */
export const programPage = program => `/downloads/${program.slug}/`;
/** @param {Program} program */
export const archiveName = program => `${program.slug}-${program.version}-${program.sha256}.zip`;
/** @param {Program} program */
export const archiveUrl = program => `/program-files/${archiveName(program)}`;
