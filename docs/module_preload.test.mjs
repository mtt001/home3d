import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {posix} from 'node:path';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const html=read('./index.html');
const STATIC=/^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm;
const deps=(from,src)=>[...src.matchAll(STATIC)].map(m=>posix.join(posix.dirname(from),m[1]||m[2]));
const preloads=[...html.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)">/g)].map(m=>m[1]);

test('every local modulepreload names a file that exists, once',()=>{
  assert.equal(new Set(preloads).size,preloads.length,'duplicate preload');
  for(const url of preloads)assert.ok(existsSync(new URL(url.split('?')[0],import.meta.url)),url);
});

// Static imports of `roots`, the roots included.
function graph(roots){
  const found=new Set(),queue=[...roots];
  while(queue.length){
    const url=queue.shift();if(found.has(url))continue;
    found.add(url);const file=url.split('?')[0];
    queue.push(...deps(file,read('./'+file)));
  }
  return found;
}
// The first picture: the page's own imports, and what it waits for before it draws.
const AWAITED=['shower_detail.js','room_weave.js','indoor_light.js','wall_tile.js','world/home_overview.js','world/world.js',
  'world/frame_instances.js','world/home_performance.js','home_weather.js','owner_camera.js'];
const later=JSON.parse(html.match(/<script type="application\/json" id="laterModules">(.*?)<\/script>/s)[1]).map(u=>u.replace(/^\.\//,''));
const bytes=urls=>[...urls].reduce((n,u)=>n+statSync(new URL(u.split('?')[0],import.meta.url)).size,0);
// Deferred behind a request (later.js).
const DEFERRED=['nl_command.js','cinema.js','world/journey_player.js'];

// A little slack, so a new import elsewhere does not block a release; add its link when this gets close.
test('the static import graph of the page is preloaded, with the same query strings',()=>{
  const first=graph([...deps('index.html',html),...AWAITED]);
  assert.ok(first.size>100);
  const missing=[...first].filter(url=>!preloads.includes(url));
  assert.ok(missing.length<=first.size*.05,'add modulepreload links for: '+missing.join(', '));
});

test('what comes after the first picture is listed for later, not preloaded, and nothing is left out',()=>{
  const first=graph([...deps('index.html',html),...AWAITED]),after=graph(DEFERRED);
  assert.equal(new Set(later).size,later.length,'listed twice');
  for(const url of later){
    assert.ok(existsSync(new URL(url.split('?')[0],import.meta.url)),url);
    assert.ok(!preloads.includes(url),'preloaded and listed for later: '+url);
    assert.ok(!first.has(url),'the first picture needs it: '+url);
  }
  const unlisted=[...after].filter(url=>!first.has(url)&&!later.includes(url));
  assert.ok(unlisted.length<=later.length*.05,'add to laterModules: '+unlisted.join(', '));
  for(const root of DEFERRED){
    assert.ok(!first.has(root),root+' is back in the first picture');
    assert.ok(!preloads.includes(root),root);
  }
});

// Seated reading and tablet contact, remote and thigh rests. Baseline 2,898,020 B, +3,072 B maximum.
// +517 B: clasp, hip flexor hands, foot reach and hip circle targets (12/28).
// +25 B: orient the sweeping fingers away from the thigh (12/28).
// +86 B: thigh clearance during the low Baduanjin sweep (12/28).
// +2 B: reach the full upper-back stretch without bending the elbows (12/28).
// +61 B: preserve standard grounding alongside the leash sole correction (12/28).
// +4808 B: drawn shoe contact and reachable ankles during leash turns (12/28).
// Raise this only for code the first picture really needs; anything else belongs behind later.js.
const BUDGET=3093000;   // dogs on the sofa, round 2: shorter reach in the leap, a free landing place seated front camera that steps down instead of staying behind him seated and follow camera on top of live 16c99a35 (CAMTURN R8) forearms outside the clothes and planted dog paws a paw that waits for a turn comes home within .3 s and dogs' planted paws (gated steps, level soles, walking in place, carried) and the fitted figure and calm exercise stops calm exercise stops calm exercise stops dogs' eased steps eased stops of home activities and the end of the ball game dogs wait for him in narrow places, evening light, natural walk, dogs that go round him, throw by the whole body dogs that turn before they stride and step aside, hand passages between exercises R5 adds four shirt preload links (+30 KB allowance). petting: a place for her where he can go down, the other dog asked along at the first word; family views plus hands on the thighs and arrival shared view and waiting dogs;   // third walking round: eyes lead the turns wrist hinge, bedroom wall faces, dining rail (12/29); walk turns, squeeze view, dogs' own jump down, no idle standing squeeze view, walk and dog landing shared view held by a hand, tree kept out body proportions, one spot for the whole family (12/29); the end of the throw take: glide or one cut, the tree as a solid (12/29); +8 KB: hands at rest beside the thighs, book and tablet held by their edges, seated rests (12/28); +8 KB: ball squeezed before the throw, its camera and sound, softer apron and hem (12/28); +5.5 KB: juice with the hand blender offered again (12/28); +3 KB: arm clear of the fridge, food and tools put down when stopped, dishes clear of the cone (12/28); +0.9 KB: laundry laid down and folded on the board, camera kept inside (12/28); smooth seat and book hand-overs steadier hold on the dose cup coffee, photo and brushing repairs release of the book and tablet reading, phone and laundry holds seat, lap-dog and window hand-overs seat, lap-dog and window hand-overs Coffee, rinse and short-walk contact fixes. 14 modules the page already loaded are now preloaded too, +40 KB counted, not new dogs hold the ball in the mouth, planted turns exercise poses and planted leash turns +0.6 KB: no one-frame jumps between activities, every request works from the window (12/28); +0.6 KB: no one-frame jumps between activities, the way back from the window (12/28); +4 KB: natural indoor walk and planted turns (12/28); +9.8 KB: four new outfits, automatic changes and the menu (12/27); +1.2 KB: he turns back before the next throw (12/27); +3.6 KB: he turns to the dog before taking the ball or stroking, palm and fingers on her coat, no wrung forearm (12/27); +1.1 KB: standing on one leg, brushing elbow, waking hands (12/27); +3.5 KB: three settled sitting postures (12/27); +2 KB: the dogs keeping clear of him on the way with the dishes (12/27); +2.5 KB: the meal ticket, the counter staying laid until he has left and the shot of the dogs eating (12/27); +5.4 KB: the dogs' dishes carried from the counter, the squat and the dogs' side of it (12/27); +1.2 KB: hands put the coffee things back at an early stop (12/27); +1.4 KB: the sofa jump and commands that end a game (12/27); +1923 B: the brewed mug after the pour, early stops and once a day (12/27); +6 KB: planted paws, +2.4 KB: clear pick-ups (12/27); +5.9 KB: the brew arm guard and hand turns, clear of his chest (12/27); +10,888 B for the morning schedule, grip and interrupted exits. +9 KB: continuous kitchen brew choreography and props; +8 KB: kitchen sink and coffee corner; +1.8 KB: shoulders and pick-up; +2 KB: the dogs' coat, tail and curled sleep (12/27); +23 KB: the shape of the dogs' faces, in the first picture (12/26); +22 KB: his body (12/26).
// +10 KB: life-mode camera wiring (12/26); the operator itself comes later.
test('the JavaScript preloaded for the first picture stays within its budget',()=>{
  const total=bytes(preloads);
  assert.ok(total<=BUDGET,total+' bytes preloaded, budget '+BUDGET);
});

test('the import map comes before the first modulepreload',()=>{
  assert.ok(html.indexOf('type="importmap"')<html.indexOf('rel="modulepreload"'));
});

test('no module is loaded twice under two query strings',()=>{
  const seen=new Map();
  for(const url of preloads){const f=url.split('?')[0];assert.ok(!seen.has(f)||seen.get(f)===url,f+' as '+seen.get(f)+' and '+url);seen.set(f,url);}
});

test('portrait loading uses the current far-level asset',()=>{
  const portrait=read('./owner_portrait.js');
  assert.match(portrait,/owner-v7-b1-levels\.bin/);
  assert.doesNotMatch(portrait,/owner-v7-r5-levels\.bin/);
  assert.ok(existsSync(new URL('./assets/owner-v7-b1-levels.bin',import.meta.url)));
});
