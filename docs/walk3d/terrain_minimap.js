// Home3D walk map. Coordinates are metres east/south of world.origin.
// DEM: existing 8 m grid sampled from Mapzen Terrarium z15, via prepare_walk.py.
// Grid spacing does not imply 8 m source resolution. Heights are estimates,
// not surveyed elevations. Bridges, stairs and smoothed road approaches can
// differ from the raw DEM. OSM routes may contain owner-derived connectors.
// Local validation: 5,984 grid nodes covered by the two available z15 tiles
// (27451/14024–14025) agree within 0.05 m after rounding. Summit lies in
// tile 27452/14024, unavailable locally for independent raster verification.
// OSM peak 773904702: 25.0784255 N, 121.6040929 E, stored 127.9 m;
// interpolated grid 127.72 m. This is not a surveyed summit elevation.
// Within 150 m of the peak, 208 route-1 vertices lie within 0.063 m of
// local trails.geojson path/route segments. This does not validate every
// connector or establish current trail accessibility.
export function gridHeight(g,x,z){
  const u=Math.max(0,Math.min(g.nx-1,(x-g.x0)/g.step));
  const v=Math.max(0,Math.min(g.nz-1,(z-g.z0)/g.step));
  const i=Math.min(g.nx-2,Math.floor(u)),j=Math.min(g.nz-2,Math.floor(v));
  const a=j*g.nx+i,dx=u-i,dz=v-j,h=g.h;
  return dx+dz<=1?h[a]*(1-dx-dz)+h[a+1]*dx+h[a+g.nx]*dz:
    h[a+g.nx+1]*(dx+dz-1)+h[a+1]*(1-dz)+h[a+g.nx]*(1-dx);
}

export function routeProfile(route,grid){
  let distance=0;
  return route.p.map(([x,z],i)=>{
    if(i)distance+=Math.hypot(x-route.p[i-1][0],z-route.p[i-1][1]);
    return {distance,elevation:gridHeight(grid,x,z)};
  });
}

// Uniform scale preserves angles and north-up orientation (south is +z).
export function mapProjection(points,width,height,pad=14){
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  const scale=Math.min((width-2*pad)/Math.max(1,x1-x0),(height-2*pad)/Math.max(1,z1-z0));
  return ([x,z])=>[width/2+(x-(x0+x1)/2)*scale,height/2+(z-(z0+z1)/2)*scale];
}

export function mountTrailMap(world){
  const old=document.getElementById('mini'),panel=document.createElement('section');
  panel.id='mini';
  panel.setAttribute('aria-label','步道小地圖');
  panel.style.cssText='position:absolute;top:auto;bottom:calc(32px + env(safe-area-inset-bottom));right:calc(10px + env(safe-area-inset-right));width:min(240px,calc(100vw - 20px));height:auto;max-height:calc(100dvh - 48px);overflow:auto;pointer-events:auto;z-index:5;background:#f8faf5;color:#153d36;border-radius:12px;box-shadow:0 2px 10px #0004;font:13px -apple-system,"PingFang TC",sans-serif;';
  panel.innerHTML='<button type="button" aria-expanded="true" style="width:100%;min-height:44px;border:0;background:#e0eee7;color:#153d36;font:inherit;font-weight:600;touch-action:manipulation">步道地圖 ▾</button><div><canvas aria-label="北向上步道路線與行進方向" width="480" height="336" style="display:block;width:100%;height:auto"></canvas><canvas aria-label="路線海拔剖面" width="480" height="112" style="display:block;width:100%;height:auto"></canvas><div data-elevation style="padding:3px 9px;font-variant-numeric:tabular-nums"></div><div style="padding:3px 9px 7px;font-size:10px;line-height:1.4"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> · <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen / AWS DEM</a></div></div>';
  old.replaceWith(panel);
  const button=panel.querySelector('button'),body=panel.querySelector('div');
  const [map,profile]=panel.querySelectorAll('canvas');
  const ctx=map.getContext('2d'),pg=profile.getContext('2d');
  const base=document.createElement('canvas');base.width=480;base.height=336;
  const bg=base.getContext('2d');
  function toggle(open){
    body.hidden=!open;button.setAttribute('aria-expanded',String(open));
    button.textContent=open?'步道地圖 ▾':'步道地圖 ▸';
  }
  toggle(!matchMedia('(max-width: 700px), (max-height: 500px)').matches);
  button.onclick=()=>toggle(body.hidden);
  let index=-1,project,heights,lastKey='',eventSeen=false,lastTime=-Infinity,latest;
  function path(g,points){
    g.beginPath();points.forEach((p,i)=>{const [x,y]=project(p);i?g.lineTo(x,y):g.moveTo(x,y);});
  }
  function rebuild(i){
    index=i;lastKey='';
    const route=world.routes[i];project=mapProjection(route.p,480,336,24);
    heights=routeProfile(route,world.grid);
    bg.fillStyle='#eef1e6';bg.fillRect(0,0,480,336);
    for(const [items,color] of [[world.green,'#d5e5c5'],[world.water,'#9dcfdf']]){
      bg.fillStyle=color;
      for(const o of items){path(bg,o.p);bg.closePath();bg.fill();}
    }
    bg.lineCap='round';bg.lineJoin='round';
    for(const road of world.roads){
      path(bg,road.p);bg.strokeStyle=road.w>=9?'#b5b4a9':'#c6c8ba';
      bg.lineWidth=road.w>=9?4:2;bg.stroke();
    }
    path(bg,route.p);bg.strokeStyle='#fff';bg.lineWidth=9;bg.stroke();
    bg.strokeStyle=route.color;bg.lineWidth=5;bg.stroke();
    bg.fillStyle='#24443c';bg.font='bold 20px sans-serif';bg.fillText('北 ↑',12,24);
    const [sx,sy]=project(route.p[0]);bg.beginPath();bg.arc(sx,sy,6,0,Math.PI*2);bg.fill();
  }
  function update(detail){
    if(!detail)return;
    const {routeIndex:i,distance,x,z,elevation}=detail;
    if(!Number.isInteger(i)||!world.routes[i]||![distance,x,z,elevation].every(Number.isFinite))return;
    latest=detail;
    if(i!==index)rebuild(i);
    const key=[i,distance.toFixed(1),x.toFixed(1),z.toFixed(1),elevation.toFixed(1)].join('/');
    if(key===lastKey)return;
    lastKey=key;
    if(body.hidden)return;
    ctx.drawImage(base,0,0);
    const [a,b]=project([x,z]),route=world.routes[i],total=heights.at(-1).distance;
    // Use distance along the route so outbound and return legs remain distinct.
    let k=1;while(k<heights.length-1&&heights[k].distance<distance)k++;
    const p=project(route.p[k-1]),q=project(route.p[k]);
    const angle=Math.atan2(q[1]-p[1],q[0]-p[0]);
    ctx.save();ctx.translate(a,b);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-9,-8);ctx.lineTo(-5,0);ctx.lineTo(-9,8);ctx.closePath();
    ctx.fillStyle='#164b42';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();ctx.restore();
    const lo=Math.min(...heights.map(h=>h.elevation)),hi=Math.max(...heights.map(h=>h.elevation));
    const px=d=>10+460*Math.max(0,Math.min(1,d/(total||1)));
    const py=h=>96-80*(h-lo)/(hi-lo||1);
    pg.clearRect(0,0,480,112);pg.fillStyle='#e1eee4';pg.beginPath();pg.moveTo(10,102);
    heights.forEach(h=>pg.lineTo(px(h.distance),py(h.elevation)));
    pg.lineTo(470,102);pg.closePath();pg.fill();
    pg.beginPath();heights.forEach((h,j)=>j?pg.lineTo(px(h.distance),py(h.elevation)):pg.moveTo(px(h.distance),py(h.elevation)));
    pg.strokeStyle='#48775b';pg.lineWidth=3;pg.stroke();
    pg.beginPath();pg.moveTo(px(distance),8);pg.lineTo(px(distance),104);pg.strokeStyle='#164b42';pg.lineWidth=4;pg.stroke();
    panel.querySelector('[data-elevation]').textContent='海拔 '+Math.round(elevation)+' m · 剖面 '+Math.round(lo)+'–'+Math.round(hi)+' m';
  }
  button.addEventListener('click',()=>{if(!body.hidden){lastKey='';update(latest);}});
  const listener=e=>{eventSeen=true;update(e.detail);};
  window.addEventListener('home3d-walk-progress',listener);
  // Compatibility until the walker publishes progress events. No animation loop.
  return detail=>{
    if(eventSeen)return;
    const now=performance.now();
    if(now-lastTime>=100||detail.routeIndex!==index){
      lastTime=now;update(detail);
    }
  };
}
