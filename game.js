/* ورشة الأسطى — لعبة الأنابيب */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var KEY = 'warsha_elosta_v1';

  var RANKS = [
    { at: 0, name: 'صبي ورشة' },
    { at: 500, name: 'أسطى ورشة' },
    { at: 1500, name: 'أسطى أنابيب' },
    { at: 4000, name: 'معلم أنابيب' },
    { at: 9000, name: 'تاجر أنابيب' }
  ];

  var UPG = {
    press: { name: 'مكبس أحسن', ico: '⚙️', desc: 'المنطقة الخضراء تبقى أوسع والمؤشر أهدى', max: 5, cost: function (l) { return Math.round(120 * Math.pow(1.85, l)); } },
    store: { name: 'مخزن أكبر', ico: '🏚️', desc: 'تقدر تخزّن أنابيب أكتر قبل ما تبيع', max: 5, cost: function (l) { return Math.round(110 * Math.pow(1.8, l)); } },
    cart: { name: 'عربية أحسن', ico: '🛻', desc: 'بتاخد سعر أعلى على كل أنبوبة', max: 5, cost: function (l) { return Math.round(170 * Math.pow(1.85, l)); } },
    worker: { name: 'عامل يساعد', ico: '🧑‍🏭', desc: 'بيعمل أنبوبة لوحده من وقت للتاني', max: 3, cost: function (l) { return Math.round(500 * Math.pow(1.7, l)); } }
  };

  var DAY_LEN = 100;
  var SAVE_VER = 1;

  var S = null;
  var markerPos = 0, markerDir = 1, lastT = 0, running = false;
  var truckTimer = 0, truckShown = false, truckHideAt = 0;
  var currentTab = 'scrap';
  var audioCtx = null, soundOn = true;

  /* ---------------- helpers ---------------- */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function ri(a, b) { return Math.floor(rnd(a, b + 1)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function money(n) { return Math.round(n).toLocaleString('en-US'); }

  function newState() {
    return {
      v: SAVE_VER,
      money: 90,
      plastic: 0, iron: 0, pipes: 0,
      day: 1, time: DAY_LEN,
      earned: 0, made: 0, sold: 0, madeDay: 0, soldDay: 0,
      prices: { plastic: 14, iron: 23, pipe: 30 },
      prevPrice: 30,
      up: { press: 0, store: 0, cart: 0, worker: 0 },
      order: null,
      sound: true
    };
  }

  function maxPipes() { return 12 + 8 * S.up.store; }
  function zoneW() { return 0.18 + 0.055 * S.up.press; }
  function markerSpeed() { return 0.85 - 0.09 * S.up.press; }
  function priceMult() { return 1 + 0.07 * S.up.cart; }
  function pipePrice() { return Math.round(S.prices.pipe * priceMult()); }
  function rankName() {
    var n = RANKS[0].name;
    for (var i = 0; i < RANKS.length; i++) if (S.earned >= RANKS[i].at) n = RANKS[i].name;
    return n;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || d.v !== SAVE_VER) return null;
      var base = newState();
      for (var k in base) if (!(k in d)) d[k] = base[k];
      for (var u in base.up) if (!d.up || !(u in d.up)) { d.up = d.up || {}; d.up[u] = 0; }
      return d;
    } catch (e) { return null; }
  }

  /* ---------------- sound ---------------- */
  function beep(freq, dur, type, vol) {
    if (!S.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'square';
      o.frequency.value = freq;
      g.gain.value = vol == null ? 0.06 : vol;
      o.connect(g); g.connect(audioCtx.destination);
      var t = audioCtx.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur);
    } catch (e) { }
  }
  function buzz(ms) { if (navigator.vibrate && S.sound) { try { navigator.vibrate(ms); } catch (e) { } } }

  /* ---------------- ui bits ---------------- */
  var toastT = null;
  function toast(msg, kind) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = kind || '';
    el.classList.remove('hidden');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.add('hidden'); }, 2100);
  }

  function floatText(x, y, txt, color) {
    var d = document.createElement('div');
    d.className = 'float';
    d.textContent = txt;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    if (color) d.style.color = color;
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 850);
  }

  function showModal(title, html) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    $('#modal').classList.remove('hidden');
    running = false;
  }
  function hideModal() {
    $('#modal').classList.add('hidden');
    running = !$('#game').classList.contains('hidden');
    lastT = 0;
  }

  /* ---------------- day cycle ---------------- */
  function newDay() {
    S.day++;
    S.time = DAY_LEN;
    S.madeDay = 0; S.soldDay = 0;
    S.prevPrice = pipePrice();
    S.prices.plastic = ri(11, 19);
    S.prices.iron = ri(18, 28);
    S.prices.pipe = ri(24, 40);
    // order offer
    S.order = null;
    if (S.day > 2 && Math.random() < 0.65) {
      S.order = { qty: ri(4, Math.min(12, maxPipes())), bonus: 1.4 };
    }
    save();
    render();
  }

  function endDay() {
    var rent = 20 + Math.min(45, S.day * 5);
    var before = S.money;
    var paid = Math.min(S.money, rent);
    S.money -= paid;
    var short_ = rent - paid;
    var rows = '';
    rows += '<div class="row"><span>إيجار الورشة</span><span>' + money(rent) + ' جنيه</span></div>';
    rows += '<div class="row"><span>أنابيب عملتها النهارده</span><span>' + S.madeDay + '</span></div>';
    rows += '<div class="row"><span>أنابيب بعتها النهارده</span><span>' + S.soldDay + '</span></div>';
    rows += '<div class="row"><span>فلوس معاك دلوقتي</span><span>' + money(S.money) + ' جنيه</span></div>';
    if (short_ > 0) {
      rows += '<p style="color:#ffb3a7;text-align:center;margin-top:10px">مقدرتش تدفع كل الإيجار. الأسطى قالك: «شغّل حالك يا ولد» ومشي.</p>';
    }
    if (before >= rent) rows += '<p class="big-num">معاك دلوقتي ' + money(before - rent) + ' جنيه</p>';
    showModal('خلص اليوم ' + S.day, rows);
    beep(220, 0.25, 'sine', 0.05);
    newDay();
  }

  /* ---------------- render ---------------- */
  function render() {
    $('#hud-money').textContent = money(S.money);
    $('#hud-day').textContent = S.day;
    $('#hud-rank').textContent = rankName();

    $('#st-plastic').textContent = S.plastic;
    $('#st-iron').textContent = S.iron;
    $('#st-pipes').textContent = S.pipes + '/' + maxPipes();

    var pb = document.querySelector('[data-buy="plastic"]');
    var ib = document.querySelector('[data-buy="iron"]');
    pb.innerHTML = money(S.prices.plastic) + ' جنيه<small>لـ ٥ وحدات</small>';
    ib.innerHTML = money(S.prices.iron) + ' جنيه<small>لـ ٥ وحدات</small>';
    pb.disabled = S.money < S.prices.plastic;
    ib.disabled = S.money < S.prices.iron;

    var ms = $('#mstock');
    if (ms) ms.textContent = '🧴 ' + S.plastic + ' · 🔩 ' + S.iron + ' · 🧱 ' + S.pipes + '/' + maxPipes();

    $('#sell-price').textContent = money(pipePrice());
    var tr = $('#price-trend');
    var diff = pipePrice() - S.prevPrice;
    if (diff > 0) { tr.textContent = '▲ أعلى من إمبارح بـ ' + money(diff) + ' جنيه'; tr.className = 'trend up'; }
    else if (diff < 0) { tr.textContent = '▼ أقل من إمبارح بـ ' + money(-diff) + ' جنيه'; tr.className = 'trend down'; }
    else { tr.textContent = 'زي إمبارح'; tr.className = 'trend'; }

    $('#sell-count').textContent = S.pipes;
    $('#btn-sell-all').disabled = S.pipes === 0;

    var ord = $('#order');
    if (S.order) {
      ord.classList.remove('hidden');
      var ok = S.pipes >= S.order.qty;
      $('#order-body').innerHTML = 'محتاج <b>' + S.order.qty + '</b> أنابيب بـ <b>' +
        money(Math.round(S.prices.pipe * S.order.bonus * priceMult())) + '</b> جنيه للأنبوبة.<br>معاك: ' + S.pipes;
      $('#btn-order').disabled = !ok;
      $('#btn-order').textContent = ok ? 'سلّم الطلبية' : 'لسه مش كفاية';
    } else {
      ord.classList.add('hidden');
    }

    // machine
    var z = $('#zone');
    z.style.width = (zoneW() * 100) + '%';
    z.style.left = ((1 - zoneW()) / 2 * 100) + '%';
    if (!z.firstChild) { var core = document.createElement('div'); core.className = 'core'; z.appendChild(core); }

    var canPress = S.plastic >= 1 && S.iron >= 1 && S.pipes < maxPipes();
    $('#btn-press').disabled = !canPress;
    $('#machine-state').textContent = S.pipes >= maxPipes() ? 'المخزن مليان' :
      (S.plastic < 1 || S.iron < 1 ? 'محتاج خردة' : 'جاهز');

    // rank progress
    var nx = null, prevAt = 0;
    for (var r = 0; r < RANKS.length; r++) {
      if (S.earned >= RANKS[r].at) prevAt = RANKS[r].at;
      else if (!nx) nx = RANKS[r];
    }
    var rn = $('#rank-next'), rf = $('#rankbar-fill');
    if (nx) {
      rn.textContent = 'فاضل ' + money(nx.at - S.earned) + ' جنيه وتبقى ' + nx.name;
      rf.style.width = Math.max(2, Math.min(100, (S.earned - prevAt) / (nx.at - prevAt) * 100)) + '%';
    } else {
      rn.textContent = 'أنت على القمة يا معلم 🏆';
      rf.style.width = '100%';
    }
    var ds = $('#daystats');
    if (ds) ds.innerHTML = 'النهارده: عملت <b>' + (S.madeDay || 0) + '</b> أنبوبة · بعت <b>' + (S.soldDay || 0) + '</b>';

    renderUpgrades();
    var pct = Math.max(0, S.time / DAY_LEN) * 100;
    var fill = $('#daybar-fill');
    fill.style.width = pct + '%';
    fill.className = pct < 25 ? 'low' : '';
  }

  function renderUpgrades() {
    var box = $('#upgrades');
    var html = '';
    for (var k in UPG) {
      var u = UPG[k], lv = S.up[k], maxed = lv >= u.max, cost = u.cost(lv);
      var bars = '';
      for (var i = 0; i < u.max; i++) bars += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
      html += '<div class="up"><div class="up-ico">' + u.ico + '</div><div class="up-mid"><b>' + u.name +
        '</b><div class="up-lv">' + bars + '</div><p>' + u.desc + '</p></div>' +
        '<button class="up-btn" data-up="' + k + '"' + (maxed || S.money < cost ? ' disabled' : '') + '>' +
        (maxed ? 'خلص' : money(cost) + ' ج') + '</button></div>';
    }
    box.innerHTML = html;
  }

  /* ---------------- actions ---------------- */
  function buy(kind) {
    var price = S.prices[kind];
    if (S.money < price) { toast('مفيش فلوس كفاية', 'bad'); return; }
    S.money -= price;
    if (kind === 'plastic') S.plastic += 5; else S.iron += 5;
    beep(520, 0.07, 'square', 0.05);
    save(); render();
  }

  function press(ev) {
    if (!S) return;
    if (S.plastic < 1 || S.iron < 1) { toast('محتاج بلاستيك وحديد', 'bad'); switchTab('scrap'); return; }
    if (S.pipes >= maxPipes()) { toast('المخزن مليان — بيع الأول', 'bad'); switchTab('sell'); return; }
    var center = 0.5;
    var d = Math.abs(markerPos - center);
    var half = zoneW() / 2;
    var got = 0, perfect = false;
    if (d <= half * 0.42) { got = 2; perfect = true; }
    else if (d <= half) { got = 1; }
    if (got > 0) {
      S.plastic -= 1; S.iron -= 1;
      var room = maxPipes() - S.pipes;
      got = Math.min(got, room);
      S.pipes += got; S.made += got; S.madeDay += got;
      beep(perfect ? 880 : 660, 0.09, 'square', 0.06);
      if (perfect) { beep(1180, 0.12, 'triangle', 0.05); buzz(25); }
      var x = ev && ev.clientX ? ev.clientX : window.innerWidth / 2;
      var y = ev && ev.clientY ? ev.clientY : window.innerHeight / 2;
      floatText(x, y - 30, '+' + got + ' 🧱', perfect ? '#ffd740' : '#43c463');
      if (perfect) toast('مظبوط! أنبوبة زيادة 👌', 'good');
    } else {
      beep(160, 0.1, 'sawtooth', 0.05);
      var x2 = ev && ev.clientX ? ev.clientX : window.innerWidth / 2;
      floatText(x2, (ev ? ev.clientY : 300) - 30, 'خاب', '#e8553f');
    }
    save(); render();
  }

  function sellAll() {
    if (S.pipes <= 0) return;
    var p = pipePrice();
    var total = S.pipes * p;
    S.money += total; S.earned += total; S.sold += S.pipes; S.soldDay += S.pipes;
    var n = S.pipes; S.pipes = 0;
    beep(700, 0.1, 'sine', 0.07);
    setTimeout(function () { beep(950, 0.14, 'sine', 0.06); }, 90);
    buzz(20);
    toast('بعت ' + n + ' أنبوبة بـ ' + money(total) + ' جنيه 💰', 'good');
    checkRank();
    save(); render();
  }

  function deliverOrder() {
    if (!S.order) return;
    var q = S.order.qty;
    if (S.pipes < q) return;
    var total = Math.round(S.prices.pipe * S.order.bonus * priceMult()) * q;
    S.pipes -= q; S.money += total; S.earned += total; S.sold += q; S.soldDay += q;
    S.order = null;
    beep(760, 0.12, 'sine', 0.07);
    setTimeout(function () { beep(1050, 0.16, 'sine', 0.06); }, 100);
    toast('سلّمت الطلبية وخدت ' + money(total) + ' جنيه 🎉', 'good');
    checkRank();
    save(); render();
  }

  var lastRank = 0;
  function checkRank() {
    var idx = 0;
    for (var i = 0; i < RANKS.length; i++) if (S.earned >= RANKS[i].at) idx = i;
    if (idx > lastRank) {
      lastRank = idx;
      showModal('ترقيت! 🎉', '<p style="text-align:center;font-size:20px;color:#ffb020">بقيت: ' +
        RANKS[idx].name + '</p><p style="text-align:center">الأسطى بيقولك: «شغل نظيف يا ولد، كمّل كده»</p>');
      beep(660, 0.1, 'sine', 0.07);
      setTimeout(function () { beep(880, 0.1, 'sine', 0.07); }, 110);
      setTimeout(function () { beep(1100, 0.18, 'sine', 0.07); }, 220);
    }
  }

  function buyUp(k) {
    var u = UPG[k], lv = S.up[k];
    if (lv >= u.max) return;
    var cost = u.cost(lv);
    if (S.money < cost) { toast('مفيش فلوس كفاية', 'bad'); return; }
    S.money -= cost; S.up[k] = lv + 1;
    beep(600, 0.08, 'square', 0.05);
    setTimeout(function () { beep(900, 0.1, 'square', 0.05); }, 80);
    toast(u.name + ' اتحسّن ✅', 'good');
    save(); render();
  }

  function giveTruck() {
    S.plastic += 4; S.iron += 3;
    beep(500, 0.08, 'triangle', 0.06);
    setTimeout(function () { beep(750, 0.1, 'triangle', 0.05); }, 80);
    toast('خدت خردة ببلاش: +٤ بلاستيك +٣ حديد 🚚', 'good');
    save(); render();
  }

  /* ---------------- tabs ---------------- */
  function switchTab(name) {
    currentTab = name;
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.add('hidden');
    var el = document.getElementById('tab-' + name);
    if (el) el.classList.remove('hidden');
    var btns = document.querySelectorAll('#tabs button');
    for (var j = 0; j < btns.length; j++) btns[j].classList.toggle('on', btns[j].getAttribute('data-tab') === name);
    beep(420, 0.04, 'sine', 0.03);
  }

  /* ---------------- loop ---------------- */
  function loop(t) {
    if (!running) { requestAnimationFrame(loop); return; }
    if (!lastT) lastT = t;
    var dt = Math.min(0.1, (t - lastT) / 1000);
    lastT = t;

    // marker
    markerPos += markerDir * markerSpeed() * dt;
    if (markerPos >= 1) { markerPos = 1; markerDir = -1; }
    if (markerPos <= 0) { markerPos = 0; markerDir = 1; }
    var m = $('#marker');
    if (m) m.style.left = (markerPos * 100) + '%';

    // day clock
    S.time -= dt;
    var pct = Math.max(0, S.time / DAY_LEN) * 100;
    var fill = $('#daybar-fill');
    if (fill) { fill.style.width = pct + '%'; fill.className = pct < 25 ? 'low' : ''; }
    if (S.time <= 0) { endDay(); requestAnimationFrame(loop); return; }

    // worker
    if (S.up.worker > 0) {
      S.workerT = (S.workerT || 0) + dt;
      var iv = 13 - 2.5 * S.up.worker;
      if (S.workerT >= iv) {
        S.workerT = 0;
        if (S.plastic >= 1 && S.iron >= 1 && S.pipes < maxPipes()) {
          S.plastic -= 1; S.iron -= 1; S.pipes++; S.made++; S.madeDay++;
          toast('العامل عمل أنبوبة 🧑‍🏭', 'good');
          save(); render();
        }
      }
    }

    // scrap truck
    if (!truckShown) {
      truckTimer += dt;
      if (truckTimer > rnd(20, 34)) {
        truckTimer = 0; truckShown = true; truckHideAt = 8;
        $('#truck').classList.remove('hidden');
      }
    } else {
      truckHideAt -= dt;
      if (truckHideAt <= 0) { truckShown = false; $('#truck').classList.add('hidden'); }
    }

    requestAnimationFrame(loop);
  }

  /* ---------------- init ---------------- */
  function start() {
    S = load() || newState();
    lastRank = 0;
    for (var i = 0; i < RANKS.length; i++) if (S.earned >= RANKS[i].at) lastRank = i;
    $('#splash').classList.add('hidden');
    $('#game').classList.remove('hidden');
    running = true; lastT = 0;
    switchTab('scrap');
    render();
    requestAnimationFrame(loop);
    try {
      if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { });
    } catch (e) { }
  }

  function bind() {
    $('#btn-start').addEventListener('click', function () {
      try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { }
      start();
    });
    $('#btn-help').addEventListener('click', function () {
      showModal('إزاي تلعب؟',
        '<p>١) من «خردة» اشتري شكارة بلاستيك وشكارة حديد. السعر بيتغير كل يوم.</p>' +
        '<p>٢) من «ورشة» دوس «شغّل المكبس» لما المؤشر يبقى في النص الأخضر. النص بالظبط = أنبوبة زيادة.</p>' +
        '<p>٣) من «بيع» بيع الأنابيب بالسعر اللي النهارده. لو في طلبية، سلّمها وتاخد أكتر.</p>' +
        '<p>٤) من «تطوير» حسّن المكبس والمخزن والعربية، وجيب عامل يساعدك.</p>' +
        '<p>آخر اليوم بيتخصم إيجار الورشة. كل ما تكسب أكتر، رتبتك تكبر.</p>' +
        '<p style="color:#ffb020">عشان تحطها على الشاشة: من كروم دوس ⋮ ← Add to Home screen.</p>');
    });
    $('#modal-close').addEventListener('click', hideModal);
    $('#btn-sound').addEventListener('click', function () {
      S = S || newState();
      S.sound = !S.sound; soundOn = S.sound;
      this.textContent = S.sound ? '🔊' : '🔇';
      save();
    });
    $('#tabs').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]');
      if (b) switchTab(b.getAttribute('data-tab'));
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-buy]');
      if (b) { buy(b.getAttribute('data-buy')); return; }
      var u = e.target.closest('[data-up]');
      if (u) { buyUp(u.getAttribute('data-up')); return; }
    });
    $('#btn-press').addEventListener('click', press);
    $('#btn-sell-all').addEventListener('click', sellAll);
    $('#btn-order').addEventListener('click', deliverOrder);
    $('#truck').addEventListener('click', function () {
      this.classList.add('hidden'); truckShown = false; truckTimer = 0; giveTruck();
    });
    document.addEventListener('keydown', function (e) {
      if (e.code === 'Space') { e.preventDefault(); if (running) press(null); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { running = false; save(); }
      else if (!$('#game').classList.contains('hidden') && $('#modal').classList.contains('hidden')) { running = true; lastT = 0; }
    });
    window.addEventListener('beforeunload', save);
  }

  document.addEventListener('DOMContentLoaded', function () {
    S = load() || newState();
    soundOn = S.sound !== false;
    $('#btn-sound').textContent = soundOn ? '🔊' : '🔇';
    bind();
    render();
  });
})();
