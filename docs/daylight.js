const PERIODS = ['default', 'morning', 'day', 'dusk', 'night'];

// Opt-in lighting presets. The initial scene keeps its existing values exactly.
export function createDaylight({ THREE, scene, hemisphere, sun, fill, interiorLights = [], toon, button }) {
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
  let period = 'default', revision = 0;

  function setPeriod(next) {
    if (!PERIODS.includes(next)) return false;
    period = next; revision++;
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
  return { setPeriod, get period() { return period; }, get revision() { return revision; }, dispose() { globalThis.removeEventListener('home3d:daylight', onDaylight); } };
}
