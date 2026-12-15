import {readFile,writeFile,mkdir,readdir,unlink,lstat} from 'node:fs/promises';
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
// Only the previous index establishes ownership of a tile for deletion.
const tileName=/^tile--?\d+_-?\d+-[a-f0-9]{16}\.json$/;
async function previousTiles(){
  let bytes;
  try{bytes=await readFile(path.join(out,'base.json'),'utf8');}
  catch(error){if(error.code==='ENOENT')return new Set();throw error;}
  const previous=JSON.parse(bytes);
  return new Set((Array.isArray(previous.stream?.tiles)?previous.stream.tiles:[])
    .map(tile=>tile?.file).filter(name=>typeof name==='string'&&tileName.test(name)));
}
async function regularFile(name){
  try{return (await lstat(path.join(out,name))).isFile();}
  catch(error){if(error.code==='ENOENT')return false;throw error;}
}
if(check){
  for(const [name,bytes] of files){
    const actual=await readFile(path.join(out,name),'utf8').catch(()=>null);
    if(actual!==bytes)throw Error('Stale generated file: '+name);
  }
  for(const entry of await readdir(out,{withFileTypes:true}))
    if(entry.isFile()&&tileName.test(entry.name)&&!files.has(entry.name))
      throw Error('Stale generated tile: '+entry.name);
}else{
  await mkdir(out,{recursive:true});
  const previous=await previousTiles();
  // Never follow a symlink or overwrite a directory at an output path.
  for(const name of files.keys()){
    try{
      if(!(await lstat(path.join(out,name))).isFile())throw Error('Unsafe output path: '+name);
    }catch(error){if(error.code!=='ENOENT')throw error;}
  }
  for(const [name,bytes] of files)if(name!=='base.json')await writeFile(path.join(out,name),bytes);
  for(const name of previous)
    if(!files.has(name)&&await regularFile(name))await unlink(path.join(out,name));
  await writeFile(path.join(out,'base.json'),files.get('base.json'));
}
console.log((check?'Verified ':'Generated ')+files.size+' files');
