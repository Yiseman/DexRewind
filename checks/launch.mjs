import {strict as a} from 'node:assert';
import {readFileSync} from 'node:fs';
import {date,trailer,brand,owner} from '../project/config.mjs';
const copy=readFileSync(new URL('../project/release.md',import.meta.url),'utf8');
a.equal(date,'2027-01-18');a.equal(brand,'Studio X');a.equal(trailer,false);a.equal(typeof owner,'string');
a(copy.includes('Launch on 2027-01-18.'));a(copy.includes('Trailer: no.'));
console.log('PASS: launch date, release consistency and original policy');
