// The character at the side of a page: it says a word, and it stays on the screen while the visitor scrolls.
// The message opens without this script also. The installer pages have a copy of this file.
//
// How it moves: the script reads where each line of text, picture, button and table is on the screen, and makes a map
// of the free places. The character looks for the best free place, and for a way around the obstacles to go there.
// It likes other places when the visitor scrolls up than when the visitor scrolls down, thus the way is different.
// It always looks at the text: each character has pictures that are turned to the left, to the front and to the right.
// If there is no free place, it waits at the edge of the screen, partly behind it.
// If the visitor asked the system for less movement, it does not travel: it appears in a free place after the scroll.
//
// When nothing occurs on the page for some time, it looks up, then it knocks on the glass of the monitor and offers help,
// and after two minutes it sleeps. Each action has a sound. The visitor can set all sounds to off in the message.
// Browsers permit sound only after the visitor selected something or pressed a key.
(() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // The part of the picture that is not transparent: left, top, right, bottom
  const BODY = { ampelia: [.04, .03, .96, .95], rackford: [.03, .12, .97, .89], flickett: [.22, .14, .85, .67] };

  // ---------- The sounds ----------
  let mute = false, blocked = false;
  try { mute = sessionStorage.getItem('sounds') === 'off'; } catch { /* no storage: the choice is for this page only */ }
  for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { blocked = false; }, { capture: true, passive: true });

  // ---------- The obstacles ----------
  const THINGS = 'img,svg,video,canvas,iframe,input,button,select,textarea,pre,table,.notice,esp-web-install-button';
  let flow = [], live = [], liveRoots = [], tall = 0;
  const shown = (r) => r.width > 2 && r.height > 2;
  function rectsOf(root, skip) {
    const out = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (n.nodeType === 3) return n.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        if (n.matches('.character,script,style,noscript,.sr-only,.skip,.wave,dialog') || skip?.includes(n)) return NodeFilter.FILTER_REJECT;
        const s = getComputedStyle(n);
        return s.display === 'none' || s.visibility === 'hidden' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    const range = document.createRange();
    for (let n; (n = walk.nextNode());) {
      if (n.nodeType === 3) { range.selectNodeContents(n); for (const r of range.getClientRects()) if (shown(r)) out.push([r.left, r.top, r.right, r.bottom, /^H[1-4]$/.test(n.parentElement.closest('h1,h2,h3,h4')?.tagName) ? 1 : 0]); }
      else if (n.matches(THINGS)) { const r = n.getBoundingClientRect(); if (shown(r)) out.push([r.left, r.top, r.right, r.bottom, n.matches('img,video') ? 1 : 0]); }
    }
    return out;
  }
  function measure() {
    // Parts that do not move with the page (fixed or sticky) are measured again for each new map
    liveRoots = [...document.body.querySelectorAll('header,nav,aside,div')].filter((e) => !e.closest('.character') && /fixed|sticky/.test(getComputedStyle(e).position) && shown(e.getBoundingClientRect()));
    liveRoots = liveRoots.filter((e) => !liveRoots.some((o) => o !== e && o.contains(e)));
    flow = rectsOf(document.body, liveRoots).map(([l, t, r, b, k]) => [l + scrollX, t + scrollY, r + scrollX, b + scrollY, k]).sort((a, b) => a[1] - b[1]);
    tall = flow.reduce((m, r) => Math.max(m, r[3] - r[1]), 0);
  }
  function obstacles(vh) {
    const out = [], y = scrollY, x = scrollX;
    let a = 0, b = flow.length;
    while (a < b) { const m = (a + b) >> 1; flow[m][1] < y - tall - 280 ? a = m + 1 : b = m; }
    for (; a < flow.length && flow[a][1] < y + vh + 280; a++) { const r = flow[a]; if (r[3] > y - 280) out.push([r[0] - x, r[1] - y, r[2] - x, r[3] - y, r[4]]); }
    return out.concat(live);
  }

  // ---------- One character ----------
  function character(aside) {
    const details = aside.querySelector('details'), summary = details.querySelector('summary'), panel = details.querySelector('p');
    const name = summary.querySelector('img').getAttribute('src').match(/(\w+)-rest/)?.[1], f = BODY[name] || [0, 0, 1, 1];
    const text = panel.querySelector('span'), usual = text?.textContent;
    const fw = f[2] - f[0], fh = f[3] - f[1];
    let roam = false, W = 0;                       // W: the width of the picture at its usual place
    let x = 0, y = 0, vx = 0, vy = 0, size = 0, turn = 0;   // the centre of the body on the screen, and its width
    let path = [], goal = null, planned = 0, dir = 1, lastY = scrollY, speed = 0, frame = 0, before = 0, openAt = 0, timer = 0;

    // ---------- Look at the text ----------
    const pictures = [...summary.querySelectorAll('img')].map((img) => [img, img.getAttribute('src').replace('.webp', '')]);
    const TURN = { left: '', front: '-front', right: '-right' };   // the normal picture looks to the left
    let face = 'left', later = 0, loaded;
    let pose = '';                                 // '-sleep' or '-tap': a special picture in place of the normal picture
    const show = (f) => pictures.forEach(([img, src], i) => { img.src = pose && !i ? `${src.replace('-rest', pose)}.webp` : `${src}${TURN[f]}.webp`; });
    function look(f) {
      if (f === face) return;
      face = f; clearTimeout(later); effect('turn'); show('front');   // it turns through the front
      later = setTimeout(() => show(face), 110);
    }
    function lookAt(list) {                         // on which side is more text near the character?
      let l = 0, r = 0;
      for (const [a, t, b, e] of list) {
        const far = Math.max(0, t - y - size / 2, y - size / 2 - e); if (far > 160) continue;
        const near = (e - t) * Math.exp(-far / 60), dl = Math.max(0, x - b), dr = Math.max(0, a - x);
        l += near * clamp(Math.min(b, x) - a, 0, 300) * Math.exp(-dl / 250);
        r += near * clamp(b - Math.max(a, x), 0, 300) * Math.exp(-dr / 250);
      }
      if (l > r * 1.25) look('left'); else if (r > l * 1.25) look('right');
    }

    // ---------- Say something about the section beside it ----------
    const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const notes = new Map([...details.querySelectorAll('[data-near]')].map((p) => [plain(p.dataset.near), p.textContent]));
    let marked;
    function section() {                            // it starts with the last title that is not below the middle of the character
      const r = summary.getBoundingClientRect(), middle = (r.top + r.bottom) / 2; let found = null;
      for (const h of document.querySelectorAll('main h1,main h2,main h3')) if (!h.closest('.character,nav,aside,starlight-toc') && h.getClientRects().length && h.getBoundingClientRect().top <= middle) found = h;
      return found;
    }
    function speakAbout() {
      marked?.classList.remove('spoken'); marked = section();
      const note = marked && notes.get(plain(marked.textContent));
      if (text) text.textContent = note || usual;
      if (note) marked.classList.add('spoken'); else marked = null;
    }

    const visible = () => aside.getClientRects().length > 0;
    const roamSize = () => innerWidth < 700 ? 50 : innerWidth < 1100 ? 64 : 88;
    function homeBox() {                            // the usual place, without the effect of a sticky column
      const fixed = aside.closest('.right-sidebar'), side = aside.closest('.side');
      const stuck = side?.getBoundingClientRect().top;
      if (side) side.style.position = 'static';
      const r = aside.getBoundingClientRect(), w = W || summary.offsetWidth;
      const held = side && Math.abs(side.getBoundingClientRect().top - stuck) > 2;   // the column stays on the screen now: its place is not free
      if (side) side.style.position = '';
      const right = innerWidth < 1100 && !fixed, left = right ? r.right - w : r.left;
      const on = held ? false : fixed ? scrollY < 60 : r.top > 4 && r.top + w < innerHeight + 4;
      return { on, x: left + w * (f[0] + fw / 2), y: r.top + w * (f[1] + fh / 2), size: w * fw };
    }
    function draw() {
      const s = size / (W * fw), cx = x - ((f[0] + f[2]) / 2 - .5) * W * s, cy = y - ((f[1] + f[3]) / 2 - .5) * W * s;
      details.style.transform = `translate3d(${(cx - W / 2).toFixed(1)}px,${(cy - W / 2).toFixed(1)}px,0)`;
      summary.style.transform = `rotate(${turn.toFixed(1)}deg) scale(${s.toFixed(3)})`;
    }
    function leave() {                              // from the usual place to free movement
      const h = homeBox(); W = summary.offsetWidth;
      const r = summary.getBoundingClientRect();
      if (details.open) { details.open = false; }
      [x, y, size] = [r.left + W * (f[0] + fw / 2), r.top + W * (f[1] + fh / 2), W * fw];
      if (y < -W || y > innerHeight + W) [x, y, size] = [innerWidth + roamSize() / 2, innerHeight * .6, roamSize()];   // its usual place is far away: it comes from the edge
      const mark = [...document.querySelectorAll('h2,h1,footer')].find((e) => e.getBoundingClientRect().top > 0), was = mark?.getBoundingClientRect().top;
      aside.style.minHeight = `${W}px`; aside.classList.add('roams');
      details.style.width = `${W}px`;
      for (const [k, v] of Object.entries({ l: f[0], t: f[1], r: 1 - f[2], b: 1 - f[3] })) summary.style.setProperty(`--${k}`, `${v * 100}%`);
      loaded ||= pictures.flatMap(([, src]) => Object.values(TURN).map((v) => { const i = new Image(); i.src = `${src}${v}.webp`; return i; }));
      roam = true; vx = vy = 0; path = []; goal = null; draw(); effect('move');
      const jump = mark ? mark.getBoundingClientRect().top - was : 0;   // the page must not jump when a message closes
      if (Math.abs(jump) > 1) { scrollBy({ top: jump, behavior: 'instant' }); lastY = scrollY; }
      return h;
    }
    function arrive() {
      roam = false; aside.classList.remove('roams'); aside.style.minHeight = '';
      details.style.transform = details.style.width = details.style.opacity = summary.style.transform = ''; turn = 0; look('left');   // at its usual place, the text is at the left
    }

    // ---------- The map, the best place and the way ----------
    function seen() {                               // all obstacles on the screen now
      live = liveRoots.flatMap((e) => rectsOf(e).concat(getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' && e.offsetHeight < innerHeight / 2 ? [[...'left top right bottom'.split(' ').map((k) => e.getBoundingClientRect()[k]), 0]] : []));
      return obstacles(innerHeight);
    }
    let C = 10, nx = 0, ny = 0, ox = 0, block, dist, from, heap;
    function plan(home) {
      const vw = document.documentElement.clientWidth, vh = innerHeight, B = roamSize(), H = B * fh / fw, pad = vw < 700 ? 1 : 7;
      const list = seen(); lookAt(list);
      const hide = B * .62;    // a maximum of 62% of the body can be behind the edge
      C = clamp(Math.sqrt((vw + 2 * hide) * vh / 9000), 7, 16); ox = -hide + B / 2;
      nx = Math.floor((vw + 2 * hide - B) / C) + 1; ny = Math.max(1, Math.floor((vh - H - 12) / C) + 1);
      const n = nx * ny, oy = H / 2 + 6;
      if (!block || block.length !== n) { block = new Uint8Array(n); dist = new Float64Array(n); from = new Int32Array(n); }
      block.fill(0);
      // The text comes nearer during a scroll: make each obstacle longer in that direction
      const up = speed > 0 ? clamp(speed * 420, 0, 260) : 0, down = speed < 0 ? clamp(-speed * 420, 0, 260) : 0;
      for (const [l, t, r, b] of list) {
        const a0 = Math.max(0, Math.ceil((l - pad - B / 2 - ox) / C)), a1 = Math.min(nx - 1, Math.floor((r + pad + B / 2 - ox) / C));
        const b0 = Math.max(0, Math.ceil((t - pad - up - H / 2 - oy) / C)), b1 = Math.min(ny - 1, Math.floor((b + pad + down + H / 2 - oy) / C));
        for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) block[j * nx + i] = 1;
      }
      // The shortest way to each place. A way through text is possible only if there is no other way
      const at = (px, py) => clamp(Math.round((py - oy) / C), 0, ny - 1) * nx + clamp(Math.round((px - ox) / C), 0, nx - 1);
      const start = at(x, y); dist.fill(1e9); from.fill(-1); dist[start] = 0; heap = [[0, start]];
      const push = (d, k) => { let i = heap.push([d, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= d) break; heap[i] = heap[p]; i = p; } heap[i] = [d, k]; };
      const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
      while (heap.length) {
        const [d, k] = pop(); if (d > dist[k]) continue;
        const i = k % nx, j = (k - i) / nx;
        for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
          const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= nx || b >= ny) continue;
          const m = b * nx + a, e = d + (di && dj ? 1.414 : 1) * C * (block[m] ? 14 : 1);
          if (e < dist[m]) { dist[m] = e; from[m] = k; push(e, m); }
        }
      }
      // The best place. Down: low, in wide curves at the right. Up: high, and as far to the left as the free space permits
      const s = scrollY, wantX = dir > 0 ? vw * (.84 + .13 * Math.sin(s / 290)) : vw * (.14 + .1 * Math.sin(s / 230 + 2));
      const wantY = vh * (dir > 0 ? .62 + .2 * Math.sin(s / 370 + 1) : .34 + .18 * Math.sin(s / 250));
      const points = list.filter((r) => r[4]);       // titles and pictures are interesting
      let best = -1, low = 1e9;
      const score = (k) => {
        const i = k % nx, px = ox + i * C, py = oy + (k - i) / nx * C;
        let c = dist[k] * .32 + Math.abs(px - wantX) * .5 + Math.abs(py - wantY) * .75 + Math.max(0, B / 2 - px, px + B / 2 - vw) * 5;
        for (const [l, t, r, b] of points) if (py > t - H / 2 && py < b + H / 2 && (Math.abs(px - r) < B * 1.1 || Math.abs(px - l) < B * 1.1)) { c -= 70; break; }
        return c;
      };
      for (let k = 0; k < n; k++) if (!block[k]) { const c = score(k); if (c < low) { low = c; best = k; } }
      if (home) best = at(home.x, home.y);
      else if (goal) { const k = at(goal.x, goal.y); if (!block[k] && score(k) < low + 18) best = k; }   // do not change its mind for a small advantage
      if (best < 0) best = at(vw + hide - B / 2, clamp(y, oy, vh - oy));
      goal = { x: ox + best % nx * C, y: oy + Math.floor(best / nx) * C };
      path = []; for (let k = best; k >= 0; k = from[k]) path.push(k);
      path.reverse();
      return { B, oy, at };
    }
    const spot = (k) => [ox + k % nx * C, H2 + Math.floor(k / nx) * C];
    let H2 = 0;
    function clear(x0, y0, x1, y1) {                // is the straight line free?
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / C * 1.5);
      for (let i = 1; i <= n; i++) { const a = Math.round((x0 + (x1 - x0) * i / n - ox) / C), b = Math.round((y0 + (y1 - y0) * i / n - H2) / C); if (a < 0 || b < 0 || a >= nx || b >= ny || block[b * nx + a]) return false; }
      return true;
    }

    function step(now) {
      frame = 0;
      if (!visible()) { if (roam) arrive(); return; }
      const dt = clamp(now - before, 4, 50); before = now;
      const moved = scrollY - lastY; lastY = scrollY;
      if (Math.abs(moved) > .5 && roam) effect('move');
      speed += ((moved / dt) - speed) * .35; if (Math.abs(speed) < .01) speed = 0;
      if (Math.abs(moved) > .5) dir = moved > 0 ? 1 : -1;
      const home = homeBox();
      if (!roam) { if (home.on) return; leave(); }
      if (details.open) {                           // it waits while the visitor reads, and then continues
        if (Math.abs(scrollY - openAt) < 90 && !home.on) return;
        details.open = false;
      }
      if (still.matches) return quiet(home);
      if (now - planned > 45 || !path.length) { const p = plan(home.on ? home : null); H2 = p.oy; planned = now; }
      // Go to the farthest point of the way that is in a free straight line
      const cell = (px, py) => block[clamp(Math.round((py - H2) / C), 0, ny - 1) * nx + clamp(Math.round((px - ox) / C), 0, nx - 1)];
      const over = cell(x, y);
      while (path.length > 2 && Math.hypot(spot(path[1])[0] - x, spot(path[1])[1] - y) < C * 1.2) path.shift();   // these points are behind it now
      let i = Math.min(1, path.length - 1);
      if (over || (path.length > 1 && block[path[1]])) { while (i < path.length - 1 && block[path[i]]) i++; }       // leave the text on the shortest way
      else for (let k = Math.min(path.length - 1, 14); k > i; k--) { const [a, b] = spot(path[k]); if (clear(x, y, a, b)) { i = k; break; } }
      let [tx, ty] = path.length ? spot(path[i]) : [x, y];
      if (i >= path.length - 1) { if (home.on) [tx, ty] = [home.x, home.y]; else [tx, ty] = [goal.x, goal.y]; }
      const left = Math.max(0, path.length - 1 - i) * C + Math.hypot(tx - x, ty - y), d = Math.hypot(tx - x, ty - y) || 1;
      const v = Math.min(left * (home.on ? .011 : .0075), 1.7) + (over ? 1.1 : 0) + Math.min(Math.abs(speed), 1.5) * .5;   // pixels for each millisecond
      const k = 1 - Math.exp(-dt / (over ? 25 : 90)); vx += ((tx - x) / d * v - vx) * k; vy += ((ty - y) / d * v - vy) * k;
      let mx = vx * dt, my = vy * dt; const m = Math.hypot(mx, my); if (m > left) { mx *= left / m; my *= left / m; }
      if (!over && !clear(x, y, x + mx, y + my)) { const q = Math.min(1, Math.max(m, v * dt) / d); mx = (tx - x) * q; my = (ty - y) * q; vx = mx / dt; vy = my / dt; }   // no wide curve through text
      x += mx; y += my;
      const q = size * .12;                         // a part of it is always on the screen
      x = clamp(x, -q, document.documentElement.clientWidth + q); y = clamp(y, q, innerHeight - q);
      const B = home.on ? home.size - (home.size - roamSize()) * clamp(left / 160, 0, 1) : roamSize();
      size += (B - size) * (1 - Math.exp(-dt / 120));
      turn += (clamp(vx * 16, -14, 14) - turn) * (1 - Math.exp(-dt / 110));
      details.style.opacity = over && !home.on ? .35 : 1;
      if (home.on && left < 1.5 && Math.abs(size - home.size) < 1.5) return arrive();
      draw();
      if (left > .6 || speed || Math.abs(turn) > .3 || Math.abs(size - B) > .5) wake(); else vx = vy = 0;
    }
    function quiet(home) {                          // less movement: it is not visible during the scroll, and then appears in a free place
      details.style.opacity = 0; clearTimeout(timer);
      timer = setTimeout(() => {
        speed = 0; const h = homeBox(); if (h.on) return arrive();
        [x, y] = [innerWidth, innerHeight / 2]; goal = null; plan(null); [x, y] = [goal.x, goal.y]; size = roamSize(); lookAt(obstacles(innerHeight)); turn = 0; draw(); details.style.opacity = 1;
      }, 180);
    }
    const wake = () => { frame ||= requestAnimationFrame(step); };

    // ---------- The sound of each action ----------
    let sound, noise, soft = -1e9;                  // sound: its word. noise: the sound of an action
    const file = (n) => summary.dataset.sound.replace(/[^/]*$/, `${name}-${n}.mp3`);
    function effect(n, ready) {
      const now = performance.now(), often = n === 'move' || n === 'turn';   // these actions occur frequently: one sound in six seconds is sufficient
      if (mute || blocked || document.hidden || (often && (now - soft < 6000 || still.matches || (sound && !sound.paused)))) return Promise.resolve();
      soft = now; noise?.pause(); noise = ready || new Audio(file(n));
      return noise.play().catch((e) => { if (e.name === 'NotAllowedError') blocked = true; });
    }
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'sounds';
    button.addEventListener('click', () => {
      mute = !mute; for (const c of all) c.label();
      try { mute ? sessionStorage.setItem('sounds', 'off') : sessionStorage.removeItem('sounds'); } catch { /* no storage */ }
      if (mute) { sound?.pause(); noise?.pause(); } else effect('help');
    });
    const label = () => { button.textContent = mute ? 'Sounds: off' : 'Sounds: on'; };
    label(); panel.append(button);

    // ---------- When nothing occurs on the page ----------
    const mark = document.createElement('span'), rings = [0, 1, 2].map(() => document.createElement('span'));
    mark.className = 'mark'; mark.hidden = true; mark.ariaHidden = 'true';
    for (const g of rings) { g.className = 'ring'; g.ariaHidden = 'true'; }
    const knocks = (on) => document.documentElement.classList.toggle('knocks', on);   // the rings are visible, and the page does not become wider
    const KNOCK = { ampelia: [72, 24], rackford: [50, 24], flickett: [53, 40] }[name] || [50, 30];   // where it touches the glass
    for (const g of rings) { g.style.left = `${KNOCK[0]}%`; g.style.top = `${KNOCK[1]}%`; }
    mark.style.top = `${f[1] * 100}%`;
    summary.append(mark, ...rings);
    const picture = pictures[0][0]; picture.style.transformOrigin = `${(f[0] + f[2]) * 50}% ${(f[1] + f[3]) * 50}%`;
    let waits = [], steps = [], moves = [], rounds = 0, calm = false, asleep = false, up = false, knock;   // steps: the parts of an action that started
    const done = new Set();
    const play = (e, frames, o) => { const a = e.animate(frames, o); moves.push(a); return a; };
    const HOP = [{ transform: 'none' }, { transform: 'translateY(-9%)', easing: 'ease-in' }, { transform: 'none' }];
    function sign(s) {                              // at the top corner of the character, on the side that is on the screen
      const b = summary.getBoundingClientRect(), edge = b.left + b.width * f[2] > document.documentElement.clientWidth - 12;
      mark.style.left = `${(edge ? f[0] : f[2]) * 100}%`; mark.textContent = s; mark.hidden = false;
    }
    const after = (ms, f) => waits.push(setTimeout(f, ms)), then = (ms, f) => steps.push(setTimeout(f, ms));
    const free = () => visible() && !document.hidden && !details.open && !still.matches && !frame && details.style.opacity !== '0.35'
      && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input,textarea,select,[contenteditable]') && ![...document.querySelectorAll('video')].some((v) => !v.paused);
    function readingTime() {                        // of the text that is on the screen now, at 200 words in a minute
      let words = 0; const walk = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) {
        const e = n.parentElement; if (!n.data.trim() || e.closest('.character,script,style')) continue;
        const r = e.getBoundingClientRect(); if (r.height < 2) continue;
        words += n.data.trim().split(/\s+/).length * clamp((Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height, 0, 1);
      }
      return clamp(words * 300, 20000, 90000);
    }
    function rest() {                               // stop each action and show the usual picture
      for (const t of waits.concat(steps)) clearTimeout(t); for (const a of moves) a.cancel();
      waits = []; steps = []; moves = []; mark.hidden = true; knocks(false);
      if (pose || up) { pose = ''; up = false; show(face); }
      asleep = false;
    }
    function expect() {                             // start to wait again
      for (const t of waits) clearTimeout(t); waits = [];
      if (details.open || still.matches || document.hidden) return;
      after(1000, () => {
        const t = readingTime();
        after(t, lookUp); after(t + 15000, tap); after(Math.max(119000, t + 45000), sleep);
      });
    }
    const wanted = () => free() && !calm && rounds < 3 && !done.has(section());
    function lookUp() {
      if (!wanted()) return;
      for (const p of ['-tap', '-sleep']) new Image().src = `${pictures[0][1].replace('-rest', p)}.webp`;
      if (!mute) { knock = new Audio(file('tap')); knock.preload = 'auto'; }
      up = true; effect('look'); show('front'); play(picture, HOP, { duration: 420, easing: 'ease-out' });
      then(1700, () => { up = false; show(face); });
    }
    function tap() {                                // it comes nearer and knocks on the glass three times
      if (!wanted()) return;
      done.add(section()); rounds++;
      const b = summary.getBoundingClientRect(), cx = b.left + b.width * (f[0] + f[2]) / 2, cy = b.top + b.height * (f[1] + f[3]) / 2, list = seen();
      let s = 1.6;                                  // as near as possible, but it must not hide text
      while (s > 1.05 && list.some(([l, t, r, e]) => l < cx + b.width * fw / 2 * s && r > cx - b.width * fw / 2 * s && t < cy + b.height * fh / 2 * s && e > cy - b.height * fh / 2 * s)) s -= .1;
      let started = false;
      const start = () => {
        if (started || !free()) return; started = true;
        pose = '-tap'; show('front'); knocks(true);
        const at = (ms, k, easing = 'ease-in-out') => ({ offset: ms / 1900, transform: `scale(${(1 + (s - 1) * k).toFixed(3)}) rotate(${(k === 1 ? -5 : 0)}deg)`, easing });
        play(picture, [at(0, 0), at(270, .8, 'ease-in'), at(350, 1, 'ease-out'), at(460, .75, 'ease-in'), at(600, 1, 'ease-out'), at(710, .75, 'ease-in'), at(850, 1, 'ease-out'), at(1000, .8), at(1500, .8), at(1900, 0)], { duration: 1900 });
        rings.forEach((g, i) => play(g, [{ transform: 'translate(-50%,-50%) scale(.2)', opacity: .95 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: 620, delay: 350 + i * 250, easing: 'ease-out' }));
        then(1450, () => { effect('help'); sign('?'); play(mark, [{ scale: 0 }, { scale: 1.25 }, { scale: 1 }], { duration: 320 }); });
        then(1900, () => { knocks(false); pose = ''; show(face); });
      };
      const a = knock; knock = null;
      if (a) effect('tap', a).then(start); then(a ? 500 : 0, start);   // the sound and the movement start together
    }
    function sleep() {
      if (!free()) return;
      rest(); asleep = true; pose = '-sleep'; show('front'); effect('sleep');
      sign('z z');
      play(picture, [{ transform: 'none' }, { transform: 'translateY(3%) rotate(3deg)' }, { transform: 'none' }], { duration: 1600, easing: 'ease-in-out' });
      play(mark, [{ translate: '0 60%', scale: .5, opacity: 0 }, { translate: '0 0', scale: 1, opacity: 1 }], { duration: 1500, iterations: 2, easing: 'ease-out' });
    }
    function active(moved) {                        // the visitor does something. Movement of the pointer does not remove the offer to help
      if (asleep) { rest(); effect('wake'); play(picture, HOP, { duration: 420, easing: 'ease-out' }); }
      else if (moved) rest();
      else if (pose || moves.some((a) => a.playState === 'running')) return;   // let it complete the action
      expect();
    }

    // ---------- The message and the word ----------
    summary.addEventListener('click', () => {
      sound?.pause(); rest();
      if (details.open) { calm = true; effect('close'); return; }   // this click closes the message: the visitor does not want help now
      openAt = scrollY;
      speakAbout();
      if (roam) place();
      noise?.pause();
      if (!mute) { sound = new Audio(summary.dataset.sound); sound.play().catch(() => {}); }   // no sound is not an error
    });
    details.addEventListener('toggle', () => { if (!details.open) { marked?.classList.remove('spoken'); sound?.pause(); wake(); } expect(); });
    function place() {                              // put the message where it covers nothing, or as little as possible
      const vw = document.documentElement.clientWidth, vh = innerHeight, w = Math.min(224, vw - 24), s = size / 2, h2 = s * fh / fw;
      const words = panel.textContent.length, h = 92 + Math.ceil(words / (w / 8.2)) * 23, list = obstacles(vh);
      let low = 1e9, px = 12, py = 12;
      for (let b = 12; b <= vh - h - 12; b += 12) for (let a = 12; a <= vw - w - 12; a += 12) {
        const gx = Math.max(0, a - x - s, x - s - a - w), gy = Math.max(0, b - y - h2, y - h2 - b - h);
        let c = gx || gy ? Math.hypot(gx, gy) * 30 : 1e7;
        for (const [l, t, r, q] of list) c += Math.max(0, Math.min(r, a + w) - Math.max(l, a)) * Math.max(0, Math.min(q, b + h) - Math.max(t, b));
        if (c < low) { low = c; px = a; py = b; }
      }
      const o = details.style.transform.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px/);
      panel.style.width = `${w}px`; panel.style.left = `${px - o[1]}px`; panel.style.top = `${py - o[2]}px`;
    }

    addEventListener('scroll', wake, { passive: true });
    return { wake, active, label, reset() { W = 0; if (roam) { const keep = [x, y]; arrive(); if (visible()) { if (!homeBox().on) { leave(); [x, y] = [clamp(keep[0], 0, innerWidth), clamp(keep[1], 0, innerHeight)]; } } } wake(); } };
  }

  // What the visitor does
  let px = 0, py = 0, told = 0, was = scrollY;
  const tell = (moved) => { const now = performance.now(); if (!moved && now - told < 250) return; told = now; for (const c of all) c.active(moved); };
  const all = [...document.querySelectorAll('.character')].map(character);
  let width = innerWidth, wait = 0;
  const again = () => { clearTimeout(wait); wait = setTimeout(() => { measure(); const w = innerWidth !== width; width = innerWidth; for (const c of all) w ? c.reset() : c.wake(); }, 80); };
  measure();
  for (const c of all) c.wake();
  addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - px, e.clientY - py) < 4) return; px = e.clientX; py = e.clientY; tell(false); }, { passive: true });
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => tell(false), { passive: true });
  addEventListener('scroll', () => { if (Math.abs(scrollY - was) < 1) return; was = scrollY; tell(true); }, { passive: true });   // Firefox sends this event also when nothing moved
  document.addEventListener('visibilitychange', () => tell(true));
  tell(true);
  addEventListener('resize', again); addEventListener('load', again); document.fonts?.ready.then(again);
  new ResizeObserver(again).observe(document.body);
})();
