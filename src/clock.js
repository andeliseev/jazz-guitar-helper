// The metronome's clock (startClock in app.js): a worker whose timer wakes the scheduler. A worker's
// timers keep time while the window is behind others or minimized, where the page's own are slowed
// down. A number of ms starts it ticking that often; 0 stops it.
let timer = 0;

onmessage = (e) => {
  clearInterval(timer);
  timer = e.data ? setInterval(() => postMessage(0), e.data) : 0;
};
