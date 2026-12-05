/* ==========================================================================
   NIOZone · 首页展示分区交互  (assets/tcg-showcase.js)

   当前只为一处交互提供能力：tcg-showcase-wall 作品墙轮播
   （左右箭头 / 圆点分页 / 触摸滑动 / 可选自动播放 / 键盘左右键）。

   绑定契约（HTML 侧）：
     [data-tcs-carousel]            轮播根节点（一个实例一个根）
       [data-tcs-viewport]          横向滚动容器
         [data-tcs-slide]           每个作品项
       [data-tcs-nav]               箭头容器（可选）
       [data-tcs-prev]              上一组按钮（<button>）
       [data-tcs-next]              下一组按钮（<button>）
       [data-tcs-dots]              圆点容器（圆点由脚本生成）
       data-tcs-autoplay="4000"     自动播放间隔毫秒（缺省/0 = 关闭）
       data-tcs-label-page="..."    圆点分页无障碍文案（可选，含 {n} 占位）

   设计约束：
     1) 幂等：脚本可能因多个分区重复加载而执行多次，重复执行只做 initAll；
     2) 实例隔离：所有查询都从根节点出发，不使用全局 id，可重复添加分区；
     3) 降级：无脚本时仍是原生横向滚动容器，内容仍可浏览。
   ========================================================================== */
(function () {
  'use strict';

  var GLOBAL_KEY = '__tcgShowcase';

  if (window[GLOBAL_KEY] && window[GLOBAL_KEY].version) {
    window[GLOBAL_KEY].initAll();
    return;
  }

  var API = {
    version: '1.0.0',
    initAll: initAll,
    initCarousel: initCarousel
  };

  window[GLOBAL_KEY] = API;
  window.TCGShowcase = API;

  function reduceMotion() {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (error) {
      return false;
    }
  }

  function toArray(list) {
    return Array.prototype.slice.call(list || []);
  }

  function initAll(scope) {
    var container = scope && scope.querySelectorAll ? scope : document;
    toArray(container.querySelectorAll('[data-tcs-carousel]')).forEach(initCarousel);
  }

  function initCarousel(root) {
    if (!root || root.getAttribute('data-tcs-ready') === 'true') {
      return;
    }

    var viewport = root.querySelector('[data-tcs-viewport]');
    if (!viewport) {
      return;
    }

    var slides = toArray(root.querySelectorAll('[data-tcs-slide]'));
    if (!slides.length) {
      return;
    }

    var nav = root.querySelector('[data-tcs-nav]');
    var prevBtn = root.querySelector('[data-tcs-prev]');
    var nextBtn = root.querySelector('[data-tcs-next]');
    var dotsWrap = root.querySelector('[data-tcs-dots]');
    var autoplayMs = parseInt(root.getAttribute('data-tcs-autoplay'), 10) || 0;

    var state = {
      step: 0,
      pages: 1,
      index: 0,
      dots: [],
      timer: null,
      paused: false,
      frame: false
    };

    root.setAttribute('data-tcs-ready', 'true');

    function measure() {
      var first = slides[0];
      var second = slides[1];
      var width = first ? first.getBoundingClientRect().width : viewport.clientWidth;
      var step = viewport.clientWidth;
      var gap = 0;

      if (second) {
        var delta = second.offsetLeft - first.offsetLeft;
        if (delta > 0) {
          step = delta;
          gap = Math.max(0, delta - width);
        }
      }

      if (!step || step < 1) {
        step = viewport.clientWidth;
      }

      var perView = Math.max(1, Math.round((viewport.clientWidth + gap) / step));
      state.step = step;
      state.pages = Math.max(1, slides.length - perView + 1);
      state.index = Math.min(state.index, state.pages - 1);
    }

    function scrollBehavior() {
      return reduceMotion() ? 'auto' : 'smooth';
    }

    function goTo(page, immediate) {
      var target = Math.max(0, Math.min(page, state.pages - 1));
      state.index = target;
      var left = target * state.step;

      if (immediate || typeof viewport.scrollTo !== 'function') {
        viewport.scrollLeft = left;
      } else {
        try {
          viewport.scrollTo({ left: left, behavior: scrollBehavior() });
        } catch (error) {
          viewport.scrollLeft = left;
        }
      }

      syncControls();
    }

    function syncControls() {
      if (prevBtn) {
        prevBtn.setAttribute('aria-disabled', state.index <= 0 ? 'true' : 'false');
      }
      if (nextBtn) {
        nextBtn.setAttribute('aria-disabled', state.index >= state.pages - 1 ? 'true' : 'false');
      }
      state.dots.forEach(function (dot, dotIndex) {
        if (dotIndex === state.index) {
          dot.setAttribute('aria-current', 'true');
        } else {
          dot.removeAttribute('aria-current');
        }
      });
    }

    function buildDots() {
      if (!dotsWrap) {
        return;
      }

      var current = toArray(dotsWrap.querySelectorAll('[data-tcs-dot]'));
      if (current.length === state.pages) {
        state.dots = current;
        syncControls();
        return;
      }

      dotsWrap.innerHTML = '';
      state.dots = [];

      for (var i = 0; i < state.pages; i += 1) {
        var dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'tcg-sc-wall__dot';
        dot.setAttribute('data-tcs-dot', String(i));
        dot.setAttribute('aria-label', (root.getAttribute('data-tcs-label-page') || '第 {n} 组作品').replace('{n}', String(i + 1)));
        dot.addEventListener('click', onDotClick);
        dotsWrap.appendChild(dot);
        state.dots.push(dot);
      }

      syncControls();
    }

    function onDotClick(event) {
      var raw = event.currentTarget.getAttribute('data-tcs-dot');
      var page = parseInt(raw, 10);
      if (!isNaN(page)) {
        stopAutoplay();
        goTo(page);
      }
    }

    function onPrev() {
      stopAutoplay();
      goTo(state.index - 1);
    }

    function onNext(wrap) {
      var target = state.index + 1;
      if (target > state.pages - 1) {
        target = wrap ? 0 : state.pages - 1;
      }
      goTo(target);
    }

    function onScroll() {
      if (state.frame) {
        return;
      }

      state.frame = true;
      window.requestAnimationFrame(function () {
        state.frame = false;
        if (!state.step) {
          return;
        }

        var page = Math.round(viewport.scrollLeft / state.step);
        page = Math.max(0, Math.min(page, state.pages - 1));

        if (page !== state.index) {
          state.index = page;
          syncControls();
        }
      });
    }

    function stopAutoplay() {
      if (state.timer) {
        window.clearInterval(state.timer);
        state.timer = null;
      }
    }

    function startAutoplay() {
      if (!autoplayMs || state.paused || state.pages < 2 || reduceMotion()) {
        return;
      }

      stopAutoplay();
      state.timer = window.setInterval(function () {
        if (document.hidden) {
          return;
        }
        onNext(true);
      }, Math.max(2000, autoplayMs));
    }

    function pause() {
      state.paused = true;
      stopAutoplay();
    }

    function resume() {
      state.paused = false;
      startAutoplay();
    }

    function refresh() {
      var previousPages = state.pages;
      measure();
      if (state.pages !== previousPages) {
        buildDots();
      } else {
        syncControls();
      }

      if (nav) {
        nav.hidden = state.pages < 2;
      }
      if (dotsWrap) {
        dotsWrap.hidden = state.pages < 2;
      }

      goTo(Math.min(state.index, state.pages - 1), true);

      if (state.pages < 2) {
        stopAutoplay();
      } else {
        startAutoplay();
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', onPrev);
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        onNext(false);
      });
    }

    viewport.addEventListener('scroll', onScroll, { passive: true });
    root.addEventListener('pointerenter', pause);
    root.addEventListener('pointerleave', resume);
    root.addEventListener('focusin', pause);
    root.addEventListener('focusout', function (event) {
      if (!root.contains(event.relatedTarget)) {
        resume();
      }
    });

    root.addEventListener('keydown', function (event) {
      if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onPrev();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        onNext(false);
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopAutoplay();
      } else {
        startAutoplay();
      }
    });

    if (typeof window.ResizeObserver === 'function') {
      var observer = new window.ResizeObserver(function () {
        measure();
        if (state.pages < 2) {
          stopAutoplay();
        }
        buildDots();
        if (nav) {
          nav.hidden = state.pages < 2;
        }
        if (dotsWrap) {
          dotsWrap.hidden = state.pages < 2;
        }
      });
      observer.observe(viewport);
    } else {
      window.addEventListener('resize', refresh);
    }

    measure();
    buildDots();
    refresh();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initAll();
    });
  } else {
    initAll();
  }

  document.addEventListener('shopify:section:load', function (event) {
    initAll(event.target);
  });
})();
