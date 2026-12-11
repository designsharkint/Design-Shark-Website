/* Design Shark International: all motion is GSAP (+ ScrollTrigger) with Lenis for scrolling. */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lenis = null, menuTl = null;

  /* ---------- Images: initials if a team photo is missing, hide broken Mezer shots ---------- */
  function initials(name) { return (name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  function broken(img) {
    if (img.classList.contains('tav')) {
      var s = document.createElement('span');
      s.className = 'tav init'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', img.alt);
      s.textContent = initials(img.alt); img.replaceWith(s);
    } else {
      var fig = img.closest('.shots figure'); if (fig) fig.style.display = 'none';
    }
  }
  function initImages() {
    document.addEventListener('error', function (e) { if (e.target && e.target.tagName === 'IMG') broken(e.target); }, true);
    $$('img.tav, .shots img').forEach(function (i) { if (i.complete && i.naturalWidth === 0) broken(i); });
  }

  /* ---------- Lenis + ScrollTrigger ---------- */
  function initScroll() {
    gsap.registerPlugin(ScrollTrigger);
    if (RM || !window.Lenis) return;
    lenis = new Lenis({ duration: 1.15, easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); } });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
  }

  /* ---------- Nav: theme per section, rolling links, burger, menu ---------- */
  function initNav() {
    var nav = $('#nav');
    $$('[data-nav]').forEach(function (s) {
      ScrollTrigger.create({
        trigger: s, start: 'top 60px', end: 'bottom 60px',
        onToggle: function (self) { if (self.isActive) nav.classList.toggle('is-light', s.getAttribute('data-nav') === 'light'); }
      });
    });
    if (RM) return;
    $$('.nav-links a').forEach(function (a) {
      var t = a.textContent;
      a.innerHTML = '<span class="r"><span>' + t + '</span><span>' + t + '</span></span>';
      var r = $('.r', a);
      a.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') gsap.to(r, { yPercent: -50, duration: .5, ease: 'power3.out', overwrite: true }); });
      a.addEventListener('pointerleave', function () { gsap.to(r, { yPercent: 0, duration: .5, ease: 'power3.out', overwrite: true }); });
    });
  }

  function initMenu() {
    var burger = $('#burger'), mnav = $('#mnav');
    var lines = $$('span', burger), links = $$('nav a span', mnav);
    gsap.set(lines, { y: function (i) { return i ? 4 : -4; } });
    gsap.set(links, { yPercent: 105 });
    var d = RM ? 0 : 1;
    menuTl = gsap.timeline({ paused: true, onReverseComplete: function () { gsap.set(mnav, { visibility: 'hidden' }); } })
      .set(mnav, { visibility: 'visible' })
      .fromTo(mnav, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: .7 * d, ease: 'power4.inOut' })
      .to(lines[0], { y: 0, rotation: 45, duration: .4 * d, ease: 'power3.out' }, 0)
      .to(lines[1], { y: 0, rotation: -45, duration: .4 * d, ease: 'power3.out' }, 0)
      .to(links, { yPercent: 0, duration: .7 * d, stagger: .05 * d, ease: 'power3.out' }, .25 * d)
      .fromTo($('.mnav-foot', mnav), { opacity: 0 }, { opacity: 1, duration: .4 * d }, '>-.2');
    gsap.set(mnav, { clipPath: 'inset(0 0 100% 0)' });
    function menu(open) {
      root.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      mnav.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (open) menuTl.timeScale(1).play(); else menuTl.timeScale(1.6).reverse();
      if (lenis) { open ? lenis.stop() : lenis.start(); }
    }
    burger.addEventListener('click', function () { menu(!root.classList.contains('menu-open')); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') menu(false); });
    addEventListener('resize', function () { if (innerWidth > 900 && root.classList.contains('menu-open')) menu(false); });
    return menu;
  }

  /* ---------- Pills: GSAP fill + colour on hover ---------- */
  function initPills() {
    if (RM) return;
    $$('.pill').forEach(function (p) {
      var f = document.createElement('i'); f.className = 'fill'; p.insertBefore(f, p.firstChild);
      gsap.set(f, { yPercent: 101 });
      var orig = '';
      p.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse' || p.disabled) return;
        orig = getComputedStyle(p).color;
        gsap.to(f, { yPercent: 0, duration: .5, ease: 'power3.out', overwrite: true });
        gsap.to(p, { color: '#101010', duration: .3, overwrite: true });
      });
      p.addEventListener('pointerleave', function () {
        gsap.to(f, { yPercent: 101, duration: .5, ease: 'power3.out', overwrite: true });
        if (orig) gsap.to(p, { color: orig, duration: .3, overwrite: true, onComplete: function () { gsap.set(p, { clearProps: 'color' }); } });
      });
    });
    var wa = $('#wa');
    if (wa) {
      wa.addEventListener('pointerenter', function () { gsap.to(wa, { scale: 1.1, duration: .35, ease: 'power3.out' }); });
      wa.addEventListener('pointerleave', function () { gsap.to(wa, { scale: 1, duration: .35, ease: 'power3.out' }); });
    }
  }

  /* ---------- Anchors (Lenis) and audience chips ---------- */
  function setPath(v) {
    var input = $('input[name="audience"]');
    $$('.path').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); });
    if (input) input.value = v;
  }
  function initAnchors(menu) {
    $$('.path').forEach(function (b) { b.addEventListener('click', function () { setPath(b.getAttribute('data-v')); }); });
    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href'), target = id.length > 1 ? $(id) : null;
        if (a.dataset.path) setPath(a.dataset.path);
        if (!target) return;
        e.preventDefault();
        if (root.classList.contains('menu-open')) menu(false);
        if (lenis) { lenis.start(); lenis.scrollTo(target, { offset: id === '#top' ? 0 : -60, duration: 1.4 }); }
        else target.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
      });
    });
  }

  /* ---------- Scroll reveals ---------- */
  function initReveal() {
    if (RM) { root.classList.add('rm'); return; }
    $$('[data-rv]').forEach(function (el) {
      gsap.fromTo(el, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: .9, ease: 'power3.out', clearProps: 'transform',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    });
    $$('[data-rv-stagger]').forEach(function (el) {
      gsap.fromTo(el.children, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .8, stagger: .08, ease: 'power3.out', clearProps: 'transform',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    });
  }

  /* ---------- Hero ribbon: endless GSAP tween, eases to a stop on hover ---------- */
  function initRibbon() {
    var track = $('.ribbon-track'); if (!track || RM) return;
    var tw = gsap.to(track, { xPercent: -50, duration: 70, ease: 'none', repeat: -1 });
    var rb = $('.ribbon');
    rb.addEventListener('pointerenter', function () { gsap.to(tw, { timeScale: 0, duration: .6 }); });
    rb.addEventListener('pointerleave', function () { gsap.to(tw, { timeScale: 1, duration: .6 }); });
  }

  /* ---------- Intro: preloader count, wipe, hero lines ---------- */
  function initIntro() {
    var pre = $('#pre'), n = $('#preN'), rows = $$('.hero-title .row > span'), hero = $$('[data-hero]'), wa = $('#wa');
    if (RM) { if (pre) pre.style.display = 'none'; return; }
    gsap.set(rows, { yPercent: 110 });
    var c = { v: 0 };
    gsap.timeline()
      .to(c, { v: 100, duration: 1.1, ease: 'power2.inOut', onUpdate: function () { n.textContent = Math.round(c.v); } })
      .to(pre, { yPercent: -100, duration: .9, ease: 'power4.inOut' }, '+=.1')
      .to(rows, { yPercent: 0, duration: 1.1, stagger: .12, ease: 'power4.out' }, '-=.35')
      .fromTo(hero, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .8, stagger: .12, ease: 'power3.out' }, '-=.7')
      .to(wa, { opacity: 1, duration: .5 }, '-=.3')
      .set(pre, { display: 'none' });
  }

  /* ---------- Contact form: Turnstile -> POST /api/contact ---------- */
  var TS_MESSAGE = 'Please complete the check and try again.';
  var FAIL_MESSAGE = "Sorry, we couldn't send your message. Please email us at info@designsharknigeria.com or use the WhatsApp button.";
  var ts = { token: '', id: null, started: false };

  function tsStart(box) {
    if (ts.started || !box) return;
    ts.started = true;
    fetch('/api/contact').then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.siteKey) { ts.started = false; return; }
      window.dsTsReady = function () {
        if (!window.turnstile) return;
        ts.id = window.turnstile.render(box, {
          sitekey: d.siteKey, theme: 'dark',
          callback: function (t) { ts.token = t; },
          'expired-callback': function () { ts.token = ''; },
          'error-callback': function () { ts.token = ''; }
        });
      };
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=dsTsReady';
      s.async = true; s.defer = true;
      s.onerror = function () { ts.started = false; };
      document.head.appendChild(s);
    }).catch(function () { ts.started = false; });
  }
  function tsReset() {
    ts.token = '';
    if (window.turnstile && ts.id !== null) { try { window.turnstile.reset(ts.id); } catch (e) {} }
  }

  function initForm() {
    var form = $('#form'); if (!form) return;
    var err = $('.err', form), ct = $('#contact');
    var showErr = function (t) { if (err) { err.textContent = t; err.hidden = !t; } };
    form.addEventListener('focusin', function () { tsStart($('#ts')); });
    form.addEventListener('submit', function (e) {
      e.preventDefault(); showErr('');
      var bad = $$('[required]', form).filter(function (i) { return !i.value.trim(); });
      if (bad.length) { bad[0].focus(); return; }
      if (!ts.token) { tsStart($('#ts')); showErr(TS_MESSAGE); return; }
      var data = {};
      $$('input, textarea', form).forEach(function (el) { if (el.name) data[el.name] = el.value; });
      data.turnstileToken = ts.token;
      var btn = $('button[type=submit]', form);
      if (btn) btn.disabled = true;
      fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (r.ok && d && d.ok) {
              ct.classList.add('done');
              if (window.ScrollTrigger) ScrollTrigger.refresh();
              return;
            }
            tsReset();
            if (r.status === 400 || r.status === 429 || r.status === 403) { showErr((d && d.error) || TS_MESSAGE); return; }
            showErr(FAIL_MESSAGE);
          });
        })
        .catch(function () { tsReset(); showErr(FAIL_MESSAGE); })
        .then(function () { if (btn) btn.disabled = false; });
    });
  }

  /* ---------- Init ---------- */
  function init() {
    initImages();
    initForm();
    if (!window.gsap || !window.ScrollTrigger) {   // CDN blocked: show everything, no motion
      root.classList.remove('js');
      $$('a[href^="#"]').forEach(function (a) { a.addEventListener('click', function () { if (a.dataset.path) setPath(a.dataset.path); }); });
      $$('.path').forEach(function (b) { b.addEventListener('click', function () { setPath(b.getAttribute('data-v')); }); });
      return;
    }
    initScroll();
    initReveal();
    initNav();
    var menu = initMenu();
    initPills();
    initAnchors(menu);
    initRibbon();
    initIntro();
    addEventListener('load', function () { ScrollTrigger.refresh(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
