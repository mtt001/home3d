const PERIODS = ['default', 'morning', 'day', 'dusk', 'night'];

// Geo convention: azimuth is clockwise from true north; apply measured model
// north correction here when the engineering drawing check is available.
export function solarPosition(date = new Date(), latitude = 25.08, longitude = 121.56, northCorrection = 0) {
  const parts = new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Taipei', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric', second:'numeric', hour12:false}).formatToParts(date);
  const v = Object.fromEntries(parts.map(p=>[p.type, Number(p.value)]));
  const day = Math.floor((Date.UTC(v.year,v.month-1,v.day)-Date.UTC(v.year,0,0))/86400000);
  const hour = v.hour + v.minute/60 + v.second/3600;
  const gamma = 2*Math.PI/365*(day-1+(hour-12)/24);
  const eq = 229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
  const decl = 0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
  const ha=(hour*60+4*longitude+eq-720)*Math.PI/720, lat=latitude*Math.PI/180;
  const elevation=Math.asin(Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(ha));
  const azimuth=(Math.atan2(Math.sin(ha),Math.cos(ha)*Math.sin(lat)-Math.tan(decl)*Math.cos(lat))*180/Math.PI+180+northCorrection+360)%360;
  return {azimuth, elevation:elevation*180/Math.PI};
}
export function curtainAmount(sunElevation, sunAzimuth, windowAzimuth, openness=1) {
  return Math.max(0,Math.min(1,openness))*Math.max(0,Math.cos((sunAzimuth-windowAzimuth)*Math.PI/180))*Math.max(0,Math.sin(sunElevation*Math.PI/180));
}

// Opt-in lighting presets. The initial scene keeps its existing values exactly.
export function createDaylight({ THREE, scene, hemisphere, sun, fill, interiorLights = [], toon, button, northCorrection = 0 }) {
  const baseline = {
    hemisphere: hemisphere.intensity,
    sun: sun.intensity,
    sunPosition: sun.position.clone(),
    sunColor: sun.color.clone(),
    fill: fill.intensity,
    background: scene.background.clone()
  };
  const presets = {
    morning: { hemisphere: 1.45, sun: 0.9, fill: 0.18, sunPosition: [-850, 720, -540], color: 0xffd2a0, background: 0xc8d4e4, indoor: 0 },
    day: { hemisphere: 2.25, sun: 1.25, fill: 0, sunPosition: [-600, 1400, -900], color: 0xffffff, background: 0xc8d7e4, indoor: 0 },
    dusk: { hemisphere: 1.05, sun: 0.65, fill: 0.12, sunPosition: [760, 430, 650], color: 0xff762f, background: 0xf0a06a, indoor: 0 },
    night: { hemisphere: 0.5625, sun: 0.035, fill: 0.04, sunPosition: [300, 900, -500], color: 0x8fa9df, background: 0x07142f, indoor: 42000 }
  };
  let period = 'default';

  function setPeriod(next) {
    if (!PERIODS.includes(next)) return false;
    period = next;
    const preset = presets[next];
    if (preset) {
      hemisphere.intensity = preset.hemisphere;
      sun.intensity = preset.sun;
      sun.position.set(...preset.sunPosition);
      sun.color.setHex(preset.color);
      fill.intensity = preset.fill;
      interiorLights.forEach(light => { light.intensity = preset.indoor; });
      toon?.setDaylightPeriod(next, new THREE.Color(preset.background));
      if (!toon?.enabled) scene.background.setHex(preset.background);
    } else {
      hemisphere.intensity = baseline.hemisphere;
      sun.intensity = baseline.sun;
      sun.position.copy(baseline.sunPosition);
      sun.color.copy(baseline.sunColor);
      fill.intensity = baseline.fill;
      interiorLights.forEach(light => { light.intensity = 0; });
      toon?.setDaylightPeriod('default', baseline.background);
      if (!toon?.enabled) scene.background.copy(baseline.background);
    }
    if (button) {
      const labels = { default: '原始', morning: '早上', day: '白天', dusk: '傍晚', night: '夜晚' };
      button.textContent = `光線：${labels[next]}`;
      button.title = '切換早上／白天／傍晚／夜晚；選「原始」可還原預設光線';
      button.setAttribute('aria-label', `光線：${labels[next]}`);
      button.setAttribute('aria-pressed', String(next !== 'default'));
    }
    return true;
  }

  function onDaylight(event) {
    const next = event.detail?.period;
    if (PERIODS.includes(next)) setPeriod(next);
  }
  globalThis.addEventListener('home3d:daylight', onDaylight);
  button?.addEventListener('click', () => setPeriod(PERIODS[(PERIODS.indexOf(period) + 1) % PERIODS.length]));
  return { setPeriod, get period() { return period; }, updateNow(date = new Date(), latitude=25.08, longitude=121.56) { const p=solarPosition(date,latitude,longitude,northCorrection); if(p.elevation<=0){sun.intensity=0;return p;} const a=p.azimuth*Math.PI/180,e=p.elevation*Math.PI/180; sun.position.set(-Math.sin(a)*Math.cos(e)*1400,Math.sin(e)*1400,-Math.cos(a)*Math.cos(e)*1400); return p; }, dispose() { globalThis.removeEventListener('home3d:daylight', onDaylight); } };
}
