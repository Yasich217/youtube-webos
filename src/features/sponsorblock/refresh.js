import { configRead, configAddChangeListener, configRemoveChangeListener } from '../../core/config.js';
import { getVideo } from '../../core/dom.js';
import { fetchVideoSegments } from './api.js';
import { API } from './constants.js';
import { getSponsorBlockRefreshDelay, getSponsorBlockApiHost, SPONSORBLOCK_STATUS_EVENT } from '../../sponsorblock-refresh.js';

export function startRefresh(sb) {
  const key = 'enableSponsorBlockPeriodicRefresh';
  let timer = null;
  let inFlight = false;
  let empty = 0;
  let failures = 0;
  let due = null;
  let checked = null;
  let outcome = 'waiting';
  let signature;
  function playing() {
    const video = getVideo();
    return !!video && !document.hidden && !video.paused && !video.ended;
  }
  function publish() {
    const status = {
      primaryHost: getSponsorBlockApiHost(API.primary), fallbackHost: getSponsorBlockApiHost(API.fallback),
      lastApiHost: sb.lastApiHost, lastHttpStatus: sb.lastHttpStatus, lastCheckedAt: checked,
      nextCheckAt: due, outcome, segmentCount: sb.segments.length, refreshEnabled: configRead(key),
      playing: playing(), inFlight, timerActive: timer !== null
    };
    window.ytaf_sponsorBlockStatus = status;
    window.dispatchEvent(new CustomEvent(SPONSORBLOCK_STATUS_EVENT, { detail: status }));
  }
  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (!inFlight && due !== null && configRead(key) && playing()) {
      timer = setTimeout(() => {
        timer = null;
        if (playing() && configRead(key)) void check();
        else publish();
      }, Math.max(0, due - Date.now()));
    }
    publish();
  }
  async function check() {
    if (inFlight || sb.isDestroyed) return;
    inFlight = true;
    try {
      const segments = await fetchVideoSegments(sb, sb.videoID);
      if (sb.isDestroyed) return;
      checked = Date.now();
      failures = segments === null ? failures + 1 : 0;
      empty = segments && !segments.length ? empty + 1 : 0;
      outcome = segments === null ? 'error' : segments.length ? 'segments' : 'no segments';
      if (segments !== null) {
        const next = JSON.stringify(segments);
        if (signature !== next) sb.applySegments(segments);
        signature = next;
      }
    } finally {
      inFlight = false;
      if (!sb.isDestroyed) {
        due = Date.now() + getSponsorBlockRefreshDelay({hasSegments: sb.segments.length > 0,
          consecutiveEmptyChecks: empty, consecutiveFailures: failures});
        schedule();
      }
    }
  }
  for (const event of ['playing', 'pause', 'ended', 'visibilitychange']) sb.bag.listen(document, event, schedule, true);
  configAddChangeListener(key, schedule);
  sb.bag.add(() => {
    clearTimeout(timer);
    configRemoveChangeListener(key, schedule);
    window.ytaf_sponsorBlockStatus = null;
    window.dispatchEvent(new CustomEvent(SPONSORBLOCK_STATUS_EVENT));
  });
  return check();
}
