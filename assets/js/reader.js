/* 阅读页交互：进度条 + 悬浮菜单 + 阅读位置记忆 + 可缩放灯箱 */
(function () {
  // 图片编号角标：本地开发预览默认显示，线上自动隐藏；?no=0/1 可强制开关
  var local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  if (!local || /[?&]no=0(?:&|$)/.test(location.search)) document.body.classList.add('hide-fig-no');
  if (/[?&]no=1(?:&|$)/.test(location.search)) document.body.classList.remove('hide-fig-no');

  // 阅读位置记忆（同一标签页内有效：从目录点回本章时恢复上次位置）
  var posKey = 'wa2_pos:' + location.pathname;
  function savePos() {
    try { sessionStorage.setItem(posKey, String(window.scrollY)); } catch (e) {}
  }
  window.addEventListener('pagehide', savePos);
  window.addEventListener('beforeunload', savePos);
  try {
    var saved = sessionStorage.getItem(posKey);
    if (saved) {
      var y = parseInt(saved, 10);
      if (y > 0) window.addEventListener('load', function () { window.scrollTo(0, y); });
    }
  } catch (e) {}

  // 悬浮菜单：目录 / 上一章 / 下一章 / 图片编号 / 回到顶部
  var fab = document.getElementById('fabMenuBtn');
  var menu = document.getElementById('fabMenu');
  if (fab && menu) {
    var navLinks = document.querySelectorAll('.ch-nav a.ch-nav-item');
    var prev = navLinks.length ? navLinks[0] : null;
    var next = navLinks.length > 1 ? navLinks[navLinks.length - 1] : null;
    var toc = document.querySelector('.ch-nav a.is-center') || document.querySelector('.topbar a');

    function row(label, href, disabled) {
      var a = document.createElement('a');
      a.textContent = label;
      if (href) a.href = href;
      if (disabled) a.className = 'is-disabled';
      return a;
    }
    function action(label, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', fn);
      return b;
    }

    menu.appendChild(row('目录', toc ? toc.getAttribute('href') : 'index.html', false));
    menu.appendChild(row('← 上一章', prev ? prev.getAttribute('href') : null, !prev));
    menu.appendChild(row('下一章 →', next ? next.getAttribute('href') : null, !next));

    var sep = document.createElement('div');
    sep.className = 'fab-menu-sep';
    menu.appendChild(sep);

    // 「图片编号」开关仅本地开发预览可见，线上访客菜单不显示
    if (local) {
      var noBtn = action('图片编号', function () {
        document.body.classList.toggle('hide-fig-no');
        syncNoLabel();
      });
      function syncNoLabel() {
        noBtn.innerHTML = '图片编号 <span class="fab-menu-hint">' +
          (document.body.classList.contains('hide-fig-no') ? '关' : '开') + '</span>';
      }
      syncNoLabel();
      menu.appendChild(noBtn);
    }

    menu.appendChild(action('回到顶部', function () {
      try { sessionStorage.removeItem(posKey); } catch (e) {}
      window.scrollTo({ top: 0, behavior: 'smooth' });
      closeMenu();
    }));

    function closeMenu() {
      menu.classList.remove('open');
      menu.setAttribute('aria-hidden', 'true');
      fab.classList.remove('is-open');
      fab.setAttribute('aria-expanded', 'false');
    }
    fab.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = menu.classList.toggle('open');
      menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      fab.classList.toggle('is-open', open);
      fab.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && local) syncNoLabel();
    });
    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) && e.target !== fab) closeMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });
  }

  var bar = document.getElementById('progress');
  function onScroll() {
    if (!bar) return;
    var doc = document.documentElement;
    var max = doc.scrollHeight - doc.clientHeight;
    bar.style.width = (max > 0 ? (doc.scrollTop / max) * 100 : 0) + '%';
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  var box = document.getElementById('lightbox');
  var img = document.getElementById('lightboxImg');
  if (!box || !img) return;

  var MIN = 1, MAX = 4, STEP = 1.15;
  var scale = MIN, tx = 0, ty = 0;
  var pointers = {};
  var startX = 0, startY = 0, startTx = 0, startTy = 0, startTime = 0;
  var moved = false, pinching = false, pinchDist = 0, pinchScale = 1;
  var lastDx = 0, lastDy = 0, suppressUntil = 0, lastTrigger = null;

  function render() {
    img.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + scale + ')';
    box.classList.toggle('is-zoomed', scale > MIN);
  }
  function reset() { scale = MIN; tx = 0; ty = 0; render(); }
  function limitPan() {
    var maxX = Math.max(0, (img.offsetWidth * scale - window.innerWidth) / 2 + 40);
    var maxY = Math.max(0, (img.offsetHeight * scale - window.innerHeight) / 2 + 40);
    tx = Math.max(-maxX, Math.min(maxX, tx));
    ty = Math.max(-maxY, Math.min(maxY, ty));
  }
  function open(src, alt, trigger) {
    lastTrigger = trigger;
    img.src = src;
    img.alt = alt || '';
    pointers = {};
    moved = pinching = false;
    reset();
    box.classList.add('open');
    box.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function close() {
    if (!box.classList.contains('open')) return;
    box.classList.remove('open');
    box.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    img.src = '';
    pointers = {};
    moved = pinching = false;
    suppressUntil = Date.now() + 350;  // 防止同一次点击穿透到下层图片
    reset();
    if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
    lastTrigger = null;
  }

  function countPointers() { return Object.keys(pointers).length; }
  function pinchDistance() {
    var ids = Object.keys(pointers);
    var a = pointers[ids[0]], b = pointers[ids[1]];
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  document.querySelectorAll('img.zoomable').forEach(function (el) {
    el.addEventListener('click', function () {
      if (box.classList.contains('open') || Date.now() < suppressUntil) return;
      open(el.getAttribute('data-full') || el.currentSrc || el.src, el.alt, el);
    });
  });
  // 灯箱打开期间，捕获阶段拦截一切点击，绝不触发下层图片
  document.addEventListener('click', function (e) {
    if (box.classList.contains('open')) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  box.addEventListener('wheel', function (e) {
    if (!box.classList.contains('open')) return;
    e.preventDefault();
    scale = Math.max(MIN, Math.min(MAX, scale * (e.deltaY < 0 ? STEP : 1 / STEP)));
    if (scale <= MIN + 0.001) { scale = MIN; tx = 0; ty = 0; }
    else limitPan();
    render();
  }, { passive: false });

  box.addEventListener('pointerdown', function (e) {
    if (!box.classList.contains('open')) return;
    e.preventDefault();
    if (box.setPointerCapture) box.setPointerCapture(e.pointerId);
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (countPointers() === 1) {
      startX = e.clientX; startY = e.clientY;
      startTx = tx; startTy = ty;
      startTime = Date.now();
      moved = false;
      pinching = false;
    } else if (countPointers() === 2) {
      pinching = true;
      moved = true;
      pinchDist = pinchDistance();
      pinchScale = scale;
    }
  });

  box.addEventListener('pointermove', function (e) {
    if (!box.classList.contains('open') || !pointers[e.pointerId]) return;
    e.preventDefault();
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (countPointers() >= 2 && pinching) {
      var d = pinchDistance();
      if (pinchDist > 0) {
        scale = Math.max(MIN, Math.min(MAX, pinchScale * d / pinchDist));
        if (scale <= MIN + 0.001) { scale = MIN; tx = 0; ty = 0; }
        else limitPan();
        render();
      }
      return;
    }
    if (countPointers() === 1 && !pinching) {
      lastDx = e.clientX - startX;
      lastDy = e.clientY - startY;
      if (Math.abs(lastDx) > 6 || Math.abs(lastDy) > 6) moved = true;
      if (scale > MIN) {
        tx = startTx + lastDx;
        ty = startTy + lastDy;
        limitPan();
        render();
      }
    }
  });

  function endPointer(e) {
    if (!pointers[e.pointerId]) return;
    var wasPinching = pinching;
    delete pointers[e.pointerId];
    if (box.hasPointerCapture && box.hasPointerCapture(e.pointerId)) box.releasePointerCapture(e.pointerId);
    if (countPointers() === 0) {
      if (!moved) {
        close();  // 单击任意处关闭，不触发下层图片
      } else if (scale > MIN && !wasPinching && lastDx < -60 &&
                 Math.abs(lastDx) > Math.abs(lastDy) * 1.5 && Date.now() - startTime < 450) {
        close();  // 放大状态下左滑（常规返回手势）关闭
      } else if (scale <= MIN + 0.001) {
        reset();
      }
      moved = pinching = false;
    } else if (countPointers() === 1 && wasPinching) {
      pinching = false;
      moved = true;
      var remain = Object.keys(pointers)[0];
      startX = pointers[remain].x; startY = pointers[remain].y;
      startTx = tx; startTy = ty;
    }
  }
  box.addEventListener('pointerup', endPointer);
  box.addEventListener('pointercancel', endPointer);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  });
})();
