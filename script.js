(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const OUT = 'cubic-bezier(.2,.8,.2,1)';

  /* Day and night toggle */
  const toggle = $('#theme');
  const isDark = () => root.dataset.theme === 'dark';
  function paint() {
    toggle.setAttribute('aria-checked', String(isDark()));
    $('meta[name="theme-color"]').content = isDark() ? '#12151f' : '#ffffff';
  }
  paint();
  toggle.addEventListener('click', () => {
    const flip = () => {
      root.dataset.theme = isDark() ? 'light' : 'dark';
      paint();
    };
    const next = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', next); } catch (e) {}
    if (!document.startViewTransition || calm.matches) return flip();
    const b = toggle.getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(flip);
    vt.ready.then(() => root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
    )).catch(() => {});
  });

  /* Dotted sky. Grain by day, twinkling stars by night, both follow the pointer. */
  (function () {
    const c = $('#sky'), g = c.getContext('2d'), H = 190, GAP = 7;
    let W = 0, dots = [], night = isDark() ? 1 : 0, px = -999, py = -999, raf = 0, visible = true;
    function size() {
      const d = Math.min(devicePixelRatio || 1, 2);
      W = c.clientWidth; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      dots = [];
      for (let y = 3; y < H; y += GAP) for (let x = 3; x < W; x += GAP) {
        const a = Math.random() * Math.pow(1 - y / H, 1.7);
        if (a > .05) dots.push({ x, y, a, star: Math.random() < .13, p: Math.random() * 6.3, v: .6 + Math.random() * 1.6 });
      }
      draw(0);
    }
    function draw(t) {
      const goal = isDark() ? 1 : 0;
      night = calm.matches ? goal : night + (goal - night) * .07;
      g.clearRect(0, 0, W, H);
      g.fillStyle = isDark() ? '#dfe6f5' : '#12151d';
      for (const o of dots) {
        const dx = o.x - px, dy = o.y - py, near = Math.max(0, 1 - Math.hypot(dx, dy) / 110);
        const tw = .55 + .45 * Math.sin(t / 1000 * o.v + o.p);
        const day = o.a * .55;
        const dark = o.star ? (.25 + o.a) * tw : o.a * .13;
        g.globalAlpha = Math.min(1, day * (1 - night) + dark * night + near * .5 * (o.a + .2));
        const s = 1.6 + near * 2.6 + (o.star ? night * .9 : 0);
        const k = near * 7;
        g.fillRect(o.x + dx / 110 * k - s / 2, o.y + dy / 110 * k - s / 2, s, s);
      }
    }
    let last = 0, moved = 0;
    function loop(t) {
      raf = 0;
      if (!visible || document.hidden) return;
      const busy = t - moved < 300 || Math.abs(night - (isDark() ? 1 : 0)) > .01;
      if (busy || t - last > 60) { draw(t); last = t; }
      if (!calm.matches && (busy || isDark())) raf = requestAnimationFrame(loop);
    }
    const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };
    addEventListener('resize', size);
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (e.clientX || e.clientY)) { px = e.pageX; py = e.pageY; if (py < H + 120) { moved = performance.now(); wake(); } } }, { passive: true });
    document.addEventListener('pointerleave', () => { px = py = -999; });
    document.addEventListener('visibilitychange', wake);
    toggle.addEventListener('click', wake);
    new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) wake(); }).observe(c);
    size(); wake();
  })();

  /* Scroll reveals, staggered for items that arrive together */
  const seen = new IntersectionObserver(list => {
    list.filter(e => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--wait', Math.min(i * .045, .25) + 's');
      e.target.classList.add('seen');
      seen.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  $$('[data-reveal]').forEach(e => seen.observe(e));

  /* Work and education rows */
  $$('.row-head').forEach(b => b.addEventListener('click', () => {
    b.setAttribute('aria-expanded', String(b.closest('.row').classList.toggle('open')));
  }));

  /* Project filter. Cards glide to their new place. */
  const cards = $$('.project'), tabs = $$('.filters button'), pill = $('.pill'), using = $('.using');
  function movePill() {
    const on = tabs.find(b => b.getAttribute('aria-pressed') === 'true');
    pill.style.opacity = on ? 1 : 0;
    if (on) { pill.style.width = on.offsetWidth + 'px'; pill.style.transform = `translateX(${on.offsetLeft}px)`; }
  }
  const below = [$('#skills'), $('#contact'), $('footer')];
  let run = 0;
  /* Leaving cards fade first, then the rest move, then new ones arrive.
     dir is the side they come from: 1 right, -1 left, matching the tabs. */
  async function show(match, dir) {
    const id = ++run;
    movePill();
    const leaving = cards.filter(c => !c.hidden && !match(c));
    if (!calm.matches && leaving.length) {
      await Promise.all(leaving.map(c => c.animate({ opacity: 0, transform: `translateX(${-14 * dir}px)` }, { duration: 130, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {})));
    }
    if (id !== run) return;
    const all = cards.concat(below);
    const before = new Map(all.filter(c => !c.hidden).map(c => [c, c.getBoundingClientRect()]));
    cards.forEach(c => { c.hidden = !match(c); c.classList.add('seen'); seen.unobserve(c); c.getAnimations().forEach(a => a.cancel()); });
    if (calm.matches) return;
    let n = 0;
    all.filter(c => !c.hidden).forEach(c => {
      const a = before.get(c), b = c.getBoundingClientRect();
      if (a && Math.abs(a.top - b.top) + Math.abs(a.left - b.left) < 1) return;
      c.animate(a
        ? [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }]
        : [{ opacity: 0, transform: `translateX(${22 * dir}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 300, delay: a ? 0 : 60 + 35 * n++, easing: OUT, fill: 'backwards' });
    });
  }
  let at = 0;
  function byGroup(f) {
    const to = tabs.findIndex(b => b.dataset.filter === f), dir = to < at ? -1 : 1;
    at = to;
    tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === f)));
    using.hidden = true;
    show(c => f === 'all' || c.dataset.cat === f, dir);
  }
  tabs.forEach(b => b.addEventListener('click', () => byGroup(b.dataset.filter)));
  $$('[data-skill]').forEach(b => b.addEventListener('click', () => {
    const s = b.dataset.skill;
    tabs.forEach(t => t.setAttribute('aria-pressed', 'false'));
    using.hidden = false;
    using.innerHTML = 'Projects using <b></b><button type="button">Show all</button>';
    $('b', using).textContent = s;
    $('button', using).onclick = () => byGroup('all');
    show(c => c.dataset.tech.split('|').includes(s), 1);
    $('#projects').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  }));
  movePill();
  addEventListener('resize', movePill);
  if (document.fonts) document.fonts.ready.then(movePill);

  /* Project sheet. Up and down opens and closes it, left and right changes project. */
  const sheet = $('#sheet'), body = $('.sheet-body'), page = $('#page');
  let list = [], pos = 0, busy = false;
  function fill() {
    const c = list[pos];
    body.replaceChildren();
    const add = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; body.append(e); return e; };
    add('h2', $('.peek', c).textContent).id = 'sheet-title';
    add('p', $('.desc', c).textContent);
    add('ul').append(...$$('.more li', c).map(l => l.cloneNode(true)));
    const t = add('p', '', 'tech');
    c.dataset.tech.split('|').forEach(x => { const s = document.createElement('span'); s.className = 'tag'; s.textContent = x; t.append(s); });
    const a = add('a', 'View on GitHub', 'btn solid');
    a.href = $('.repo', c).href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    $('.count').textContent = `${pos + 1} of ${list.length}`;
    $$('[data-go]').forEach(b => { b.hidden = list.length < 2; });
  }
  const cascade = (from, wait) => [...body.children].forEach((e, i) => e.animate(
    [{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }],
    { duration: 260, delay: wait + i * 40, easing: OUT, fill: 'backwards' }));
  const pause = ms => new Promise(r => setTimeout(r, ms));
  function openSheet(c) {
    list = cards.filter(x => !x.hidden); pos = list.indexOf(c); fill();
    root.style.setProperty('--ct', scrollY + 'px');
    root.style.setProperty('--cb', Math.max(0, page.offsetHeight - scrollY - innerHeight) + 'px');
    root.style.setProperty('--oy', scrollY + innerHeight / 2 + 'px');
    root.style.overflow = 'hidden';
    root.classList.add('moving');
    sheet.showModal(); sheet.scrollTop = 0;
    page.offsetWidth;
    root.classList.add('under');
    if (calm.matches) return;
    sheet.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 400, easing: OUT });
    cascade('translateY(14px)', 120);
  }
  async function closeSheet(y = 0) {
    if (busy || !sheet.open) return;
    busy = true;
    root.classList.remove('under');
    if (!calm.matches) {
      sheet.animate([{ transform: `translateY(${y}px)` }, { transform: 'translateY(100%)' }], { duration: 240, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      await pause(240);
    }
    sheet.close();
    sheet.getAnimations().forEach(a => a.cancel());
    sheet.style.transform = '';
    root.style.overflow = '';
    if (!calm.matches) await pause(220);
    root.classList.remove('moving');
    busy = false;
  }
  async function go(d) {
    if (busy || list.length < 2) return;
    busy = true;
    const h = sheet.offsetHeight;
    if (!calm.matches) {
      body.animate({ opacity: 0, transform: `translateX(${-28 * d}px)` }, { duration: 120, easing: 'ease-in', fill: 'forwards' });
      await pause(120);
    }
    pos = (pos + d + list.length) % list.length;
    fill(); body.getAnimations().forEach(a => a.cancel());
    if (!calm.matches) {
      sheet.animate([{ height: h + 'px' }, { height: sheet.offsetHeight + 'px' }], { duration: 260, easing: OUT });
      cascade(`translateX(${28 * d}px)`, 0);
    }
    busy = false;
  }
  cards.forEach(c => $('.peek', c).addEventListener('click', () => { if (!busy) openSheet(c); }));
  $$('[data-go]').forEach(b => b.addEventListener('click', () => go(+b.dataset.go)));
  $('.shut').addEventListener('click', () => closeSheet());
  sheet.addEventListener('click', e => { if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top + 1 || e.target === sheet && (e.clientX < sheet.getBoundingClientRect().left || e.clientX > sheet.getBoundingClientRect().right)) closeSheet(); });
  sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
  sheet.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
  let y0 = null, t0 = 0;
  [$('.grab'), $('.sheet-top')].forEach(g => {
    g.addEventListener('pointerdown', e => { if (e.target.closest('button') || busy) return; y0 = e.clientY; t0 = e.timeStamp; g.setPointerCapture(e.pointerId); });
    g.addEventListener('pointermove', e => { if (y0 !== null) sheet.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
    const end = e => {
      if (y0 === null) return;
      const d = Math.max(0, e.clientY - y0), quick = d > 30 && d / (e.timeStamp - t0) > .5;
      y0 = null;
      if (e.type === 'pointerup' && (d > 110 || quick)) return closeSheet(d);
      sheet.style.transform = '';
      if (d && !calm.matches) sheet.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 220, easing: OUT });
    };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  });
  let sx = 0, sy = 0;
  body.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  body.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.6) go(dx < 0 ? 1 : -1);
  }, { passive: true });

  /* Name moves from the page into the corner once it scrolls away */
  const mini = $('.mini');
  new IntersectionObserver(e => {
    const past = !e[0].isIntersecting;
    root.classList.toggle('past', past);
    mini.tabIndex = past ? 0 : -1;
    mini.setAttribute('aria-hidden', String(!past));
  }, { rootMargin: '-64px 0px 0px 0px' }).observe($('h1'));

  /* Copy email */
  const copy = $('#copy'), label = $('.lbl', copy);
  let timer;
  copy.addEventListener('click', async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(copy.dataset.email); }
    catch (e) {
      const r = document.createRange(); r.selectNodeContents($('.mailbox a'));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      ok = document.execCommand('copy');
    }
    copy.classList.toggle('done', ok);
    label.textContent = ok ? 'Copied' : 'Selected';
    clearTimeout(timer);
    timer = setTimeout(() => { copy.classList.remove('done'); label.textContent = 'Copy'; }, 1800);
  });

  /* Dock. Icons swell near the pointer and the dot tracks the section in view. */
  const dock = $('.dock'), icons = $$('.dock-i');
  if (matchMedia('(hover: hover) and (min-width: 621px)').matches && !calm.matches) {
    dock.addEventListener('pointermove', e => icons.forEach(i => {
      const b = i.getBoundingClientRect(), d = Math.abs(e.clientX - b.left - b.width / 2);
      i.style.setProperty('--k', Math.pow(Math.max(0, 1 - d / 110), 1.4).toFixed(3));
    }));
    dock.addEventListener('pointerleave', () => icons.forEach(i => i.style.setProperty('--k', 0)));
  }
  const spots = icons.filter(i => i.getAttribute('href')[0] === '#').map(i => [i, $(i.getAttribute('href'))]);
  let queued = false;
  function track() {
    queued = false;
    let now = spots[0][0];
    spots.forEach(([i, s]) => { if (s.getBoundingClientRect().top < innerHeight * .45) now = i; });
    spots.forEach(([i]) => i === now ? i.setAttribute('aria-current', 'true') : i.removeAttribute('aria-current'));
  }
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(track); } }, { passive: true });
  track();
})();
