import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;

let rig = null;
export async function load() {
  if (rig) return rig;
  const base = pathToFileURL(modulePath.replace(/build\/three\.module\.js$/, '')).href;
  // createAvatar loads the GLB with GLTFLoader through the page's import map; map the same names to the local three.
  const hooks =
    `export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(base + 'build/three.module.js')},shortCircuit:true};` +
    `if(s.startsWith('three/addons/'))return{url:${JSON.stringify(base + 'examples/jsm/')}+s.slice(13),shortCircuit:true};return n(s,c);}`;
  register('data:text/javascript,' + encodeURIComponent(hooks));
  globalThis.ProgressEvent ??= class ProgressEvent extends Event {
    constructor(type, init) {
      super(type);
      Object.assign(this, init);
    }
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (request, ...rest) => {
    const url = typeof request === 'string' ? request : request.url;
    return url.startsWith('file:')
      ? new Response(readFileSync(fileURLToPath(url)), { status: 200 })
      : realFetch(request, ...rest);
  };
  const THREE = await import('three');
  const { createAvatar } = await import('../docs/avatar_rig.js');
  const { prepareTyping } = await import('../docs/owner_life_pose.js');
  await prepareTyping();
  const scene = new THREE.Scene();
  const avatar = createAvatar({
    THREE,
    scene,
    onError: (e) => {
      throw e;
    },
  });
  try {
    await avatar.load();
  } finally {
    globalThis.fetch = realFetch;
  }
  const bone = (name) => {
    let found;
    avatar.root.traverse((n) => {
      if (n.isBone && n.name.toLowerCase() === name) found = n;
    });
    return found;
  };
  rig = { THREE, avatar, feet: [bone('footl'), bone('footr')], bone };
  return rig;
}
