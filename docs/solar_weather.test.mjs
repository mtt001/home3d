import test from 'node:test';
import assert from 'node:assert/strict';
import {createWeatherFeed,usable} from './solar_weather.js';
import {solarPosition,lighting,taipei} from './solar_math.js';
test('NREL SPA geometric sun (pvlib spa_python 25.08 N, 121.60 E, Taipei 09/12/15)',()=>{
 const samples=[[113.006826,39.453379],[179.335382,64.740217],[246.691967,39.980447],[82.851411,50.180328],[213.110469,88.044808],[277.81843,48.089994],[135.956865,26.137954],[182.601334,41.438912],[227.08811,23.387584]];
 for(const day of ['03-20','06-21','12-21'])for(const hour of ['09','12','15']){
   const s=solarPosition(new Date('2026-'+day+'T'+hour+':00+08:00'));
   const [a,e]=samples.shift();
   assert.ok(Math.abs(s.azimuth-a)<.05&&Math.abs(s.elevation-e)<.01);
 }
});
test('midnight, cloud, orientation, diffuse and dark',()=>{
 const midnight=new Date('2026-03-19T16:00Z');
 assert.deepEqual(taipei(midnight),{day:'2026-03-20',minute:0});
 assert.equal(lighting(midnight,{dni:850,dhi:100}).direct,0);
 const morning=new Date('2026-03-20T01:00Z');
 const a=lighting(morning,'sunny'),b=lighting(morning,'rain');
 assert.deepEqual(a.vector,b.vector);
 assert.ok(a.direct>b.direct&&a.vector[0]>0);
 assert.ok(lighting(morning,'cloudy',.8).ambient>lighting(morning,'cloudy',.3).ambient);
});
test('DNI, DHI, missing fields, cached reading, stale fallback and teardown',async()=>{
 const time=new Date(Date.now()+28800000).toISOString().slice(0,16);
 const current={direct_normal_irradiance:600,diffuse_radiation:80,rain:1.2,cloud_cover:30,wind_speed_10m:4,time};
 const feedData=[],original=globalThis.fetch;
 let cache;
 globalThis.window=globalThis.document=new EventTarget();
 globalThis.localStorage={getItem:()=>cache,setItem:(_,v)=>cache=v};
 globalThis.fetch=async()=>({ok:true,json:async()=>({current})});
 const feed=createWeatherFeed(v=>feedData.push(v));
 try{
   await feed.refresh();
   const v=feedData.at(-1);
   assert.equal(v.status,'live');assert.equal(v.dni,600);assert.equal(v.dhi,80);
   assert.equal(usable(v,Date.now()+3600000),false);
   current.direct_normal_irradiance=null;
   await feed.refresh();assert.equal(feedData.at(-1).status,'cached');
   feed.dispose();cache=JSON.stringify({...v,time:'2000-01-01T01:00'});
   const stale=createWeatherFeed(v=>feedData.push(v));
   stale.dispose();assert.equal(feedData.at(-1).status,'fallback');
 }finally{feed.dispose();globalThis.fetch=original;delete globalThis.document;delete globalThis.window;delete globalThis.localStorage}
});
