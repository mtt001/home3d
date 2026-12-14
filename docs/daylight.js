const PERIODS = ['default', 'morning', 'day', 'dusk', 'night'];

// Opt-in lighting presets. The initial scene keeps its existing values exactly.
export function createDaylight({ hemisphere, sun, fill, button }) {
  const baseline = {
    hemisphere: hemisphere.intensity,
    sun: sun.intensity,
    sunPosition: sun.position.clone(),
    sunColor: sun.color.clone(),
    fill: fill.intensity
  };
  const presets = {
    morning: { hemisphere: 1.45, sun: 0.9, fill: 0.48, sunPosition: [-850, 720, -540], color: 0xffd5ad },
    day: { hemisphere: 2.25, sun: 1.25, fill: 0.22, sunPosition: [-600, 1400, -900], color: 0xffffff },
    dusk: { hemisphere: 1.12, sun: 0.48, fill: 0.72, sunPosition: [760, 430, 650], color: 0xffa66b },
    night: { hemisphere: 0.62, sun: 0.08, fill: 0.92, sunPosition: [300, 900, -500], color: 0x9bb8ff }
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
    } else {
      hemisphere.intensity = baseline.hemisphere;
      sun.intensity = baseline.sun;
      sun.position.copy(baseline.sunPosition);
      sun.color.copy(baseline.sunColor);
      fill.intensity = baseline.fill;
    }
    if (button) {
      const labels = { default: '原始', morning: '晨', day: '日', dusk: '昏', night: '夜' };
      button.textContent = `光線：${labels[next]}`;
      button.title = '切換晨／日／昏／夜；回到原始可恢復預設光線';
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
  return { setPeriod, get period() { return period; }, dispose() { globalThis.removeEventListener('home3d:daylight', onDaylight); } };
}
