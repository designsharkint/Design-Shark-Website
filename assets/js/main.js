/* =====================================================================
   Design Shark International — main.js
   GSAP + Lenis flow, scroll-reveal, parallax, nav state, mobile menu,
   audience chips, contact form (Turnstile + /api/contact with fallback).
   Design language follows concretemanagement.ch.
   ===================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var $  = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- Lenis smooth scroll ---------- */
  var lenis = null;
  function initLenis() {
    if (!window.Lenis || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    lenis = new window.Lenis({
      duration: 1.1,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      smoothTouch: false,
    });
    function raf(time) { lenis.raf(time); requestAnimationFrame(raf); }
    requestAnimationFrame(raf);

    // Sync with GSAP ScrollTrigger if available
    if (window.gsap && window.ScrollTrigger) {
      lenis.on('scroll', window.ScrollTrigger.update);
      window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    }
  }

  /* ---------- Nav: light/dark by section under it ---------- */
  function initNav() {
    var nav = $('#nav');
    if (!nav || !('IntersectionObserver' in window)) return;
    var navObs = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) {
          var mode = e.target.getAttribute('data-nav');
          nav.classList.toggle('is-light', mode === 'light');
        }
      });
    }, { rootMargin: '-4% 0px -94% 0px' });
    $$('[data-nav]').forEach(function (s) { navObs.observe(s); });
  }

  /* ---------- Mobile menu ---------- */
  function initMenu() {
    var burger = $('#burger'), mnav = $('#mnav');
    if (!burger || !mnav) return;
    function menu(open) {
      root.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      mnav.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (lenis) { open ? lenis.stop() : lenis.start(); }
    }
    burger.addEventListener('click', function () { menu(!root.classList.contains('menu-open')); });
    $$('a', mnav).forEach(function (a) { a.addEventListener('click', function () { menu(false); }); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') menu(false); });
    addEventListener('resize', function () { if (innerWidth > 900) menu(false); });
  }

  /* ---------- Reveal on scroll (IntersectionObserver, GSAP-enhanced) ---------- */
  function initReveal() {
    var rv = $$('[data-rv], [data-rv-stagger]');
    if (!rv.length) return;

    // If GSAP is available, use it for finer control
    if (window.gsap && window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);
      rv.forEach(function (el) {
        if (el.hasAttribute('data-rv-stagger')) {
          var children = Array.prototype.slice.call(el.children);
          window.gsap.set(children, { y: 24, opacity: 0 });
          window.ScrollTrigger.create({
            trigger: el,
            start: 'top 95%',
            once: true,
            onEnter: function () {
              window.gsap.to(children, {
                y: 0, opacity: 1,
                duration: .9,
                stagger: .08,
                ease: 'power3.out'
              });
            }
          });
        } else {
          window.gsap.set(el, { y: 28, opacity: 0 });
          window.ScrollTrigger.create({
            trigger: el,
            start: 'top 85%',
            once: true,
            onEnter: function () {
              window.gsap.to(el, { y: 0, opacity: 1, duration: .9, ease: 'power3.out' });
            }
          });
        }
      });
    } else if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
      rv.forEach(function (el) { io.observe(el); });
    } else {
      rv.forEach(function (el) { el.classList.add('in'); });
    }
  }

  /* ---------- Parallax on visuals ---------- */
  function initParallax() {
    if (!window.gsap || !window.ScrollTrigger) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.matchMedia('(pointer: none)').matches) return;

    $$('.presentation-visual img, .presentation-visual .ph, .stacking-section-visual img, .stacking-section-visual .ph').forEach(function (el) {
      var wrap = el.parentElement;
      window.gsap.set(el, { scale: 1.15, willChange: 'transform' });
      window.ScrollTrigger.create({
        trigger: wrap,
        start: 'top bottom',
        end: 'bottom top',
        scrub: 1,
        onUpdate: function (self) {
          var p = self.progress;
          window.gsap.set(el, { yPercent: -10 + p * 20 });
        }
      });
    });

    // Stacking cards subtle motion (each card slides up slightly as next overlaps)
    $$('.stacking-section').forEach(function (card, i, arr) {
      if (i === arr.length - 1) return;
      window.ScrollTrigger.create({
        trigger: card,
        start: 'center center',
        end: 'bottom top',
        scrub: 1,
        onUpdate: function (self) {
          var p = self.progress;
          window.gsap.set(card, { scale: 1 - p * 0.04, opacity: 1 - p * 0.3 });
        }
      });
    });
  }

  /* ---------- Mezer screenshots: hide figure whose image fails ---------- */
  function initImgFallback() {
    document.addEventListener('error', function (e) {
      var img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      var fig = img.closest('.split-visual figure');
      if (fig) fig.style.display = 'none';
    }, true);
  }

  /* ---------- Audience chips ---------- */
  function initAudience() {
    var audience = $('input[name="audience"]');
    var chips = $$('.path');
    chips.forEach(function (b) {
      b.addEventListener('click', function () {
        chips.forEach(function (x) { x.classList.toggle('on', x === b); });
        if (audience) audience.value = b.getAttribute('data-v');
      });
    });
  }

  /* ---------- Contact form: Turnstile -> POST /api/contact ---------- */
  var TS_MESSAGE = 'Please complete the check and try again.';
  var FAIL_MESSAGE = "Sorry, we couldn't send your message. Please email us at info@designsharkinternational.com or message us on WhatsApp.";
  var ts = { token: '', id: null, started: false };

  function tsStart(box) {
    if (ts.started || !box) return;
    ts.started = true;
    fetch('/api/contact').then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.siteKey) { ts.started = false; return; }
      window.dsTsReady = function () {
        if (!window.turnstile) return;
        ts.id = window.turnstile.render(box, {
          sitekey: d.siteKey,
          theme: 'dark',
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
    var form = $('#form');
    if (!form) return;
    var err = $('.err', form);
    var ct = $('#contact');
    var showErr = function (t) { if (err) { err.textContent = t; err.hidden = !t; } };

    form.addEventListener('focusin', function () { tsStart($('#ts')); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      showErr('');
      var bad = $$('[required]', form).filter(function (i) { return !i.value.trim(); });
      if (bad.length) { bad[0].focus(); return; }
      if (!ts.token) { tsStart($('#ts')); showErr(TS_MESSAGE); return; }

      var data = {};
      $$('input, textarea', form).forEach(function (el) { if (el.name) data[el.name] = el.value; });
      data.turnstileToken = ts.token;

      var btn = $('button[type=submit]', form);
      if (btn) btn.disabled = true;

      fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (r.ok && d && d.ok) { ct.classList.add('done'); return; }
            tsReset();
            if (r.status === 400 || r.status === 429 || r.status === 403) {
              showErr((d && d.error) || TS_MESSAGE); return;
            }
            showErr(FAIL_MESSAGE);
          });
        })
        .catch(function () { tsReset(); showErr(FAIL_MESSAGE); })
        .then(function () { if (btn) btn.disabled = false; });
    });
  }

  /* ---------- Preloader ---------- */
  function initPre() {
    var pre = $('#pre'), n = $('#preN');
    if (!pre) return;
    var start = performance.now(), dur = 900;
    function done() { pre.classList.add('gone'); root.classList.add('ready'); }
    function tick(t) {
      var p = Math.min(1, (t - start) / dur);
      if (n) n.textContent = Math.round(p * 100);
      if (p < 1) requestAnimationFrame(tick); else setTimeout(done, 150);
    }
    requestAnimationFrame(tick);
    setTimeout(done, 3000);
  }

  /* ---------- Init ---------- */
  function init() {
    initPre();
    initLenis();
    initNav();
    initMenu();
    initReveal();
    initParallax();
    initImgFallback();
    initAudience();
    initForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})();
