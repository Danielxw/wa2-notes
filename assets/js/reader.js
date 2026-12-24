/* 阅读页交互：进度条 + 可缩放灯箱 */
(function () {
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
  var closeBtn = document.getElementById('lightboxClose');
  if (!box || !img || !closeBtn) return;

  var MIN = 1, MAX = 4, STEP = 1.15;
  var scale = MIN, tx = 0, ty = 0;
  var startX = 0, startY = 0, startTx = 0, startTy = 0;
  var pointerDown = false, moved = false, lastTrigger = null;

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
    reset();
    box.classList.add('open');
    box.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    closeBtn.focus();
  }
  function close() {
    if (!box.classList.contains('open')) return;
    box.classList.remove('open');
    box.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    img.src = '';
    reset();
    if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
    lastTrigger = null;
  }

  document.querySelectorAll('img.zoomable').forEach(function (el) {
    el.addEventListener('click', function () {
      open(el.getAttribute('data-full') || el.currentSrc || el.src, el.alt, el);
    });
  });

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
    pointerDown = true;
    moved = false;
    startX = e.clientX; startY = e.clientY;
    startTx = tx; startTy = ty;
    if (scale > MIN && box.setPointerCapture) box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', function (e) {
    if (!pointerDown || scale <= MIN) return;
    var dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
    tx = startTx + dx; ty = startTy + dy;
    limitPan();
    render();
  });
  box.addEventListener('pointerup', function (e) {
    if (!pointerDown) return;
    pointerDown = false;
    if (box.hasPointerCapture && box.hasPointerCapture(e.pointerId)) box.releasePointerCapture(e.pointerId);
    if (!moved) close();
  });
  box.addEventListener('pointercancel', function () { pointerDown = false; });
  closeBtn.addEventListener('click', function (e) { e.stopPropagation(); close(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  });
})();
