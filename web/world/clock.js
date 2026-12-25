// World time. Live follows the real clock, replay runs through history and skips the empty stretches.
// A replay that reaches the present stays a replay: the caller loads what is new and then calls goLive().

const SPEEDS = [1, 10, 60, 300];
const QUIET_MS = 30_000;    // real play time
const LINGER_MS = 3000;     // real play time that the last event before a skip stays on screen
const LEAD_IN_MS = 2000;    // world time

export function createClock({ realNow = Date.now } = {}) {
  let mode = 'live';
  let playing = true;
  let speed = 1;
  let time = 0;
  let events = new Float64Array(0);

  const now = () => (mode === 'live' ? realNow() : time);

  function goLive() {
    mode = 'live';
    playing = true;
  }

  function firstEventAfter(ms) {
    let lo = 0;
    let hi = events.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid] <= ms) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function skipQuietStretch() {
    const i = firstEventAfter(time);
    if (i === events.length) return;
    const next = events[i];
    const quietFrom = i ? events[i - 1] : time;
    const lingered = i === 0 || (time - quietFrom) / speed >= LINGER_MS;
    if (lingered && (next - quietFrom) / speed > QUIET_MS && time < next - LEAD_IN_MS) time = next - LEAD_IN_MS;
  }

  return {
    get mode() { return mode; },
    get playing() { return playing; },
    get speed() { return mode === 'live' ? 1 : speed; },
    now,
    play() { playing = true; },
    pause() {
      time = now();
      mode = 'replay';
      playing = false;
    },
    setSpeed(x) { if (SPEEDS.includes(x)) speed = x; },
    seek(ms) {
      if (ms >= realNow()) return goLive();
      mode = 'replay';
      time = ms;
    },
    goLive,
    tick(realDtMs) {
      if (mode === 'live' || !playing) return;
      time += realDtMs * speed;
      skipQuietStretch();
    },
    setGaps(eventTimes) { events = Float64Array.from(eventTimes).sort(); },
  };
}
