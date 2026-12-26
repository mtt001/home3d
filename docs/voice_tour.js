import { heard } from './sound_log.js';

const TOUR_SEGMENTS = Object.freeze([
  { id: 'overview', title: '空間總覽', text: '歡迎使用 3D 空間導覽。你可以選擇想聽的段落，播放時也能暫停、繼續或重播。字幕內容與朗讀文字相同。' },
  { id: 'living', title: '客廳', text: '客廳是日常休息與交流的主要空間。你可以旋轉模型，從不同方向查看動線、家具與窗邊採光。' },
  { id: 'dining', title: '餐廳與廚房', text: '餐廳連接客廳與廚房。觀察桌面周圍的走道，也可以試著調整家具位置，看看空間是否仍然順暢。' },
  { id: 'rooms', title: '房間與走道', text: '沿著走道查看各個房間與門口。你可以切換房間名稱、家具和門窗顯示，逐步認識空間配置。' },
  { id: 'outdoor', title: '陽台與庭園', text: '最後看看陽台和庭園區域。旋轉模型可以比較室內外的連接方式，並從不同角度欣賞周圍環境。' },
]);

function makeButton(document, label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

function chooseVoice(voices) {
  const zh = voice => /^zh(?:-|$)/i.test(voice.lang || '');
  const local = voices.filter(voice => voice.localService);
  return local.find(voice => /^zh-TW$/i.test(voice.lang || ''))
    || local.find(zh)
    || voices.find(voice => /^zh-TW$/i.test(voice.lang || ''))
    || voices.find(zh)
    || null;
}

/** One sentence in the tour's voice. */
export function tourUtterance(Utterance, text, voices = []) {
  const utterance = new Utterance(text);
  utterance.lang = 'zh-TW';
  const voice = chooseVoice(voices);
  if (voice) utterance.voice = voice;
  return utterance;
}

export function createVoiceTour({ host, speech = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance }) {
  if (!host?.ownerDocument) throw new TypeError('voice tour host must be a DOM element');
  const document = host.ownerDocument;
  const details = document.createElement('details');
  details.className = 'voice-tour';
  const summary = document.createElement('summary');
  summary.textContent = '🔊 語音導覽';
  const content = document.createElement('div');
  content.className = 'voice-tour-content';
  const intro = document.createElement('p');
  intro.textContent = '選擇一段開始聆聽；內容為通用空間介紹，不包含地址或住戶資料。';
  const pickerLabel = document.createElement('label');
  pickerLabel.textContent = '導覽段落 ';
  const picker = document.createElement('select');
  picker.setAttribute('aria-label', '選擇導覽段落');
  for (const segment of TOUR_SEGMENTS) {
    const option = document.createElement('option');
    option.value = segment.id;
    option.textContent = segment.title;
    picker.append(option);
  }
  pickerLabel.append(picker);
  const controls = document.createElement('div');
  controls.className = 'voice-tour-controls';
  const subtitle = document.createElement('p');
  subtitle.className = 'voice-tour-subtitle';
  subtitle.setAttribute('aria-live', 'polite');
  subtitle.setAttribute('aria-label', '導覽字幕');
  const status = document.createElement('p');
  status.className = 'voice-tour-status';
  status.setAttribute('role', 'status');
  controls.append(
    makeButton(document, '播放所選段落', () => playFromSelected()),
    makeButton(document, '暫停', () => pause()),
    makeButton(document, '繼續', () => resume()),
    makeButton(document, '重播本段', () => replay()),
  );
  content.append(intro, pickerLabel, controls, subtitle, status);
  details.append(summary, content);
  host.replaceChildren(details);

  let currentIndex = 0;
  let generation = 0;
  let active = false;
  const current = () => TOUR_SEGMENTS[currentIndex];
  const showCurrent = () => { subtitle.textContent = current().text; };
  const voiceAvailable = () => Boolean(speech && typeof speech.speak === 'function' && typeof Utterance === 'function');
  const speakCurrent = token => {
    showCurrent();
    if (!voiceAvailable()) {
      active = false;
      status.textContent = '此裝置沒有可用語音；你仍可閱讀上方字幕。';
      return;
    }
    const utterance = tourUtterance(Utterance, current().text, speech.getVoices?.() || []);
    const voice = utterance.voice;
    utterance.onend = () => {
      if (token !== generation) return;
      if (active && currentIndex < TOUR_SEGMENTS.length - 1) {
        currentIndex += 1;
        picker.value = current().id;
        speakCurrent(token);
      } else {
        active = false;
        status.textContent = '導覽段落播放完畢。';
      }
    };
    utterance.onerror = () => {
      if (token !== generation) return;
      active = false;
      status.textContent = '語音無法播放；你仍可閱讀上方字幕。';
    };
    status.textContent = voice?.localService ? '使用本機繁體中文語音。' : '使用此裝置提供的語音。';
    speech.speak(utterance);
    heard('tour');
  };
  const stopSpeech = () => {
    generation += 1;
    active = false;
    speech?.cancel?.();
    return generation;
  };
  function playFromSelected() {
    currentIndex = Math.max(0, TOUR_SEGMENTS.findIndex(segment => segment.id === picker.value));
    const token = stopSpeech();
    active = true;
    speakCurrent(token);
  }
  function pause() {
    if (speech && !speech.paused && speech.speaking) {
      speech.pause();
      status.textContent = '已暫停。';
    }
  }
  function resume() {
    if (speech?.paused) {
      speech.resume();
      status.textContent = '繼續播放。';
    }
  }
  function replay() {
    const token = stopSpeech();
    active = false;
    speakCurrent(token);
  }
  picker.addEventListener('change', () => {
    currentIndex = Math.max(0, TOUR_SEGMENTS.findIndex(segment => segment.id === picker.value));
    if (speech?.speaking || speech?.paused) stopSpeech();
    status.textContent = '';
    showCurrent();
  });
  showCurrent();
  return Object.freeze({ destroy() { stopSpeech(); host.replaceChildren(); }, getSegments: () => TOUR_SEGMENTS });
}

export { TOUR_SEGMENTS, chooseVoice };
