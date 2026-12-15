import {readFile,writeFile,mkdir,readdir,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {partitionWorld,globalWorld,STREAM_VERSION,TILE_SIZE} from '../docs/walk3d/world-stream-format.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../docs/walk3d');
const out=path.join(root,'stream250'),check=process.argv.includes('--check');
const source=await readFile(path.join(root,'world.json'));
const world=JSON.parse(source),tiles=partitionWorld(world);
const hash=s=>createHash('sha256').update(s).digest('hex');
const files=new Map(),index=[];
for(const [key,tile] of [...tiles].sort(([a],[b])=>a.localeCompare(b,'en'))){
  const bytes=JSON.stringify(tile.data);
  const file='tile-'+key.replace(',','_')+'-'+hash(bytes).slice(0,16)+'.json';
  files.set(file,bytes);
  index.push({key,bounds:tile.bounds,file});
}
const base={...globalWorld(world),stream:{version:STREAM_VERSION,size:TILE_SIZE,
  sourceHash:hash(source),tiles:index}};
files.set('base.json',JSON.stringify(base));
if(check){
  for(const [name,bytes] of files){
    const actual=await readFile(path.join(out,name),'utf8').catch(()=>null);
    if(actual!==bytes)throw Error('Stale generated file: '+name);
  }
  for(const name of await readdir(out))if(!files.has(name))throw Error('Unexpected generated file: '+name);
}else{
  await mkdir(out,{recursive:true});
  for(const [name,bytes] of files)await writeFile(path.join(out,name),bytes);
  for(const name of await readdir(out))if(!files.has(name))await unlink(path.join(out,name));
}
console.log((check?'Verified ':'Generated ')+files.size+' files');
