import '@fontsource/zcool-xiaowei/chinese-simplified-400.css';
import '@fontsource/noto-sans-sc/chinese-simplified-400.css';
import '@fontsource/noto-sans-sc/chinese-simplified-500.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import './style.css';
import { MosslightWorld } from './scene/index.js';
import { ForestAudio } from './audio.js';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

const CHAPTERS = [
  {
    id: 'door',
    no: '01',
    short: '柴门',
    en: 'THE DOOR',
    title: '柴门上的月光',
    preview: '暮色四合时，门环先听见了脚步。',
    text: '门环是旧铜打的，被来来往往的月色磨得温润。轻轻敲三下——第一下给晚风，第二下给远路，第三下留给自己。小屋不问你从哪里来，只把门廊的灯拨得更亮一些。',
    quote: '“敲三下，月光会来开门。”',
    anchor: 'door',
    hotspotDir: 'right',
    view: { pos: [2.15, 2.8, 8.35], target: [-0.42, 2.04, 2.42], fov: 32.5 },
  },
  {
    id: 'window',
    no: '02',
    short: '圆窗',
    en: 'THE ROUND WINDOW',
    title: '圆窗里，住着一只等茶的猫',
    preview: '圆窗亮着，像一封没有署名的邀请。',
    text: '圆窗里住着一只黑猫，和一壶总也喝不完的热茶。猫不看你，只看炉火；茶不冒泡，只安安静静地暖着玻璃。路过的人若愿意停一停，它就分你一小勺月光。',
    quote: '“窗台的花，是替猫照看季节的。”',
    anchor: 'window',
    hotspotDir: 'right',
    view: { pos: [4.8, 3.15, 8.5], target: [1.42, 2.55, 2.52], fov: 31 },
  },
  {
    id: 'mushrooms',
    no: '03',
    short: '蘑菇环',
    en: 'THE FAIRY RING',
    title: '蘑菇的灯，只在无人时亮起',
    preview: '石阶旁，一圈微光正说着悄悄话。',
    text: '石阶旁的蘑菇从不争高，只在暮色最深的时候亮起小伞。青绿色的光落进苔藓，像森林把一句没说完的话，轻轻缩成了一个圆。别踩到它们——那可是童话里的逗号。',
    quote: '“别惊动它，它在替夜晚数星星。”',
    anchor: 'mushrooms',
    hotspotDir: 'right',
    view: { pos: [3.8, 1.65, 9.95], target: [1.55, 0.85, 6.4], fov: 31 },
  },
  {
    id: 'pond',
    no: '04',
    short: '倒影池',
    en: 'THE MIRROR POND',
    title: '池水替月亮保管倒影',
    preview: '风一停，池水就把整间小屋抱进怀里。',
    text: '这方池塘很小，却装得下一整间小屋、半轮月亮和几盏迟迟不肯睡去的莲灯。风经过时会带走一点涟漪，等风停了，倒影又会把失而复得的灯，一盏一盏放回水面。',
    quote: '“嘘——月亮正在水里洗澡。”',
    anchor: 'pond',
    hotspotDir: 'left',
    view: { pos: [9.5, 3.05, 12.2], target: [4.85, 0.5, 6.65], fov: 32.5 },
  },
];

const MOOD_UI = {
  dusk: { time: '17:42', readout: '暮色 · 雾起', scene: 'SCENE 01', name: '暮色森林', theme: '#061416' },
  night: { time: '22:16', readout: '月夜 · 萤火', scene: 'SCENE 02', name: '月夜森林', theme: '#020b12' },
  dawn: { time: '06:08', readout: '晨雾 · 初光', scene: 'SCENE 03', name: '晨雾森林', theme: '#465f64' },
};

const app = $('#app');
const canvas = $('#scene');
const loader = $('#loader');
const loaderBar = $('#loader-bar');
const loaderPercent = $('#loader-percent');
const fatal = $('#fatal');
const fatalMessage = $('#fatal-message');
const hero = $('#hero');
const storyPanel = $('#story-panel');
const previewCard = $('#preview-card');
const previewOpen = $('#preview-open');
const previewIndex = $('#preview-index');
const previewTitle = $('#preview-title');
const previewText = $('#preview-text');
const hotspotsEl = $('#hotspots');
const homeReturn = $('#home-return');
const journalDrawer = $('#journal-drawer');
const journalScrim = $('#journal-scrim');
const journalClose = $('#journal-close');
const navHome = $('#nav-home');
const navJournal = $('#nav-journal');
const soundToggle = $('#sound-toggle');
const soundLabel = $('#sound-label');
const compassBtn = $('#compass-btn');
const toastEl = $('#toast');

let world = null;
let activeChapter = 0;
let focused = false;
let drawerOpen = false;
let currentMood = 'dusk';
let focusTrigger = null;
let focusBeforeDrawer = null;
let toastTimer = 0;
let soundBusy = false;
let projectFrame = 0;
const audio = new ForestAudio();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Initially-hidden overlays must also be out of the tab order.
storyPanel.inert = true;
journalDrawer.inert = true;
homeReturn.inert = true;

function wrapIndex(index) {
  return (index + CHAPTERS.length) % CHAPTERS.length;
}

function chapterView(chapter) {
  const Vec = world.camera.position.constructor;
  const pos = new Vec(...chapter.view.pos);
  const target = new Vec(...chapter.view.target);
  // On landscape tablets the story sheet sits at the right. Let the camera
  // aim a little to the right of the subject so the subject itself sits left
  // of the sheet instead of disappearing underneath it.
  if (window.innerWidth > 820 && window.innerWidth < 1240) {
    const forward = target.clone().sub(pos).normalize();
    const right = new Vec().crossVectors(forward, new Vec(0, 1, 0)).normalize();
    const aspect = world.width / world.height;
    const halfWidth = Math.tan((chapter.view.fov * Math.PI) / 360) * aspect * pos.distanceTo(target);
    const shift = right.multiplyScalar(halfWidth * 0.2);
    pos.add(shift);
    target.add(shift);
  }
  return { pos, target, fov: chapter.view.fov };
}

function setLoaderProgress(progress) {
  const p = Math.max(0, Math.min(1, progress));
  const value = Math.round(p * 100);
  loaderBar.style.width = `${value}%`;
  loaderPercent.textContent = String(value).padStart(2, '0');
}

function showToast(message, duration = 2600) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), duration);
}

function showFatal(error) {
  console.error('[Mosslight] Unable to start the scene:', error);
  loader.classList.add('is-done');
  loader.setAttribute('aria-hidden', 'true');
  fatal.hidden = false;
  if (error && /webgl|context/i.test(String(error.message))) {
    fatalMessage.textContent = '这台设备似乎无法打开 WebGL 场景。换一个现代浏览器，或在浏览器设置里打开硬件加速，再回来看看这盏灯。';
  }
}

function buildHotspots() {
  hotspotsEl.innerHTML = '';
  CHAPTERS.forEach((chapter, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hotspot';
    button.dataset.index = String(index);
    button.dataset.dir = chapter.hotspotDir;
    button.setAttribute('aria-label', `走近第${chapter.no}条手记：${chapter.title}`);
    button.innerHTML = [
      `<span class="hotspot__pin" aria-hidden="true">${chapter.no}</span>`,
      `<span class="hotspot__label" aria-hidden="true"><span>${chapter.short}</span><small>FIELD NOTE ${chapter.no}</small></span>`,
    ].join('');
    button.addEventListener('click', () => focusChapter(index));
    hotspotsEl.appendChild(button);
  });
}

function buildStoryDots() {
  const dots = $('#story-dots');
  dots.innerHTML = '';
  CHAPTERS.forEach((chapter, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `阅读第${chapter.no}条手记：${chapter.title}`);
    button.addEventListener('click', () => focusChapter(index, { focusPanel: false, duration: 1700 }));
    dots.appendChild(button);
  });
}

function buildJournalList() {
  const list = $('#journal-list');
  list.innerHTML = '';
  CHAPTERS.forEach((chapter, index) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'journal-item';
    button.innerHTML = [
      `<span class="journal-item__no" aria-hidden="true">${chapter.no}</span>`,
      `<span class="journal-item__body"><span class="journal-item__title">${chapter.title}</span><span class="journal-item__sub">${chapter.preview}</span></span>`,
      `<span class="journal-item__arrow" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h12M10 4l5 5-5 5"/></svg></span>`,
    ].join('');
    button.addEventListener('click', () => {
      const opener = focusBeforeDrawer;
      closeDrawer({ restoreFocus: false });
      focusChapter(index, { focusPanel: true, triggerOverride: opener });
    });
    li.appendChild(button);
    list.appendChild(li);
  });
}

function renderChapterState() {
  const chapter = CHAPTERS[activeChapter];
  previewIndex.textContent = chapter.no;
  previewTitle.textContent = chapter.title;
  previewText.textContent = chapter.preview;
  $('#story-no').textContent = chapter.no;
  $('#story-en').textContent = chapter.en;
  $('#story-title').textContent = chapter.title;
  $('#story-text').textContent = chapter.text;
  $('#story-quote').textContent = chapter.quote;
  $$('#story-dots button').forEach((dot, index) => {
    dot.classList.toggle('is-active', index === activeChapter);
    dot.setAttribute('aria-current', index === activeChapter ? 'true' : 'false');
  });
  $$('.hotspot', hotspotsEl).forEach((hotspot, index) => {
    hotspot.classList.toggle('is-active', index === activeChapter);
  });
}

function previewStep(delta) {
  activeChapter = wrapIndex(activeChapter + delta);
  renderChapterState();
  if (!reduceMotion) {
    previewOpen.animate([
      { opacity: 0.32, transform: `translateY(${delta > 0 ? 5 : -5}px)` },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 360, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' });
  }
}

function syncFocusInert() {
  hero.inert = focused;
  previewCard.inert = focused;
  hotspotsEl.inert = focused;
  storyPanel.inert = !focused;
  homeReturn.inert = !focused;
}

function focusChapter(index, options = {}) {
  const { focusPanel = true, duration = 1900, triggerOverride = null } = options;
  const wasFocused = focused;
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (!wasFocused) {
    focusTrigger = triggerOverride ?? trigger;
  }
  activeChapter = wrapIndex(index);
  focused = true;
  app.dataset.focus = 'true';
  storyPanel.setAttribute('aria-hidden', 'false');
  syncFocusInert();
  renderChapterState();
  navHome.classList.add('is-active');
  navJournal.classList.remove('is-active');
  hotspotsEl.setAttribute('aria-hidden', 'true');
  compassBtn.disabled = true;
  compassBtn.setAttribute('aria-disabled', 'true');
  world.focusView(chapterView(CHAPTERS[activeChapter]), duration);
  if (focusPanel || !wasFocused) {
    window.requestAnimationFrame(() => storyPanel.focus({ preventScroll: true }));
  }
}

function returnHome(options = {}) {
  if (!focused) return;
  const { duration = 1800, restoreFocus = true } = options;
  focused = false;
  app.dataset.focus = 'false';
  storyPanel.setAttribute('aria-hidden', 'true');
  hotspotsEl.removeAttribute('aria-hidden');
  syncFocusInert();
  navHome.classList.add('is-active');
  navJournal.classList.remove('is-active');
  compassBtn.disabled = false;
  compassBtn.removeAttribute('aria-disabled');
  world.resetHome(duration);
  if (restoreFocus && focusTrigger && document.contains(focusTrigger) && !focusTrigger.closest('[inert]')) {
    window.requestAnimationFrame(() => focusTrigger.focus({ preventScroll: true }));
  }
}

function goHome() {
  if (drawerOpen) closeDrawer({ restoreFocus: false });
  if (focused) {
    returnHome();
  } else if (world) {
    activeChapter = 0;
    renderChapterState();
    world.resetHome(1500);
  }
}

function syncDrawerAccessibility() {
  journalDrawer.setAttribute('aria-hidden', drawerOpen ? 'false' : 'true');
  journalScrim.setAttribute('aria-hidden', drawerOpen ? 'false' : 'true');
  journalDrawer.inert = !drawerOpen;
  journalScrim.classList.toggle('is-open', drawerOpen);
  journalDrawer.classList.toggle('is-open', drawerOpen);
  navJournal.classList.toggle('is-active', drawerOpen);
  navHome.classList.toggle('is-active', !drawerOpen);
}

function openDrawer(trigger = null) {
  if (drawerOpen) return;
  focusBeforeDrawer = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  drawerOpen = true;
  syncDrawerAccessibility();
  window.requestAnimationFrame(() => journalClose.focus({ preventScroll: true }));
}

function closeDrawer(options = {}) {
  if (!drawerOpen) return;
  const { restoreFocus = true } = options;
  drawerOpen = false;
  syncDrawerAccessibility();
  const targetToRestore = focusBeforeDrawer;
  if (restoreFocus && targetToRestore && document.contains(targetToRestore) && !targetToRestore.closest('[inert]')) {
    window.requestAnimationFrame(() => {
      if (targetToRestore.isConnected && !targetToRestore.closest('[inert]')) {
        targetToRestore.focus({ preventScroll: true });
      }
    });
  }
  focusBeforeDrawer = null;
}

function trapDrawerFocus(event) {
  if (!drawerOpen || event.key !== 'Tab') return;
  const focusable = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', journalDrawer)
    .filter((el) => !el.disabled && el.getClientRects().length > 0);
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !journalDrawer.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function syncSoundButton() {
  const playing = audio.enabled;
  soundToggle.classList.toggle('is-playing', playing);
  soundToggle.setAttribute('aria-pressed', playing ? 'true' : 'false');
  soundToggle.setAttribute('aria-label', playing ? '关闭林间环境声' : '开启林间环境声');
  soundLabel.textContent = playing ? '聆听林间' : '林间有声';
}

async function toggleSound() {
  if (soundBusy) return;
  soundBusy = true;
  try {
    const playing = await audio.toggle();
    syncSoundButton();
    showToast(playing ? '林间的风，醒了。' : '林间安静了下来。', 1900);
  } catch (error) {
    console.warn('[Mosslight] Forest audio unavailable:', error);
    showToast('这台设备暂时听不见风的声音。');
  } finally {
    soundBusy = false;
  }
}

function setMood(mood) {
  if (!MOOD_UI[mood] || mood === currentMood) return;
  currentMood = mood;
  app.dataset.mood = mood;
  const ui = MOOD_UI[mood];
  $('#readout-time').textContent = ui.time;
  $('#readout-label').textContent = ui.readout;
  $('#scene-index').textContent = ui.scene;
  $('#scene-name').textContent = ui.name;
  const metaTheme = $('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', ui.theme);
  $$('.mood-option').forEach((button) => {
    const active = button.dataset.moodChoice === mood;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  if (world) world.setMood(mood);
}

function syncCompassButton(active) {
  compassBtn.classList.toggle('is-active', active);
  compassBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  compassBtn.setAttribute('aria-label', active ? '停止镜头环视' : '让镜头缓缓环视');
  compassBtn.title = active ? '停止镜头环视' : '让镜头缓缓环视';
}

function updateHotspotPositions() {
  if (!world || focused || drawerOpen) return;
  const margin = 18;
  const heroRect = hero.querySelector('.hero__copy')?.getBoundingClientRect();
  const cardRect = previewCard.getBoundingClientRect();
  $$('.hotspot', hotspotsEl).forEach((hotspot, index) => {
    const anchor = world.anchors[CHAPTERS[index].anchor];
    if (!anchor) return;
    const projected = world.projectPoint(anchor);
    const inView = projected.visible
      && projected.x > margin
      && projected.x < world.width - margin
      && projected.y > 96
      && projected.y < world.height - 48;
    const overHero = heroRect
      && projected.x > heroRect.left - 10 && projected.x < heroRect.right + 10
      && projected.y > heroRect.top - 10 && projected.y < heroRect.bottom + 10;
    const overCard = cardRect.width > 0
      && projected.x > cardRect.left - 10 && projected.x < cardRect.right + 10
      && projected.y > cardRect.top - 10 && projected.y < cardRect.bottom + 10;
    const clickable = inView && !overHero && !overCard;
    hotspot.style.opacity = clickable ? '1' : '0';
    hotspot.style.pointerEvents = clickable ? 'auto' : 'none';
    hotspot.style.transform = `translate3d(${(projected.x - 16).toFixed(2)}px, ${(projected.y - 16).toFixed(2)}px, 0)`;
  });
}

function onFrame() {
  if (focused || drawerOpen) return;
  if (projectFrame) return;
  projectFrame = window.requestAnimationFrame(() => {
    projectFrame = 0;
    updateHotspotPositions();
  });
}

function bindUI() {
  $('#home-brand').addEventListener('click', goHome);
  navHome.addEventListener('click', goHome);
  navJournal.addEventListener('click', (event) => openDrawer(event.currentTarget));
  $('#open-journal-btn').addEventListener('click', (event) => openDrawer(event.currentTarget));
  journalClose.addEventListener('click', () => closeDrawer());
  journalScrim.addEventListener('click', () => closeDrawer());
  $('#enter-btn').addEventListener('click', () => focusChapter(0));
  previewOpen.addEventListener('click', () => focusChapter(activeChapter));
  $('#preview-prev').addEventListener('click', () => previewStep(-1));
  $('#preview-next').addEventListener('click', () => previewStep(1));
  $('#story-close').addEventListener('click', () => returnHome());
  homeReturn.addEventListener('click', () => returnHome());
  $('#story-prev').addEventListener('click', () => focusChapter(activeChapter - 1, { focusPanel: false, duration: 1650 }));
  $('#story-next').addEventListener('click', () => focusChapter(activeChapter + 1, { focusPanel: false, duration: 1650 }));
  soundToggle.addEventListener('click', toggleSound);
  $$('.mood-option').forEach((button) => {
    button.addEventListener('click', () => setMood(button.dataset.moodChoice));
  });
  compassBtn.addEventListener('click', () => {
    if (!world) return;
    if (focused) return;
    world.setAutoWander(!world.autoWander);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      trapDrawerFocus(event);
      return;
    }
    if (event.key === 'Escape') {
      if (drawerOpen) {
        closeDrawer();
      } else if (focused) {
        returnHome();
      }
      return;
    }
    if (drawerOpen || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (focused) focusChapter(activeChapter + 1, { focusPanel: false, duration: 1650 });
      else previewStep(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (focused) focusChapter(activeChapter - 1, { focusPanel: false, duration: 1650 });
      else previewStep(-1);
    }
  });
  fatal.addEventListener('click', (event) => {
    if (event.target.closest('#fatal-retry')) window.location.reload();
  });
}

async function loadFonts() {
  if (!('fonts' in document)) return;
  const loads = [
    document.fonts.load('400 96px "ZCOOL XiaoWei"', '苔灯小屋 林深处，有一盏灯。'),
    document.fonts.load('400 14px "Noto Sans SC"', '林深处，有一盏灯。'),
    document.fonts.load('500 14px "Noto Sans SC"', '林深处，有一盏灯。'),
    document.fonts.load('500 16px "Cormorant Garamond"', 'MOSS & EMBER'),
    document.fonts.load('italic 500 16px "Cormorant Garamond"', 'A quiet place to wonder.'),
  ];
  try {
    await Promise.allSettled(loads);
    await document.fonts.ready;
  } catch (error) {
    console.warn('[Mosslight] Font preload skipped:', error);
  }
}

async function start() {
  bindUI();
  buildHotspots();
  buildStoryDots();
  buildJournalList();
  renderChapterState();
  syncDrawerAccessibility();
  syncSoundButton();
  setLoaderProgress(0.04);

  await loadFonts();

  try {
    world = new MosslightWorld(canvas);
    window.__MOSS__ = {
      world,
      focusChapter,
      returnHome,
      setMood,
      chapters: CHAPTERS,
    };
    await world.init((progress) => setLoaderProgress(0.06 + progress * 0.9));
  } catch (error) {
    showFatal(error);
    return;
  }

  world.onAutoWanderChange = (active) => syncCompassButton(active);
  world.frameCallback = onFrame;
  world.resize(window.innerWidth, window.innerHeight);
  setLoaderProgress(1);

  // Wait two painted frames so the first visible frame is already the hero view.
  await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
  loader.classList.add('is-done');
  loader.setAttribute('aria-hidden', 'true');
  app.classList.add('is-ready');
  world.startIntro(reduceMotion ? 0 : 3800);
  renderChapterState();

  // Keep the camera's internal constraints tidy after orientation changes.
  window.addEventListener('resize', () => {
    window.clearTimeout(world._resizeDebounce);
    world._resizeDebounce = window.setTimeout(() => {
      world.resize(window.innerWidth, window.innerHeight);
    }, 110);
  });

  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    if (world) world.dispose();
    audio.dispose();
  }, { once: true });
}

start();
