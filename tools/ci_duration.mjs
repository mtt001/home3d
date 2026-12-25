// Preload only in CI. Node isolates each test file in a child process.
import {appendFileSync} from 'node:fs';
import {relative} from 'node:path';
const file=relative(process.cwd(),process.argv[1] || '.');
const log=process.env.HOME3D_FILE_TIMES;
if(log && process.env.NODE_TEST_CONTEXT && file.endsWith('.test.mjs')){
  process.once('exit',()=>appendFileSync(log,'FILE_MS '+Math.ceil(process.uptime()*1000)+' '+file+'\n'));
}
