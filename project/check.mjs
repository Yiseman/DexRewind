import {date,trailer,brand,owner} from './config.mjs';
import {readFileSync} from 'node:fs';
import {strict as a} from 'node:assert';
const copy=readFileSync(new URL('./release.md',import.meta.url),'utf8');
a(copy.includes(`Launch on ${date}.`));a(copy.includes(`Trailer: ${trailer?'yes':'no'}.`));a(copy.includes(brand));a(typeof owner==='string');
console.log('Studio X config and release copy agree; owner:',owner);
