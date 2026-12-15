import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,writeFile,readFile,access,symlink,unlink,rm,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const run=promisify(execFile);
const repo=fileURLToPath(new URL('../',import.meta.url));
test('generator only deletes obsolete tiles owned by the previous index',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'walk-stream-test-'));
  try{
    const tools=path.join(root,'tools'),walk=path.join(root,'docs/walk3d');
    const out=path.join(walk,'stream250'),script=path.join(tools,'generate_walk_stream.mjs');
    await mkdir(tools,{recursive:true});await mkdir(walk,{recursive:true});
    await copyFile(path.join(repo,'tools/generate_walk_stream.mjs'),script);
    await copyFile(path.join(repo,'docs/walk3d/world-stream-format.js'),path.join(walk,'world-stream-format.js'));
    const world={buildings:[{id:'a',p:[[1,1],[2,1],[1,2]]}],tree_groups:[],
      details:{points:[],lines:[],derived:[]},routes:[],roads:[]};
    const save=()=>writeFile(path.join(walk,'world.json'),JSON.stringify(world));
    const generate=(...args)=>run(process.execPath,[script,...args]);
    await save();await generate();
    const indexPath=path.join(out,'base.json');
    const index=JSON.parse(await readFile(indexPath,'utf8'));
    const old=index.stream.tiles[0].file;
    const orphan='tile-99_99-0123456789abcdef.json';
    const link='tile-98_98-0123456789abcdef.json';
    const directory='tile-97_97-0123456789abcdef.json';
    await writeFile(path.join(out,'README.md'),'keep');
    await writeFile(path.join(out,'.DS_Store'),'keep');
    await writeFile(path.join(out,orphan),'keep');
    await writeFile(path.join(root,'victim'),'keep');
    await symlink(path.join(root,'victim'),path.join(out,link));
    await mkdir(path.join(out,directory));
    index.stream.tiles.push({file:link},{file:'../../victim'},{file:directory});
    await writeFile(indexPath,JSON.stringify(index));
    world.buildings[0].p=[[501,1],[502,1],[501,2]];
    await save();await generate();
    await assert.rejects(access(path.join(out,old)),{code:'ENOENT'});
    for(const name of ['README.md','.DS_Store',orphan])
      assert.equal(await readFile(path.join(out,name),'utf8'),'keep');
    assert.equal(await readFile(path.join(root,'victim'),'utf8'),'keep');
    assert.ok((await lstat(path.join(out,link))).isSymbolicLink());
    assert.ok((await lstat(path.join(out,directory))).isDirectory());
    await assert.rejects(generate('--check'),/Stale generated tile/);
    await unlink(path.join(out,orphan));
    await generate('--check');
  }finally{await rm(root,{recursive:true,force:true});}
});
