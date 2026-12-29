'use strict';
{
  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const svg = (tag, attrs = {}) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Theme: follows the system until the visitor chooses.
  const themeBtn = $('#theme');
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);
  const labelTheme = () => { themeBtn.textContent = isDark() ? 'Light mode' : 'Dark mode'; };
  themeBtn.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
    labelTheme();
  });
  systemDark.addEventListener('change', labelTheme);
  labelTheme();
  themeBtn.hidden = false;

  // Months are counted from January 2015. "to" is exclusive.
  const today = new Date();
  const now = (today.getFullYear() - 2015) * 12 + today.getMonth() + 1;
  const jobs = [
    { id: 'accenture', name: 'Accenture', from: 7, to: 40 },
    { id: 'axtria', name: 'Axtria', from: 40, to: 54 },
    { id: 'zs', name: 'ZS Associates', short: 'ZS', from: 54, to: 88 },
    { id: 'dunzo', name: 'Dunzo', from: 90, to: 108 }, // Jan 2024 overlaps and is counted once, under Tiger
    { id: 'tiger', name: 'Tiger Analytics', short: 'Tiger', from: 108, to: 114 },
    { id: 'tripadvisor', name: 'TripAdvisor', from: 114, to: 132 },
    { id: 'exl', name: 'EXL', from: 133, to: Math.max(now, 134) },
  ];
  jobs.forEach((j, i) => { j.color = `var(--c${i + 1})`; });
  const job = (id) => jobs.find((j) => j.id === id);
  const place = (c, x, y, s) => { c.style.transform = `translate(${x}px,${y}px) scale(${s})`; };

  // Opening titles: once per session, skippable, never for visitors who arrive at a section.
  const opening = (settle) => {
    const intro = $('#intro');
    const line = $('p', intro);
    let seen = !!location.hash;
    try { seen = seen || sessionStorage.getItem('seen') === '1'; sessionStorage.setItem('seen', '1'); } catch {}
    if (seen) { setTimeout(settle, 300); return; }
    root.classList.add('opening');
    intro.hidden = false;
    const timers = [];
    const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    const end = () => {
      timers.forEach(clearTimeout);
      events.forEach((e) => removeEventListener(e, end));
      root.classList.remove('opening');
      intro.style.opacity = 0;
      setTimeout(() => { intro.hidden = true; }, 800);
      settle();
    };
    const say = (text, at, ms) => timers.push(
      setTimeout(() => { line.textContent = text; line.classList.add('on'); }, at),
      setTimeout(() => line.classList.remove('on'), at + ms),
    );
    say('Every career leaves a trail of data.', 300, 1900);
    say('This is mine.', 2900, 1300);
    timers.push(setTimeout(end, 4600));
    events.forEach((e) => addEventListener(e, end, { passive: true }));
  };

  // Opening chart: scattered dots settle into one ordered dot per month.
  {
    const chart = $('#months');
    const cap = $('#monthcap');
    const resting = cap.textContent;
    const G = 31;
    const dots = [];
    const focus = (j, text) => {
      chart.classList.toggle('focus', !!j);
      dots.forEach((d) => d.c.classList.toggle('hot', d.j === j));
      cap.textContent = text || resting;
    };
    jobs.forEach((j) => {
      const first = dots.length;
      for (let m = j.from; m < j.to; m++) {
        const n = dots.length;
        const c = svg('circle', { r: 11.5 });
        c.style.fill = j.color;
        const month = new Date(2015, m).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
        c.addEventListener('pointerenter', () => focus(j, `${month}: ${j.name}`));
        c.addEventListener('pointerleave', () => focus(null));
        c.addEventListener('click', () => { location.hash = j.id; });
        chart.append(c);
        dots.push({ c, j, x: 14 + (n % 12) * G, y: 14 + Math.floor(n / 12) * G });
      }
      const link = svg('a', { href: '#' + j.id });
      const label = svg('text', { x: 392, y: 14 + ((first + dots.length - 1) / 2 / 12 - 0.46) * G + 6 });
      label.textContent = j.short || j.name;
      link.append(label);
      const len = `${j.name}: ${j.to - j.from} months`;
      link.setAttribute('aria-label', len);
      ['pointerenter', 'focus'].forEach((e) => link.addEventListener(e, () => focus(j, len)));
      ['pointerleave', 'blur'].forEach((e) => link.addEventListener(e, () => focus(null)));
      chart.append(link);
    });
    chart.setAttribute('viewBox', `0 0 500 ${Math.ceil(dots.length / 12) * G}`);
    const settle = () => dots.forEach((d, i) => { d.c.style.transitionDelay = `${i * 5}ms`; place(d.c, d.x, d.y, 1); });
    if (calm) settle();
    else {
      // Scatter across the whole window, converted into chart units.
      const box = chart.getBoundingClientRect();
      const unit = 500 / box.width;
      dots.forEach((d) => place(d.c,
        (Math.random() * root.clientWidth - box.left) * unit,
        (Math.random() * innerHeight - box.top) * unit,
        0.3 + Math.random() * 0.8));
      chart.getBoundingClientRect(); // commit the scattered state before animating
      opening(settle);
    }
  }

  // Story charts: each chapter has a pool of dots, rearranged for each of its steps.
  const W = 500;
  const H = 420;
  // Lays out n dots in a grid, filling from the bottom row up like a column chart.
  const grid = (n, cols, top = 0, height = H) => {
    const rows = Math.ceil(n / cols);
    const g = Math.min(W / cols, height / rows, 62);
    return Array.from({ length: n }, (_, i) => ({
      x: g / 2 + (i % cols) * g,
      y: top + height - g / 2 - Math.floor(i / cols) * g,
      s: g / 27,
      o: 1,
    }));
  };
  const GHOST = 0.16;
  const layouts = {
    // a of 100 dots remain; the rest are what was removed or missed
    cut: (a) => grid(100, 10).map((d, i) => (i < a ? d : { ...d, o: GHOST, s: d.s * 0.7 })),
    share: (a) => layouts.cut(a),
    // 100 dots, plus a new ones on top
    grow: (a) => grid(100 + a, 10).map((d, i) => (i < 100 ? { ...d, o: 0.32 } : d)),
    count: (a) => grid(a, a > 20 ? 10 : 5),
    pair: (a, b) => {
      const g = 44;
      const block = (n, top, o) => Array.from({ length: n }, (_, i) => ({ x: g / 2 + (i % 10) * g, y: top + g / 2 + Math.floor(i / 10) * g, s: g / 27, o }));
      return [...block(a, 40, 0.32), ...block(b, 260, 1)];
    },
  };
  const chapters = $$('.chapter').map((el) => {
    const stage = $('.stage', el);
    const field = $('.dots', el);
    const pool = Array.from({ length: 116 }, (_, i) => {
      const c = svg('circle', { r: 10 });
      c.style.transitionDelay = `${i * 3}ms`;
      c.style.opacity = 0.5;
      place(c, Math.random() * W, Math.random() * H, 0.4);
      field.append(c);
      return c;
    });
    return { el, stage, field, pool, scene: $('.scene', el), current: null };
  });
  const show = (step) => {
    const ch = chapters.find((c) => c.el.contains(step));
    if (step === ch.current) return;
    ch.current = step;
    const d = step.dataset;
    $('.big', ch.stage).textContent = d.big;
    $('.biglabel', ch.stage).textContent = d.label;
    $('.note', ch.stage).textContent = d.note;
    const spots = layouts[d.kind](+d.a, +d.b);
    ch.pool.forEach((c, i) => {
      const s = spots[i];
      c.style.opacity = s ? s.o : 0;
      if (s) place(c, s.x, s.y, s.s);
      else place(c, W / 2, H / 2, 0.2);
    });
    $$('text', ch.field).forEach((t) => t.remove());
    if (d.kind === 'pair') {
      [['Before', 28], ['After', 248]].forEach(([s, y]) => { const t = svg('text', { x: 4, y }); t.textContent = s; ch.field.append(t); });
    }
  };
  const steps = $$('.step');
  const watcher = new IntersectionObserver(
    (entries) => entries.forEach((e) => { if (e.isIntersecting) show(e.target); }),
    { rootMargin: '-55% 0px -44% 0px' },
  );
  steps.forEach((s) => watcher.observe(s));
  // The first chart of a chapter assembles as soon as its stage appears.
  const stages = new IntersectionObserver((entries) => entries.forEach((e) => {
    const ch = chapters.find((c) => c.stage === e.target);
    if (e.isIntersecting && !ch.current) show($('.step', ch.el));
  }), { threshold: 0.35 });
  const scenes = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)),
    { threshold: 0.12 },
  );
  chapters.forEach((c) => { stages.observe(c.stage); scenes.observe(c.scene); });

  // Timeline scrubber and scene parallax follow the scroll position.
  const segments = $$('.career li');
  const head = $('#head');
  let at = -2;
  const follow = () => {
    const mid = innerHeight * 0.5;
    let active = -1;
    let progress = 0;
    chapters.forEach((c, i) => {
      const box = c.el.getBoundingClientRect();
      if (box.top <= mid) { active = i; progress = Math.min(1, (mid - box.top) / box.height); }
      if (!calm && box.top < innerHeight && box.top > -innerHeight) {
        $$('[data-depth]', c.scene).forEach((g) => { g.setAttribute('transform', `translate(0 ${(-box.top * g.dataset.depth).toFixed(1)})`); });
      }
    });
    const seg = segments[Math.max(active, 0)];
    head.style.transform = `translateX(${seg.offsetLeft - segments[0].offsetLeft + seg.offsetWidth * progress}px)`;
    if (active === at) return;
    at = active;
    segments.forEach((li, i) => {
      li.className = i < active ? 'past' : '';
      if (i === active) $('a', li).setAttribute('aria-current', 'step');
      else $('a', li).removeAttribute('aria-current');
    });
  };
  let queued = false;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; follow(); }); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  follow();

  // Play: walks through every scene and chart. Any input hands control back.
  {
    const play = $('#play');
    const pause = $('#pause');
    const reel = [{ el: $('#prologue'), block: 'center', ms: 7000 }].concat(chapters.flatMap((c) => [{ el: c.el, block: 'start', ms: 4200 }, ...$$('.step', c.el).map((el) => ({ el, block: 'center', ms: 5600 }))]));
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    let timer = 0;
    let frame = 0;
    // Eased camera move. The target is re-read every frame so layout shifts can't strand it.
    const glide = (el, block) => {
      cancelAnimationFrame(frame);
      const from = scrollY;
      const began = performance.now();
      const goal = () => {
        const box = el.getBoundingClientRect();
        const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
        return scrollY + box.top - (block === 'center' ? (innerHeight - box.height) / 2 : margin);
      };
      const tick = (t) => {
        const k = calm ? 1 : Math.min(1, Math.max(0, (t - began) / 1500));
        const ease = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
        scrollTo({ top: from + (goal() - from) * ease, behavior: 'instant' });
        if (k < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      pause.hidden = true;
      inputs.forEach((e) => removeEventListener(e, stop));
    };
    const run = (i) => {
      if (i === reel.length) { stop(); $('#projects').scrollIntoView(); return; }
      const narrow = matchMedia('(max-width: 860px)').matches;
      glide(reel[i].el, narrow ? 'start' : reel[i].block);
      timer = setTimeout(run, reel[i].ms, i + 1);
    };
    const minutes = Math.round(reel.reduce((t, r) => t + r.ms, 0) / 60000);
    play.textContent = `Play the story (${minutes} min)`;
    play.hidden = false;
    play.addEventListener('click', () => {
      stop();
      pause.hidden = false;
      inputs.forEach((e) => addEventListener(e, stop, { passive: true }));
      run(0);
    });
  }

  $('#working').style.setProperty('--b', Math.min(17, 4 + now / 12));

  // Projects
  const projects = [
    ['exl', '+15%', 'Insurance AI strategy', 'Analytics and AI product strategy that expanded an enterprise insurance account.', ['AI products', 'Strategy']],
    ['tripadvisor', '50M+', 'AI Travel Assistant', 'Instrumentation, experiments and root-cause analysis behind a new AI product.', ['AI products', 'Product analytics', 'A/B testing']],
    ['tripadvisor', '+12%', 'Traveller conversion funnel', 'Found the behaviours that turn planners into bookers.', ['Product analytics']],
    ['tripadvisor', '−35%', 'Self-service AI dashboards', 'Let teams answer their own questions, so fewer came back as requests.', ['AI products', 'BI and automation']],
    ['tripadvisor', '−40%', 'Mixpanel rollout', 'Shortened the time from insight to decision across product and design.', ['Product analytics', 'BI and automation']],
    ['tiger', '−60%', 'Real-time client reporting', 'Automated pipelines and dashboards that cut reporting latency.', ['BI and automation']],
    ['dunzo', 'INR 1.8 Cr', 'Workforce planning', 'Monthly savings from statistical models of store staffing.', ['Forecasting', 'Operations']],
    ['dunzo', 'INR 5 lakh', 'Dark-store replenishment', 'Less waste every day, from a time-series model across about 100 stores.', ['Forecasting', 'Operations']],
    ['dunzo', '−55%', 'Last-mile delivery', 'Routing, batching, incentives and surge pricing to cut the cost of a task.', ['Operations']],
    ['dunzo', '+12%', 'Basket-size experiments', 'Controlled tests on search, small-cart fees and category design.', ['A/B testing', 'Product analytics']],
    ['dunzo', 'INR 1.1 Cr', 'Refund fraud prevention', 'Saved about this much each month by denying fraudulent claims.', ['Operations']],
    ['zs', '90%+', 'Product launch forecasting', 'Forecast accuracy on $100M+ launches, built on 100M+ patient records.', ['Forecasting', 'Strategy']],
    ['zs', '$20M', 'MedTech sales force strategy', 'Yearly savings identified for one of the largest MedTech companies.', ['Strategy']],
    ['axtria', '−50%', 'Physician sample automation', 'An R system that halved project delivery time.', ['BI and automation']],
  ];
  const filters = $('.filters');
  const list = $('.projects');
  const dot = (id) => { const i = make('i'); i.style.setProperty('--c', job(id).color); return i; };
  const cards = projects.map(([id, result, title, text, skills]) => {
    const el = make('article', {},
      make('b', { textContent: result }),
      make('h3', { textContent: title }),
      make('p', { textContent: text }),
      make('div', { className: 'at' }, dot(id), make('a', { href: '#' + id, textContent: job(id).name })));
    list.append(el);
    return { el, skills };
  });
  const apply = (skill) => {
    let shown = 0;
    cards.forEach((c) => { c.el.hidden = !!skill && !c.skills.includes(skill); if (!c.el.hidden) shown++; });
    $$('button', filters).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.skill === skill)));
    $('#count').textContent = skill ? `${shown} of ${cards.length} projects: ${skill}` : `All ${cards.length} projects`;
  };
  ['', ...new Set(projects.flatMap((p) => p[4]))].forEach((skill) => {
    const b = make('button', { type: 'button' }, make('span', { textContent: skill || 'All projects' }));
    b.dataset.skill = skill;
    if (skill) b.append(make('span', { className: 'pips' }, ...projects.filter((p) => p[4].includes(skill)).map((p) => dot(p[0]))));
    b.addEventListener('click', () => apply(b.getAttribute('aria-pressed') === 'true' ? '' : skill));
    filters.append(b);
  });
  apply('');
}
