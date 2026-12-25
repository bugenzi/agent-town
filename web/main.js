import { createApi } from './api.js';
import { t } from './strings.js';
import { buildLayout, TILE } from './world/layout.js';
import { createSim } from './world/sim.js';
import { createClock } from './world/clock.js';
import { createDirector } from './world/director.js';
import { createRenderer } from './world/render.js';
import { portrait } from './art/avatar.js';
import { h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { setPortraitSource } from './ui/portraits.js';
import { createStore, CHUNK } from './ui/store.js';
import { createSidebar } from './ui/sidebar.js';
import { createCard } from './ui/card.js';
import { createCaption } from './ui/caption.js';
import { createDialogue } from './ui/dialogue.js';
import { createPlayback } from './ui/playback.js';
import { createConversations } from './ui/conversations.js';
import { createInsights } from './ui/insights.js';
import { createLibrary } from './ui/library.js';
import { createSessions } from './ui/sessions.js';
import { rangeBounds, busiestWindow, adjacentTalk, watched, RANGES } from './ui/range.js';
import { asEvent } from './ui/threads.js';
import { keyAction } from './ui/keys.js';
import { count } from './ui/format.js';

const PREROLL = 45 * 60_000;
const LIVE_PREROLL = 60 * 60_000;
const RECENT = 5 * 60_000;
const VIEWS = ['map', 'conversations', 'insights', 'library', 'sessions'];

const $ = id => document.getElementById(id);

async function main() {
  document.title = t('app.name');
  const demo = new URLSearchParams(location.search).get('demo') === '1';
  const api = createApi({ demo });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const first = await api.state();

  const agents = new Map(first.agents.map(a => [a.id, a]));
  const places = new Map(first.places.map(p => [p.id, p]));
  const latest = new Map();
  const applied = new Set();
  const present = () => (demo ? first.now : Date.now());
  const placeName = id => places.get(id)?.name ?? t('card.unknown');

  setPortraitSource(portrait);
  let layout = buildLayout([...places.values()]);
  const sim = createSim({ layout, getAgent: id => agents.get(id) });
  const canvas = $('map');
  canvas.setAttribute('aria-label', t('map.label'));
  const renderer = createRenderer(canvas, layout);
  const clock = createClock();
  const director = createDirector();
  const store = createStore(api, present);

  let density = await api.density({ buckets: 600 });
  let rangeDensity = null;
  let range = 'all';
  let view = 'map';
  let selectedId = null;
  let followId = null;
  let hoverId = null;
  let directing = false;
  let shot = null;
  let scene = null;
  let cursor = 0;
  let horizon = 0;
  let rebuilding = false;
  let generation = 0;
  let loadingAhead = false;
  let started = false;

  const hasHistory = () => density.buckets.some(b => b.n);
  const earliest = () => (hasHistory() ? density.from : present() - 3_600_000);
  const bounds = () => rangeBounds(range, present(), earliest());

  function apply(event, animate) {
    if (applied.has(event.id)) return;
    applied.add(event.id);
    if (event.k !== 'done') latest.set(event.a, event);
    sim.apply(event, { animate: animate && !reduced.matches });
  }

  async function rebuild(time) {
    const mine = ++generation;
    const span = clock.mode === 'live' ? LIVE_PREROLL : PREROLL;
    rebuilding = true;
    try {
      await store.ensure(time - span, time);
      if (mine !== generation) return;
      sim.reset();
      director.reset();
      latest.clear();
      applied.clear();
      for (const event of store.between(time - span, time)) apply(event, false);
      sim.tick(0, time, 1);
      cursor = horizon = time;
      follow(followId);
    } finally {
      if (mine === generation) rebuilding = false;
    }
  }

  // Keeps the next stretch of history that has anything in it loaded ahead of the playhead.
  async function loadAhead(time) {
    if (loadingAhead) return;
    loadingAhead = true;
    const mine = generation;
    try {
      let to = Math.max(horizon, time) + CHUNK;
      if (!store.between(time, horizon).length && hasHistory()) {
        const width = (density.to - density.from) / density.buckets.length;
        const next = density.buckets.findIndex((b, i) => b.n && density.from + (i + 1) * width > horizon);
        if (next >= 0) to = Math.max(to, density.from + (next + 1) * width);
      }
      to = Math.min(to, present());
      await store.ensure(horizon, to);
      if (mine !== generation) return;
      horizon = to;
      setGaps();
    } finally {
      loadingAhead = false;
    }
  }

  // The clock needs the events behind the playhead too, to know how long the last one has been on screen.
  function setGaps() {
    clock.setGaps(store.between(cursor - PREROLL, horizon).map(e => e.t));
  }

  function containRange(time) {
    if (time >= bounds().from) return;
    range = Object.keys(RANGES).find(key => time >= rangeBounds(key, present(), earliest()).from) ?? 'all';
    setRange(range);
  }

  async function seek(time) {
    clock.seek(Math.min(time, present()));
    await rebuild(clock.now());
    setGaps();
  }

  async function goLive() {
    clock.goLive();
    await rebuild(present());
  }

  function follow(id) {
    if (id) setDirector(false);
    followId = id;
    renderer.follow(id && sim.actors.has(id) ? id : null);
  }

  // Whoever moves the camera by hand takes it back from the director.
  function setDirector(on) {
    directing = on;
    shot = null;
    director.reset();
    if (on) follow(null);
  }

  function direct(stamp) {
    shot = director.update(stamp, { actors: sim.actors, talks: sim.talks, w: layout.w, h: layout.h });
    if (shot.kind === 'wide') renderer.fit({ animate: true });
    else renderer.centerOn(shot.x + 0.5, shot.y, { zoom: shot.zoom, animate: !reduced.matches });
  }

  // The scene plays in front of the town, which stands still behind it unless it is live.
  async function listen(event) {
    if (scene) return;
    scene = { view, resume: clock.mode === 'replay' && clock.playing, focus: document.activeElement };
    if (scene.resume) clock.pause();
    show('map');
    await dialogue.open(event);
    if (!dialogue.isOpen) endScene();
  }

  function endScene() {
    if (!scene) return;
    const { view: before, resume, focus } = scene;
    scene = null;
    if (resume) clock.play();
    if (before) show(before, { reload: false });
    if (focus?.isConnected) focus.focus({ preventScroll: true });
  }

  function leaveScene() {
    if (scene) scene.view = scene.focus = null;
    dialogue.close();
  }

  const listenToTalk = talk => listen({ ...asEvent(talk), t: clock.now() }).catch(fail);

  async function watch(event, speed = 1) {
    show('map');
    closeCard();
    containRange(event.t);
    clock.setSpeed(speed);
    followId = watched(event);
    await seek(event.t - 5000);
    clock.play();
  }

  async function replaySession(agent) {
    show('map');
    containRange(agent.start);
    select(agent.id);
    clock.setSpeed(10);
    await seek(agent.start + 1000);
    clock.play();
  }

  function select(id) {
    if (!agents.has(id)) return;
    leaveScene();
    show('map');
    selectedId = id;
    card.show(id);
    follow(id);
    if (!sim.actors.has(id)) {
      const room = layout.roomFor(agents.get(id).place);
      renderer.centerOn(room.x + room.w / 2, room.y + room.h / 2, { animate: !reduced.matches });
    }
    refresh();
  }

  function closeCard() {
    selectedId = null;
    follow(null);
    card.hide();
    refresh();
  }

  function show(name, { reload = true } = {}) {
    if (view === name) return;
    view = name;
    for (const v of VIEWS) $(`view-${v}`).hidden = v !== name;
    for (const button of $('rail').querySelectorAll('button')) button.setAttribute('aria-current', button.dataset.view === name ? 'page' : 'false');
    document.body.dataset.view = name;
    if (name === 'map') renderer.resize();
    else if (reload) openView(name);
  }

  function openView(name) {
    const views = { conversations, insights, library, sessions };
    const result = name === 'conversations' || name === 'insights' ? views[name].open(range) : views[name].open();
    result?.catch(fail);
  }

  function setSidebar(open) {
    document.body.classList.toggle('no-sidebar', !open);
    $('expand').hidden = open;
    renderer.resize();
  }

  async function setRange(key) {
    range = key;
    playback.setRange(range);
    if (view === 'conversations' || view === 'insights') openView(view);
    await refreshDensity();
  }

  async function refreshDensity() {
    rangeDensity = await api.density({ ...bounds(), buckets: playback.buckets() });
  }

  async function jump(direction) {
    const from = clock.now();
    let event = adjacentTalk(store.between(from - CHUNK, horizon), from, direction);
    if (!event && hasHistory()) {
      const width = (density.to - density.from) / density.buckets.length;
      const indexes = density.buckets.map((b, i) => (b.talk ? i : -1)).filter(i => i >= 0
        && (direction > 0 ? density.from + (i + 1) * width > from : density.from + i * width < from));
      if (direction < 0) indexes.reverse();
      for (const i of indexes.slice(0, 12)) {
        const start = density.from + i * width;
        await store.ensure(start, start + width);
        event = adjacentTalk(store.between(start - 1, start + width), from, direction);
        if (event) break;
      }
    }
    if (event) await watch(event, clock.speed);
  }

  const sidebar = createSidebar($('sidebar'), { agents, onSelect: select, onToggle: setSidebar, onListen: listenToTalk });
  const card = createCard($('person'), {
    api, agents, placeName, onSelect: select, onClose: closeCard,
    onFollow: () => { follow(followId === selectedId ? null : selectedId); refresh(); },
    onReplay: replaySession,
  });
  const playback = createPlayback($('playback'), {
    onSeek: time => seek(time).catch(fail),
    onRange: key => setRange(key).catch(fail),
    onPlayPause: () => { playPause(); refresh(); },
    onLive: () => goLive().catch(fail),
    onSpeed: n => { setSpeed(n).catch(fail); },
    onJump: direction => jump(direction).catch(fail),
    onDirector: () => { setDirector(!directing); refresh(); },
  });
  const caption = createCaption($('caption'), { agents, onListen: listenToTalk });
  const dialogue = createDialogue($('view-map'), {
    t, portrait, getAgent: id => agents.get(id), onClose: endScene,
    loadEvents: async agent => (await api.events({ agent, limit: 50_000 })).events,
    loadBody: async id => (await api.body(id)).text,
  });
  const conversations = createConversations($('view-conversations'), { api, agents, bounds, onRange: key => setRange(key).catch(fail), onWatch: watch, onListen: event => listen(event).catch(fail) });
  const insights = createInsights($('view-insights'), { api, agents, bounds, onRange: key => setRange(key).catch(fail), onWatch: watch, onSelect: select });
  const library = createLibrary($('view-library'), { api });
  const sessions = createSessions($('view-sessions'), { agents, placeName, onReplay: replaySession, onSelect: select });

  function playPause() {
    if (clock.mode === 'live') {
      clock.pause();
      cursor = horizon = clock.now();
    } else if (clock.playing) clock.pause();
    else if (demo && clock.now() >= present()) {
      // The demo history has a fixed end, so playing from there starts it over.
      seek(earliest()).then(() => clock.play()).catch(fail);
    } else clock.play();
  }

  async function setSpeed(n) {
    if (clock.mode === 'live') await seek(present() - 10 * 60_000);
    clock.setSpeed(n);
    clock.play();
  }

  function rail() {
    const nav = $('rail');
    nav.setAttribute('aria-label', t('nav.label'));
    nav.append(h('span', { class: 'logo', title: t('app.name') }, icon('logo', 24)),
      ...VIEWS.map(name => h('button', {
        class: 'rail-button', 'data-view': name, 'aria-label': t(`nav.${name}`), title: t(`nav.${name}`),
        'aria-current': name === view ? 'page' : 'false', onclick: () => { leaveScene(); show(name); },
      }, icon(name, 20), h('span', {}, t(`nav.${name}`)))));
  }

  function mapControls() {
    const zoom = (name, label, run) => h('button', { 'aria-label': t(label), title: t(label), onclick: run }, icon(name, 18));
    const centre = factor => { setDirector(false); renderer.zoomBy(factor, canvas.clientWidth / 2, canvas.clientHeight / 2); };
    $('zoom').append(zoom('plus', 'zoom.in', () => centre(1.25)), zoom('minus', 'zoom.out', () => centre(0.8)),
      zoom('fit', 'zoom.fit', () => { setDirector(false); follow(null); renderer.fit(); }));
    const expand = $('expand');
    expand.setAttribute('aria-label', t('sidebar.expand'));
    expand.append(icon('sidebar', 18));
    expand.addEventListener('click', () => setSidebar(true));

    let drag = null;
    const hit = e => {
      const found = renderer.actorAt(e.offsetX, e.offsetY);
      return (typeof found === 'string' ? found : found?.id) ?? null;
    };
    canvas.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, y: e.clientY, moved: false };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!drag) {
        hoverId = hit(e);
        canvas.style.cursor = hoverId ? 'pointer' : 'grab';
        return;
      }
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) { setDirector(false); follow(null); }
      renderer.panBy(dx, dy);
      drag = { x: e.clientX, y: e.clientY, moved: true };
    });
    canvas.addEventListener('pointerup', e => {
      const id = drag && !drag.moved ? hit(e) : null;
      drag = null;
      if (id) select(id);
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      setDirector(false);
      renderer.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.offsetX, e.offsetY);
    }, { passive: false });

    const minimap = $('minimap');
    minimap.setAttribute('aria-label', t('minimap.label'));
    minimap.addEventListener('click', e => {
      const scale = Math.min(minimap.clientWidth / layout.w, minimap.clientHeight / layout.h);
      const x = (e.offsetX - (minimap.clientWidth - layout.w * scale) / 2) / scale;
      const y = (e.offsetY - (minimap.clientHeight - layout.h * scale) / 2) / scale;
      setDirector(false);
      follow(null);
      renderer.centerOn(x, y, { animate: !reduced.matches });
    });
    new ResizeObserver(() => { renderer.cover(covered()); renderer.resize(); }).observe(canvas);
  }

  function keys() {
    const PAN = { 'pan-left': [1, 0], 'pan-right': [-1, 0], 'pan-up': [0, 1], 'pan-down': [0, -1] };
    addEventListener('keydown', e => {
      if (dialogue.isOpen) {
        // A focused button already acts on these two by itself.
        const native = e.target.matches('button') && (e.key === ' ' || e.key === 'Enter');
        if (!native && dialogue.key(e.key)) e.preventDefault();
        return;
      }
      const action = keyAction({
        key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey,
        inInput: e.target.matches('input, textarea'), onControl: e.target.matches('button'),
      });
      if (!action) return;
      if (action === 'close') {
        if (view === 'library' && library.close()) return;
        if (e.target.matches('input')) e.target.blur();
        else if (selectedId) closeCard();
        return;
      }
      if (action === 'search') {
        e.preventDefault();
        show('map');
        setSidebar(true);
        sidebar.focusSearch();
        return;
      }
      if (view !== 'map') return;
      e.preventDefault();
      if (action === 'playpause') playPause();
      else if (action === 'live') goLive().catch(fail);
      else if (action === 'zoom-in' || action === 'zoom-out') {
        setDirector(false);
        renderer.zoomBy(action === 'zoom-in' ? 1.25 : 0.8, canvas.clientWidth / 2, canvas.clientHeight / 2);
      } else {
        setDirector(false);
        follow(null);
        renderer.panBy(PAN[action][0] * 80, PAN[action][1] * 80);
      }
      refresh();
    });
  }

  function banner(indexing) {
    const node = $('banner');
    node.hidden = indexing.ready;
    if (!indexing.ready) node.textContent = t('indexing.progress', { done: count(indexing.done), total: count(indexing.total) });
  }

  function refresh() {
    if (view === 'map') {
      sidebar.update({ actors: sim.actors, talks: sim.talks, latest, selectedId });
      card.update(clock.now(), followId !== null && followId === selectedId);
      caption.update(shot);
    }
  }

  function merge(batch) {
    for (const agent of batch.agents ?? []) {
      // The simulation holds on to agent objects, so they are updated in place.
      if (agents.has(agent.id)) Object.assign(agents.get(agent.id), agent);
      else agents.set(agent.id, agent);
    }
    let grew = false;
    for (const place of batch.places ?? []) {
      grew ||= !places.has(place.id);
      places.set(place.id, place);
    }
    if (grew) {
      layout = buildLayout([...places.values()]);
      sim.setLayout(layout);
      renderer.setLayout(layout);
    }
    const events = [...batch.events ?? []].sort((a, b) => a.t - b.t);
    store.add(events);
    card.add(events);
    if (clock.mode === 'live' && !rebuilding) for (const event of events) apply(event, true);
  }

  async function begin() {
    density = await api.density({ buckets: 600 });
    const newest = Math.max(0, ...[...agents.values()].map(a => a.last));
    started = hasHistory() || newest > 0;
    range = present() - earliest() < 6 * 3_600_000 ? 'all' : '24h';
    const live = !demo && (present() - newest < RECENT || !hasHistory());
    if (live) await goLive();
    else {
      const recent = await api.density({ from: density.to - 24 * 3_600_000, to: density.to, buckets: 144 });
      const busy = busiestWindow(recent) ?? { from: density.to - 3_600_000, to: density.to };
      containRange(busy.from);
      clock.setSpeed(10);
      await seek(busy.from + (busy.to - busy.from) * 0.25);
      clock.play();
    }
    await setRange(range);
    frameTown();
  }

  const covered = () => $('playback').offsetHeight + 12;

  // Opens close enough to read name tags, on the desk that has the most company.
  function frameTown() {
    renderer.cover(covered());
    renderer.fit();
    const seated = [...sim.actors.values()];
    const near = a => seated.filter(b => Math.hypot(a.x - b.x, a.y - b.y) < 10).length;
    const crowd = seated.sort((a, b) => near(b) - near(a))[0];
    if (!crowd) return;
    renderer.zoomBy(Math.max(1, 1 / renderer.camera.zoom));
    // Stays inside the map, so a desk near the edge does not open onto a screen of grass.
    const inside = (value, from, to, span) => {
      const half = span / (2 * renderer.camera.zoom * TILE) - 2;
      return half * 2 >= to - from ? (from + to) / 2 : Math.min(to - half, Math.max(from + half, value));
    };
    const { rooms } = layout;
    renderer.centerOn(
      inside(crowd.x, Math.min(...rooms.map(r => r.x)), Math.max(...rooms.map(r => r.x + r.w)), canvas.clientWidth),
      inside(crowd.y, Math.min(...rooms.map(r => r.y)), Math.max(...rooms.map(r => r.y + r.h)), canvas.clientHeight - covered()),
      { animate: false });
  }

  let lastFrame = performance.now();
  let lastUi = 0;
  function frame(stamp) {
    const dt = Math.min(100, Math.max(0, stamp - lastFrame));
    lastFrame = stamp;
    clock.tick(dt);
    const now = clock.now();
    const replay = clock.mode === 'replay';
    if (replay && !rebuilding && started) {
      if (now < cursor) rebuild(now).catch(fail);
      else {
        const upTo = Math.min(now, horizon);
        for (const event of store.between(cursor, upTo)) apply(event, true);
        cursor = Math.max(cursor, upTo);
        if (horizon < present() && horizon - now < CHUNK / 2) loadAhead(now).catch(fail);
        if (clock.playing && now >= present()) {
          if (demo) clock.pause();
          else goLive().catch(fail);
        }
      }
    }
    const moving = !replay || clock.playing;
    sim.tick(moving ? dt / 1000 : 0, now, replay ? clock.speed : 1);
    if (view === 'map') {
      if (followId && sim.actors.has(followId)) renderer.follow(followId);
      if (directing && !scene && !rebuilding) direct(stamp);
      renderer.draw(sim, { nowMs: now, selectedId, hoverId, dtSeconds: dt / 1000 });
      if (stamp - lastUi > 250) {
        lastUi = stamp;
        refresh();
        renderer.drawMinimap($('minimap'), sim);
        playback.update({ bounds: bounds(), density: rangeDensity, time: now, mode: clock.mode, playing: replay ? clock.playing : true, speed: clock.speed, directing });
      }
    }
    requestAnimationFrame(frame);
  }

  rail();
  mapControls();
  keys();
  document.body.dataset.view = view;
  $('skip').textContent = t('app.skip');
  banner(first.indexing);
  playback.setRange(range);
  await begin();
  requestAnimationFrame(frame);

  let ready = first.indexing.ready;
  async function reindex() {
    const state = await api.state();
    merge({ agents: state.agents, places: state.places });
    banner(state.indexing);
    density = await api.density({ buckets: 600 });
    ready = state.indexing.ready;
    if (!started || ready) await begin();
    else await refreshDensity();
  }
  if (!ready) {
    const poll = async () => {
      await reindex().catch(fail);
      if (!ready) setTimeout(poll, 4000);
    };
    setTimeout(poll, 4000);
  }

  let lost = false;
  api.stream({
    onBatch: merge,
    onIndex: banner,
    onError: () => {
      lost = true;
      notice(t('app.lost'));
    },
    onOpen: () => {
      notice('');
      // Events sent while disconnected are gone from the stream, so load them again.
      if (lost && clock.mode === 'live') rebuild(present()).catch(fail);
      lost = false;
    },
  });
  setInterval(() => { if (!demo && view === 'map') refreshDensity().catch(fail); }, 30_000);
}

function notice(text) {
  const node = $('notice');
  node.textContent = text;
  node.hidden = !text;
}

function fail(error) {
  console.error(error);
  notice(t('app.error', { message: error.message }));
}

main().catch(fail);
