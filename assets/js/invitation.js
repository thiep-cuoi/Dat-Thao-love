/* ==========================================================================
   THIỆP CƯỚI — nội dung theo link, mở thiệp, nhạc nền, lịch, album ảnh, lời chúc
   Link cá nhân: index.html?to=Tên khách&s=trai|gai&x=xưng hô&m=lời nhắn
   ========================================================================== */
(() => {
  'use strict';

  const W = window.WEDDING;
  const S = window.WeddingShared;
  const doc = document;
  const root = doc.documentElement;
  const $ = (sel, ctx = doc) => ctx.querySelector(sel);
  const $$ = (sel, ctx = doc) => Array.from(ctx.querySelectorAll(sel));
  const pad = (n) => String(n).padStart(2, '0');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function make(tag, cls, text) {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  root.classList.add('js');

  // giữ các cụm như "Lễ Vu Quy" trên cùng một dòng
  const keepTogether = (text) => String(text).replace(/Lễ (Vu Quy|Thành Hôn)|gia đình/g, (m) => m.replace(/ /g, '\u00A0'));

  /* ---------------------------------------------------------------
     1. Thông tin khách mời từ link
     --------------------------------------------------------------- */
  const query = new URLSearchParams(location.search);
  const ev = S.eventInfo(query.get('s') || query.get('side'));
  const guest = S.tidy(query.get('to') || query.get('ten'), 80);
  const pronoun = S.tidy(query.get('x'), 40) || (guest ? S.detectPronoun(guest) : W.defaultPronoun);
  const message = (query.get('m') || '').trim().slice(0, 300);
  const isPreview = query.get('pv') === '1';

  doc.body.dataset.side = ev.key;
  if (isPreview) root.classList.add('is-preview');
  doc.title = (guest ? 'Thân mời ' + guest + ' · ' : '') + ev.couple + ' · Thiệp mời cưới';

  /* ---------------------------------------------------------------
     2. Điền nội dung theo thiệp nhà trai / nhà gái
     --------------------------------------------------------------- */
  const data = {
    name1: ev.names[0],
    name2: ev.names[1],
    mono1: ev.monogram[0],
    mono2: ev.monogram[1],
    guest: guest || W.defaultGuest,
    pronoun,
    ceremony: ev.side.ceremony,
    inviteLine: keepTogether(ev.side.inviteLine),
    time: ev.side.time,
    weekday: ev.side.weekday,
    weekdayShort: ev.side.weekdayShort,
    day: ev.day,
    month: ev.month,
    year: ev.year,
    dateDots: ev.dateDots,
    dateText: ev.dateText,
    lunar: ev.side.lunar,
    venue: ev.side.venue,
    address: ev.addressText,
    message
  };

  $$('[data-bind]').forEach((el) => {
    const value = data[el.getAttribute('data-bind')];
    if (value != null) el.textContent = value;
  });

  $$('[data-lines="address"]').forEach((el) => {
    el.textContent = '';
    ev.side.address.forEach((line) => el.appendChild(make('span', '', line)));
  });

  $$('[data-joiner]').forEach((el) => {
    if (ev.side.joiner === 'hearts') {
      el.innerHTML = '<svg viewBox="0 0 40 30" aria-hidden="true"><use href="#ic-hearts"></use></svg><span class="sr-only">và</span>';
    } else {
      el.textContent = ev.side.joiner;
      el.classList.add('is-text');
    }
  });

  const parents = $('#parents');
  ev.side.familyOrder.forEach((key) => {
    const fam = W.families[key];
    const col = make('div', 'parents__col');
    col.appendChild(make('p', 'parents__title', fam.title));
    [[ev.side.parentTitles[0], fam.father], [ev.side.parentTitles[1], fam.mother]].forEach(([role, name]) => {
      const line = make('p', 'parents__name');
      line.appendChild(make('span', 'parents__role', role + ': '));
      line.appendChild(doc.createTextNode(name));
      col.appendChild(line);
    });
    parents.appendChild(col);
  });

  if (message) $('#note').hidden = false;

  /* ---------------------------------------------------------------
     3. Nhạc nền: phát khi mở thiệp, âm lượng tăng dần
     --------------------------------------------------------------- */
  const music = createMusic(W.music || {});

  function createMusic(cfg) {
    const audio = new Audio();
    audio.preload = isPreview ? 'none' : 'auto';
    audio.loop = true;
    audio.setAttribute('playsinline', '');
    if (!isPreview) audio.src = cfg.src;

    const target = Math.max(0, Math.min(1, cfg.volume == null ? 0.85 : Number(cfg.volume)));
    // iPhone/iPad không cho chỉnh audio.volume → dùng Web Audio để tăng dần âm lượng
    let useGain = !volumeIsSettable() && location.protocol !== 'file:';
    let ctx = null;
    let gain = null;
    let raf = 0;
    let timer = 0;
    let wanted = false;
    let pendingFade = 0;
    let pausedByHide = false;
    const subscribers = [];
    const emit = () => subscribers.forEach((fn) => fn(wanted));

    function volumeIsSettable() {
      try {
        const probe = doc.createElement('audio');
        probe.volume = 0.5;
        return Math.abs(probe.volume - 0.5) < 0.01;
      } catch (e) {
        return true;
      }
    }

    function buildGraph() {
      if (!useGain || ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { useGain = false; return; }
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
        ctx = new AC();
        const source = ctx.createMediaElementSource(audio);
        gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(ctx.destination);
      } catch (e) {
        useGain = false;
        ctx = null;
        gain = null;
      }
    }

    function setLevel(v) {
      if (gain) {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(v, ctx.currentTime);
      } else {
        audio.volume = v;
      }
    }

    // Đường cong mượt: to dần chậm lúc đầu rồi nhanh hơn — nghe tự nhiên hơn tuyến tính
    function fadeTo(to, seconds, done) {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      const sec = Math.max(0.05, seconds);
      if (gain) {
        const g = gain.gain;
        const now = ctx.currentTime;
        const from = g.value;
        const steps = 24;
        g.cancelScheduledValues(now);
        g.setValueAtTime(from, now);
        for (let i = 1; i <= steps; i++) {
          const p = i / steps;
          const e = to > from ? p * p : 1 - (1 - p) * (1 - p);
          g.linearRampToValueAtTime(from + (to - from) * e, now + sec * p);
        }
        timer = setTimeout(() => { if (done) done(); }, sec * 1000 + 40);
        return;
      }
      const from = audio.volume;
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / (sec * 1000));
        const e = to > from ? p * p : 1 - (1 - p) * (1 - p);
        audio.volume = Math.max(0, Math.min(1, from + (to - from) * e));
        if (p < 1) raf = requestAnimationFrame(step);
        else if (done) done();
      };
      raf = requestAnimationFrame(step);
    }

    // chỉ bắt đầu tăng âm lượng khi nhạc thật sự phát (tránh mạng chậm làm nhạc bật to đột ngột)
    audio.addEventListener('playing', () => {
      if (!pendingFade) return;
      const sec = pendingFade;
      pendingFade = 0;
      fadeTo(target, sec);
    });
    audio.addEventListener('error', () => {
      wanted = false;
      pendingFade = 0;
      emit();
    });

    function play(seconds) {
      if (!audio.src) return;
      wanted = true;
      emit();
      buildGraph();
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
      if (audio.paused) {
        setLevel(0);
        pendingFade = seconds;
        if (cfg.startAt && audio.currentTime < cfg.startAt) {
          try { audio.currentTime = cfg.startAt; } catch (e) { /* chưa tải xong */ }
        }
        const p = audio.play();
        if (p && p.catch) p.catch(() => { wanted = false; pendingFade = 0; emit(); });
      } else {
        pendingFade = 0;
        fadeTo(target, seconds);
      }
    }

    function pause(seconds) {
      wanted = false;
      pendingFade = 0;
      emit();
      fadeTo(0, seconds, () => { if (!wanted) audio.pause(); });
    }

    // tạm dừng khi khách chuyển sang ứng dụng khác, phát tiếp khi quay lại
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) {
        if (wanted && !audio.paused) {
          pausedByHide = true;
          cancelAnimationFrame(raf);
          clearTimeout(timer);
          audio.pause();
        }
      } else if (pausedByHide) {
        pausedByHide = false;
        if (wanted) play(1.5);
      }
    });

    return {
      start: () => play(Number(cfg.fadeIn) || 6),
      toggle: () => (wanted ? pause(0.8) : play(1.6)),
      onChange: (fn) => subscribers.push(fn)
    };
  }

  const musicBox = $('#music');
  const vinyl = $('#vinyl');
  const musicLabel = $('#musicLabel');
  if (W.music && W.music.title) musicLabel.textContent = '♪ ' + W.music.title;

  music.onChange((on) => {
    vinyl.classList.toggle('is-playing', on);
    vinyl.setAttribute('aria-pressed', String(on));
    vinyl.title = on ? 'Tắt nhạc' : 'Bật nhạc';
  });
  vinyl.addEventListener('click', () => music.toggle());

  function showMusic() {
    musicBox.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => musicBox.classList.add('is-in')));
    if (musicLabel.textContent) {
      setTimeout(() => { musicLabel.classList.add('is-shown'); root.classList.add('music-label-on'); }, 700);
      setTimeout(() => { musicLabel.classList.remove('is-shown'); root.classList.remove('music-label-on'); }, 5600);
    }
  }

  /* ---------------------------------------------------------------
     4. Bìa thiệp & nút "Mở Thiệp"
     --------------------------------------------------------------- */
  const cover = $('#cover');
  const main = $('#main');
  main.inert = true;
  main.setAttribute('aria-hidden', 'true');

  const bokeh = $('#bokeh');
  if (bokeh && !reduceMotion) {
    for (let i = 0; i < 16; i++) {
      const dot = make('span');
      const size = 6 + Math.random() * 26;
      dot.style.cssText =
        'left:' + (Math.random() * 100).toFixed(1) + '%;' +
        'top:' + (Math.random() * 100).toFixed(1) + '%;' +
        'width:' + size.toFixed(0) + 'px;height:' + size.toFixed(0) + 'px;' +
        '--d:' + (10 + Math.random() * 12).toFixed(1) + 's;' +
        '--delay:' + (-Math.random() * 12).toFixed(1) + 's;' +
        '--dx:' + (Math.random() * 60 - 30).toFixed(0) + 'px;' +
        '--dy:' + (-20 - Math.random() * 60).toFixed(0) + 'px;' +
        '--o:' + (0.25 + Math.random() * 0.5).toFixed(2);
      bokeh.appendChild(dot);
    }
  }

  let opened = false;
  function openInvitation() {
    if (opened) return;
    opened = true;
    if (!isPreview) music.start(); // gọi ngay trong cú chạm để trình duyệt cho phép phát nhạc
    window.scrollTo(0, 0);
    cover.classList.add('is-opening');
    root.classList.add('is-open');
    main.inert = false;
    main.removeAttribute('aria-hidden');
    setTimeout(() => root.classList.remove('is-locked'), reduceMotion ? 200 : 1200);
    setTimeout(() => { cover.hidden = true; }, reduceMotion ? 700 : 2400);
    if (!isPreview) setTimeout(showMusic, reduceMotion ? 300 : 1600);
  }

  $('#openBtn').addEventListener('click', openInvitation);
  $('#seal').addEventListener('click', openInvitation);

  /* ---------------------------------------------------------------
     5. Lịch tháng & đếm ngược
     --------------------------------------------------------------- */
  (function renderCalendar() {
    const grid = $('#calGrid');
    const y = Number(ev.year);
    const m = Number(ev.month);
    const d = Number(ev.day);
    $('#calMonth').textContent = 'Tháng ' + m;
    $('#calYear').textContent = String(y);
    ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].forEach((t) => grid.appendChild(make('span', 'calendar__dow', t)));
    const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7; // tuần bắt đầu từ thứ Hai
    const total = new Date(y, m, 0).getDate();
    for (let i = 0; i < offset; i++) grid.appendChild(make('span', 'calendar__day is-empty'));
    for (let day = 1; day <= total; day++) {
      const cell = make('span', 'calendar__day');
      if ((offset + day - 1) % 7 === 6) cell.classList.add('is-sun');
      if (day === d) {
        cell.classList.add('is-event');
        cell.setAttribute('aria-label', 'Ngày ' + day + ' — ngày cưới');
        cell.innerHTML = '<svg class="calendar__heart" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-heart"></use></svg>';
        cell.appendChild(make('b', '', String(day)));
      } else {
        cell.textContent = String(day);
      }
      grid.appendChild(cell);
    }
  })();

  (function startCountdown() {
    const nums = {};
    $$('[data-cd]').forEach((el) => { nums[el.getAttribute('data-cd')] = el; });
    const msg = $('#countdownMsg');
    const set = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
    const tick = () => {
      const now = Date.now();
      let left = Math.max(0, ev.startMs - now);
      const d = Math.floor(left / 864e5); left -= d * 864e5;
      const h = Math.floor(left / 36e5); left -= h * 36e5;
      const m = Math.floor(left / 6e4); left -= m * 6e4;
      const s = Math.floor(left / 1e3);
      set(nums.d, pad(d)); set(nums.h, pad(h)); set(nums.m, pad(m)); set(nums.s, pad(s));
      let text;
      if (now < ev.startMs) text = 'Hẹn gặp ' + pronoun + ' lúc ' + ev.side.time + ' · ' + ev.side.weekday + ', ' + ev.dateText;
      else if (now < ev.endMs) text = 'Tiệc cưới đang diễn ra — rất mong được đón ' + pronoun + '!';
      else text = 'Cảm ơn ' + pronoun + ' đã đến chung vui cùng gia đình chúng tôi!';
      set(msg, text);
    };
    tick();
    setInterval(tick, 1000);
  })();

  /* ---------------------------------------------------------------
     6. Album ảnh (vuốt / kéo / tự chạy) & xem ảnh lớn
     --------------------------------------------------------------- */
  const gallery = W.gallery || [];
  const IMG = 'assets/images/gallery/';
  const srcsetOf = (g, ext) => {
    const land = g.orientation === 'landscape';
    return IMG + g.id + '-md.' + ext + ' ' + (land ? 1500 : 1000) + 'w, ' + IMG + g.id + '-lg.' + ext + ' ' + (land ? 2400 : 1600) + 'w';
  };

  const slider = (function buildSlider() {
    const track = $('#sliderTrack');
    const dotsBox = $('#sliderDots');
    const n = gallery.length;
    if (!n) { $('#album').hidden = true; return { pause() {}, resume() {}, goTo() {} }; }
    $('#sliderTotal').textContent = pad(n);

    // Dựng 3 bản của album (bản giữa là chính) để trượt vòng tròn liền mạch
    const COPIES = n > 1 ? 3 : 1;
    const base = COPIES === 3 ? n : 0;
    const slides = [];
    const dots = [];
    let active = -1;      // ảnh đang xem (0..n-1)
    let current = base;   // vị trí thật trên dải ảnh
    let suppressClick = false;
    let drag = null;

    for (let c = 0; c < COPIES; c++) {
      const isMain = c === (COPIES === 3 ? 1 : 0);
      gallery.forEach((g, i) => {
        const land = g.orientation === 'landscape';
        const sizes = land ? '(max-width: 560px) 171vw, 900px' : '(max-width: 560px) 76vw, 400px';
        const li = make('li', 'slide');
        const btn = make('button', 'slide__frame');
        btn.type = 'button';
        if (isMain) {
          li.setAttribute('role', 'group');
          li.setAttribute('aria-roledescription', 'ảnh');
          li.setAttribute('aria-label', (i + 1) + ' / ' + n);
          btn.setAttribute('aria-label', 'Xem ảnh lớn: ' + g.alt);
        } else {
          li.setAttribute('aria-hidden', 'true');
          btn.tabIndex = -1;
        }

        const picture = doc.createElement('picture');
        const source = doc.createElement('source');
        source.type = 'image/webp';
        source.srcset = srcsetOf(g, 'webp');
        source.sizes = sizes;
        const img = doc.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.loading = isMain && i < 2 ? 'eager' : 'lazy';
        img.draggable = false;
        img.sizes = sizes;
        img.srcset = srcsetOf(g, 'jpg');
        img.src = IMG + g.id + '-md.jpg';
        if (g.focus) img.style.objectPosition = g.focus;
        picture.append(source, img);

        const zoom = make('span', 'slide__zoom');
        zoom.setAttribute('aria-hidden', 'true');
        zoom.innerHTML = '<svg class="icon"><use href="#ic-expand"></use></svg>';
        btn.append(picture, zoom);

        const physical = slides.length;
        btn.addEventListener('click', () => {
          if (suppressClick) return;
          if (physical === current) lightbox.open(i);
          else scrollToPhysical(physical);
          holdAutoplay();
        });
        li.appendChild(btn);
        track.appendChild(li);
        slides.push({ li, img, index: i });
      });
    }

    gallery.forEach((g, i) => {
      const dot = make('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', 'Ảnh ' + (i + 1));
      dot.addEventListener('click', () => { goTo(i); holdAutoplay(); });
      dotsBox.appendChild(dot);
      dots.push(dot);
    });

    const centerOf = (el) => el.offsetLeft + el.offsetWidth / 2;

    function scrollToPhysical(p, smooth = true) {
      const target = slides[Math.max(0, Math.min(slides.length - 1, p))].li;
      track.scrollTo({ left: centerOf(target) - track.clientWidth / 2, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
    }

    // đến ảnh số i, chọn bản gần nhất để quãng trượt ngắn nhất
    function goTo(i, smooth = true) {
      const idx = ((i % n) + n) % n;
      let best = base + idx;
      for (let c = 0; c < COPIES; c++) {
        const p = c * n + idx;
        if (Math.abs(p - current) < Math.abs(best - current)) best = p;
      }
      scrollToPhysical(best, smooth);
    }

    function nearest() {
      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;
      slides.forEach((s, p) => {
        const dist = Math.abs(centerOf(s.li) - mid);
        if (dist < bestDist) { bestDist = dist; best = p; }
      });
      return best;
    }

    function setActive(p) {
      current = p;
      const i = slides[p].index;
      if (i === active) return;
      active = i;
      slides.forEach((s) => s.li.classList.toggle('is-active', s.index === i));
      dots.forEach((d, k) => d.setAttribute('aria-current', k === i ? 'true' : 'false'));
      $('#sliderNow').textContent = pad(i + 1);
      // tải trước ảnh kế bên
      const want = [i, (i + 1) % n, (i + 2) % n, (i - 1 + n) % n];
      slides.forEach((s) => { if (want.includes(s.index) && s.img.loading === 'lazy') s.img.loading = 'eager'; });
    }

    // trượt xong mà đang ở bản phụ → nhảy về bản giữa (ảnh giống hệt nên không thấy)
    function normalize() {
      if (COPIES !== 3 || drag) return;
      const p = nearest();
      if (p >= n && p < 2 * n) return;
      const target = p < n ? p + n : p - n;
      track.scrollLeft += slides[target].li.offsetLeft - slides[p].li.offsetLeft;
      setActive(target);
    }

    let ticking = false;
    let settle = 0;
    track.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => { ticking = false; setActive(nearest()); });
      }
      clearTimeout(settle);
      settle = setTimeout(normalize, 180);
    }, { passive: true });

    $$('.slider__btn').forEach((b) => b.addEventListener('click', () => {
      scrollToPhysical(current + Number(b.getAttribute('data-step')));
      holdAutoplay();
    }));

    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); scrollToPhysical(current + 1); holdAutoplay(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); scrollToPhysical(current - 1); holdAutoplay(); }
    });

    // kéo bằng chuột trên máy tính
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = { x: e.clientX, left: track.scrollLeft, moved: false };
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 5) { drag.moved = true; track.classList.add('is-dragging'); }
      if (drag.moved) track.scrollLeft = drag.left - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (!moved) return;
      track.classList.remove('is-dragging');
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 60);
      scrollToPhysical(nearest());
      holdAutoplay();
    });

    // tự chuyển ảnh khi album đang hiện trên màn hình
    let auto = 0;
    let resume = 0;
    let inView = false;
    let hovering = false;
    function play() {
      clearInterval(auto);
      if (reduceMotion || !inView || hovering || doc.hidden || !lightbox.closed()) return;
      auto = setInterval(() => scrollToPhysical(current + 1), 4200);
    }
    function stop() { clearInterval(auto); }
    function holdAutoplay() {
      stop();
      clearTimeout(resume);
      resume = setTimeout(play, 8000);
    }
    ['touchstart', 'wheel'].forEach((t) => track.addEventListener(t, holdAutoplay, { passive: true }));
    track.addEventListener('mouseenter', () => { hovering = true; stop(); });
    track.addEventListener('mouseleave', () => { hovering = false; play(); });
    doc.addEventListener('visibilitychange', () => (doc.hidden ? stop() : play()));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        inView = entries[0].isIntersecting;
        if (inView) play(); else stop();
      }, { threshold: 0.35 }).observe(track);
    }

    requestAnimationFrame(() => { scrollToPhysical(base, false); setActive(base); });
    window.addEventListener('resize', () => scrollToPhysical(current, false));

    return { pause: stop, resume: play, goTo };
  })();

  const lightbox = (function buildLightbox() {
    const box = $('#lightbox');
    const img = $('#lbImg');
    const source = $('#lbSource');
    const count = $('#lbCount');
    const n = gallery.length;
    let idx = 0;
    let lastFocus = null;
    let isOpen = false;

    function show(i) {
      idx = (i + n) % n;
      const g = gallery[idx];
      img.classList.remove('is-loaded');
      source.srcset = srcsetOf(g, 'webp');
      img.srcset = srcsetOf(g, 'jpg');
      img.src = IMG + g.id + '-md.jpg';
      img.alt = g.alt;
      count.textContent = pad(idx + 1) + ' / ' + pad(n);
      if (img.complete && img.naturalWidth) img.classList.add('is-loaded');
    }
    img.addEventListener('load', () => img.classList.add('is-loaded'));

    function open(i) {
      lastFocus = doc.activeElement;
      isOpen = true;
      slider.pause();
      show(i);
      box.hidden = false;
      root.classList.add('is-lightbox');
      requestAnimationFrame(() => box.classList.add('is-open'));
      $('#lbClose').focus({ preventScroll: true });
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      box.classList.remove('is-open');
      root.classList.remove('is-lightbox');
      setTimeout(() => { box.hidden = true; }, 300);
      slider.goTo(idx, false);
      if (lastFocus) lastFocus.focus({ preventScroll: true });
      slider.resume();
    }

    $('#lbClose').addEventListener('click', close);
    $('#lbPrev').addEventListener('click', () => show(idx - 1));
    $('#lbNext').addEventListener('click', () => show(idx + 1));
    box.addEventListener('click', (e) => { if (e.target === box || e.target.id === 'lbFigure') close(); });

    doc.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') show(idx + 1);
      else if (e.key === 'ArrowLeft') show(idx - 1);
      else if (e.key === 'Tab') {
        const items = $$('.lightbox__btn', box);
        const pos = items.indexOf(doc.activeElement);
        e.preventDefault();
        items[(pos + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
      }
    });

    // vuốt trái / phải
    let startX = null;
    let startY = 0;
    box.addEventListener('pointerdown', (e) => { startX = e.clientX; startY = e.clientY; });
    box.addEventListener('pointerup', (e) => {
      if (startX == null) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      startX = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1));
    });

    return { open, close, closed: () => !isOpen };
  })();

  /* ---------------------------------------------------------------
     7. Bản đồ, chỉ đường, lưu lịch
     --------------------------------------------------------------- */
  (function setupVenue() {
    $('#mapBtn').href = S.mapUrl(ev.key);

    const frame = $('#mapFrame');
    const embed = 'https://maps.google.com/maps?q=' + encodeURIComponent(ev.side.mapQuery) + '&z=16&hl=vi&output=embed';
    const loadMap = () => { if (!frame.getAttribute('src')) frame.src = embed; };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) { loadMap(); io.disconnect(); }
      }, { rootMargin: '700px 0px' });
      io.observe(frame);
    } else {
      loadMap();
    }

    const utc = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const title = ev.side.ceremony + ' ' + ev.couple;
    const place = ev.side.venue + ', ' + ev.addressText;
    const details = 'Thiệp mời: ' + location.href;

    $('#calGoogle').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(title) +
      '&dates=' + utc(ev.startMs) + '/' + utc(ev.endMs) +
      '&details=' + encodeURIComponent(details) +
      '&location=' + encodeURIComponent(place);

    const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
    const fold = (line) => {
      // dòng iCalendar tối đa 75 byte
      const enc = new TextEncoder();
      let out = '';
      let bytes = 0;
      for (const ch of line) {
        const b = enc.encode(ch).length;
        if (bytes + b > 74) { out += '\r\n '; bytes = 1; }
        out += ch;
        bytes += b;
      }
      return out;
    };
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Thiep cuoi online//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + ev.key + '-' + ev.startMs + '@thiep-cuoi',
      'DTSTAMP:' + utc(Date.now()),
      'DTSTART:' + utc(ev.startMs),
      'DTEND:' + utc(ev.endMs),
      'SUMMARY:' + esc(title),
      'LOCATION:' + esc(place),
      'DESCRIPTION:' + esc(details),
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Ngày mai: ' + title), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].map(fold).join('\r\n');
    const icsLink = $('#calIcs');
    icsLink.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
    icsLink.download = 'thiep-cuoi-' + ev.key + '.ics';

    const calBtn = $('#calBtn');
    const calMenu = $('#calMenu');
    const setMenu = (open) => {
      calMenu.hidden = !open;
      calBtn.setAttribute('aria-expanded', String(open));
    };
    calBtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(calMenu.hidden); });
    calMenu.addEventListener('click', () => setMenu(false));
    doc.addEventListener('click', (e) => { if (!calMenu.hidden && !calMenu.contains(e.target)) setMenu(false); });
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !calMenu.hidden) { setMenu(false); calBtn.focus(); } });
  })();

  /* ---------------------------------------------------------------
     8. Sổ lời chúc (lưu vào Google Sheets qua Apps Script)
     --------------------------------------------------------------- */
  (function setupWishes() {
    const cfg = W.wishes || {};
    const section = $('#loi-chuc');
    if (!section) return;
    if (cfg.enabled === false) { section.hidden = true; return; }

    const endpoint = String(cfg.endpoint || '').trim();
    const live = /^https?:\/\//i.test(endpoint);
    const PAGE = Math.max(1, Number(cfg.pageSize) || 6);
    const MINE = 'thiep-cuoi.wishes.mine';   // lời chúc chính mình đã gửi
    const DEMO = 'thiep-cuoi.wishes.demo';   // chế độ thử khi chưa có endpoint
    const LAST = 'thiep-cuoi.wishes.last';
    const MIN_GAP = 15000;                   // chống bấm gửi liên tục

    const form = $('#wishForm');
    const nameIn = $('#wishName');
    const textIn = $('#wishText');
    const trap = $('.wish-form__trap', form);
    const submit = $('#wishSubmit');
    const status = $('#wishStatus');
    const list = $('#wishList');
    const msg = $('#wishMsg');
    const more = $('#wishMore');
    const total = $('#wishTotal');

    const Pronoun = pronoun.charAt(0).toUpperCase() + pronoun.slice(1);
    const readLocal = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch (e) { return fb; } };
    const writeLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bộ nhớ bị chặn */ } };

    $('#wishDemo').hidden = live;
    if (guest) nameIn.value = guest;

    /* ----- gợi ý lời chúc ----- */
    const updateCount = () => { $('#wishCount').textContent = textIn.value.length + ' / 500'; };
    (cfg.suggestions || []).forEach((item) => {
      const [label, text] = Array.isArray(item) ? item : [item, item];
      const chip = make('button', 'wish-chip', label);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        const cur = textIn.value.trim();
        if (cur.includes(text)) return;
        textIn.value = (cur ? cur + ' ' : '') + text;
        updateCount();
        textIn.focus();
        textIn.setSelectionRange(textIn.value.length, textIn.value.length);
      });
      $('#wishChips').appendChild(chip);
    });
    textIn.addEventListener('input', updateCount);

    /* ----- hiển thị ----- */
    let all = [];
    let shown = 0;

    function timeAgo(ms) {
      const s = Math.max(0, (Date.now() - ms) / 1000);
      if (s < 60) return 'vừa xong';
      if (s < 3600) return Math.floor(s / 60) + ' phút trước';
      if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
      if (s < 86400 * 7) return Math.floor(s / 86400) + ' ngày trước';
      const d = new Date(ms);
      return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    }

    function card(w, fresh) {
      const li = make('li', 'wish' + (fresh ? ' is-new' : ''));
      li.appendChild(make('p', 'wish__text', w.message));
      const foot = make('p', 'wish__foot');
      foot.appendChild(make('span', 'wish__name', w.name));
      const meta = make('span', 'wish__meta');
      const side = W.sides[w.side] ? W.sides[w.side].label : '';
      meta.textContent = (side ? side + ' · ' : '') + (w.time ? timeAgo(w.time) : '');
      if (w.pending) meta.appendChild(make('span', 'wish__pending', 'chờ duyệt'));
      foot.appendChild(meta);
      li.appendChild(foot);
      return li;
    }

    function render(freshKey) {
      list.textContent = '';
      all.slice(0, shown).forEach((w) => list.appendChild(card(w, freshKey && keyOf(w) === freshKey)));
      total.textContent = all.length ? String(all.length) : '';
      more.hidden = shown >= all.length;
      more.textContent = 'Xem thêm lời chúc (' + (all.length - shown) + ')';
      msg.hidden = all.length > 0;
      if (!all.length) msg.textContent = 'Hãy là người đầu tiên gửi lời chúc đến cô dâu chú rể 💌';
    }

    const keyOf = (w) => (S.tidy(w.name) + '|' + S.tidy(w.message)).toLowerCase();

    // lời chúc mình vừa gửi luôn hiện, kể cả khi bảng tính chưa kịp trả về; bỏ lời chúc trùng nhau
    function merge(server) {
      const seen = new Set();
      const mine = readLocal(MINE, []).filter((w) => w && w.name && w.message);
      return server.concat(mine)
        .filter((w) => { const k = keyOf(w); if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((a, b) => (b.time || 0) - (a.time || 0));
    }

    function clean(w) {
      return {
        name: S.tidy(w && w.name, 60),
        message: String((w && w.message) || '').trim().slice(0, 500),
        side: w && W.sides[w.side] ? w.side : '',
        time: Number(w && w.time) || 0
      };
    }

    let loaded = false;
    async function load() {
      if (loaded) return;
      loaded = true;
      if (!live) {
        all = readLocal(DEMO, []).map(clean).filter((w) => w.name && w.message);
        shown = Math.min(all.length, PAGE);
        render();
        return;
      }
      try {
        const url = endpoint + (endpoint.includes('?') ? '&' : '?') + 'action=list&t=' + Date.now();
        const res = await fetch(url, { cache: 'no-store' });
        const data = await res.json();
        if (!data || !data.ok || !Array.isArray(data.wishes)) throw new Error('bad response');
        all = merge(data.wishes.map(clean).filter((w) => w.name && w.message));
        shown = Math.min(all.length, PAGE);
        render();
      } catch (e) {
        all = merge([]);
        shown = Math.min(all.length, PAGE);
        render();
        if (!all.length) {
          msg.hidden = false;
          msg.textContent = 'Chưa tải được lời chúc lúc này — ' + pronoun + ' vẫn có thể gửi lời chúc nhé.';
        }
      }
    }

    more.addEventListener('click', () => {
      shown = Math.min(all.length, shown + PAGE * 2);
      render();
    });

    // chỉ tải khi khách cuộn gần tới phần lời chúc
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) { io.disconnect(); load(); }
      }, { rootMargin: '900px 0px' });
      io.observe(section);
    } else {
      load();
    }

    /* ----- gửi lời chúc ----- */
    const say = (text, isError) => {
      status.textContent = text;
      status.classList.toggle('is-error', Boolean(isError));
    };

    let sending = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending) return;
      const name = S.tidy(nameIn.value, 60);
      const message = textIn.value.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 500);

      if (!name) { say('Hãy cho cô dâu chú rể biết tên người gửi nhé.', true); nameIn.focus(); return; }
      if (message.length < 2) { say('Hãy viết đôi lời chúc nhé.', true); textIn.focus(); return; }
      if (isPreview) { say('Đây là bản xem trước nên lời chúc không được gửi đi.', true); return; }
      if (trap.value) { say('Cảm ơn ' + pronoun + '!'); return; }
      const last = Number(readLocal(LAST, 0)) || 0;
      if (Date.now() - last < MIN_GAP) { say(Pronoun + ' vừa gửi lời chúc xong — đợi một chút rồi gửi tiếp nhé.', true); return; }

      const wish = { name, message, side: ev.key, time: Date.now() };
      sending = true;
      submit.disabled = true;
      $('span', submit).textContent = 'Đang gửi…';
      say('');

      try {
        if (live) {
          const res = await fetch(endpoint, {
            method: 'POST',
            // text/plain để trình duyệt gửi thẳng, không cần hỏi trước (CORS) với Google
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ name, message, side: ev.key, to: guest, website: trap.value })
          });
          const data = await res.json();
          if (!data || !data.ok) throw new Error((data && data.error) || 'failed');
          if (data.published === false) wish.pending = true;
          writeLocal(MINE, [wish].concat(readLocal(MINE, [])).slice(0, 20));
        } else {
          writeLocal(DEMO, [wish].concat(readLocal(DEMO, [])).slice(0, 50));
        }
        writeLocal(LAST, Date.now());
        await load();
        all = [wish].concat(all.filter((w) => keyOf(w) !== keyOf(wish)));
        shown = Math.max(shown + 1, Math.min(all.length, PAGE));
        render(keyOf(wish));
        textIn.value = '';
        updateCount();
        say(wish.pending
          ? 'Cảm ơn ' + pronoun + '! Lời chúc sẽ hiện sau khi cô dâu chú rể đọc qua 💛'
          : 'Cảm ơn ' + pronoun + ' đã gửi lời chúc! 💛');
      } catch (err) {
        say(err && err.message === 'busy'
          ? 'Đang có nhiều người gửi cùng lúc — ' + pronoun + ' thử lại sau ít phút nhé.'
          : 'Chưa gửi được — ' + pronoun + ' kiểm tra kết nối mạng rồi thử lại nhé.', true);
      } finally {
        sending = false;
        submit.disabled = false;
        $('span', submit).textContent = 'Gửi lời chúc';
      }
    });
  })();

  /* ---------------------------------------------------------------
     9. Hiệu ứng hiện dần khi cuộn
     --------------------------------------------------------------- */
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    $$('.reveal').forEach((el) => io.observe(el));
  } else {
    $$('.reveal').forEach((el) => el.classList.add('is-visible'));
  }
})();
