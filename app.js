/**
 * ROYAL CLUB — Interactive 4-Game Vietnamese Card Club (N8 / WPT Global UX)
 * Games: Liêng | 3 Cây | Mậu Binh | Tiến Lên Miền Nam
 * Max 6 seats, full Host Chip Manager, Web Audio SFX, PeerJS WebRTC Online Rooms.
 */
(function () {
  'use strict';

  const R = window.CardRules;
  const Net = window.CardNet;
  const STORAGE_KEY = 'royal_club_vn_state_v3';

  // =========================================================================
  // =========================================================================
  // WEB AUDIO SYNTHESIZED CASINO SFX PACK (CHECK / CALL / RAISE / ALL-IN / WIN / JACKPOT)
  // =========================================================================
  const SFX = {
    enabled: true,
    ctx: null,
    master: null,
    comp: null,
    _voice: null,
    _voicesReady: false,
    init() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain();
        this.master.gain.value = 2.4;
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.setValueAtTime(-12, this.ctx.currentTime);
        this.comp.knee.setValueAtTime(18, this.ctx.currentTime);
        this.comp.ratio.setValueAtTime(6, this.ctx.currentTime);
        this.comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.comp.release.setValueAtTime(0.15, this.ctx.currentTime);
        this.master.connect(this.comp);
        this.comp.connect(this.ctx.destination);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.warmVoices();
    },
    warmVoices() {
      if (this._voicesReady || typeof window.speechSynthesis === 'undefined') return;
      const pick = () => {
        const list = window.speechSynthesis.getVoices() || [];
        if (!list.length) return;
        this._voicesReady = true;
        const preferred = [
          /Google US English/i,
          /Microsoft (Guy|Andrew|Aria|Jenny|David|Zira)/i,
          /Samantha|Daniel|Alex|Karen/i,
          /^en[-_]US/i,
          /^en[-_]GB/i,
          /^en/i
        ];
        for (const rx of preferred) {
          const hit = list.find(v => rx.test(v.name) || rx.test(v.lang));
          if (hit) { this._voice = hit; return; }
        }
        this._voice = list[0] || null;
      };
      pick();
      if (!this._voicesReady && 'onvoiceschanged' in window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = pick;
      }
    },
    speak(text, { rate = 1.05, pitch = 1.0, volume = 1.0 } = {}) {
      if (!this.enabled || typeof window.speechSynthesis === 'undefined') return;
      try {
        this.warmVoices();
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        if (this._voice) u.voice = this._voice;
        u.lang = (this._voice && this._voice.lang) || 'en-US';
        u.rate = rate;
        u.pitch = pitch;
        u.volume = Math.min(1, Math.max(0, volume));
        window.speechSynthesis.speak(u);
      } catch (_) {}
    },
    tone(freq, dur, type = 'sine', gainVal = 0.22, slideTo = null, delayMs = 0) {
      if (!this.enabled) return;
      const run = () => {
        this.init();
        if (!this.ctx || !this.master) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
        g.gain.setValueAtTime(gainVal, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + dur);
      };
      if (delayMs > 0) setTimeout(run, delayMs);
      else run();
    },
    noise(dur = 0.08, gainVal = 0.16, filterFreq = 1200, delayMs = 0) {
      if (!this.enabled) return;
      const run = () => {
        this.init();
        if (!this.ctx || !this.master) return;
        const now = this.ctx.currentTime;
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(filterFreq, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(gainVal, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.master);
        src.start(now);
      };
      if (delayMs > 0) setTimeout(run, delayMs);
      else run();
    },
    card() {
      this.noise(0.05, 0.2, 2200);
      this.tone(540, 0.055, 'triangle', 0.16, 250);
    },
    chip() {
      this.tone(2150, 0.06, 'sine', 0.22, 1650);
      this.tone(2880, 0.05, 'triangle', 0.18, 2400, 32);
    },
    // Human voice "Check" + loud wooden double knock
    check() {
      this.speak('Check', { rate: 1.08, pitch: 0.98, volume: 1.0 });
      this.tone(175, 0.07, 'triangle', 0.38, 78, 0);
      this.noise(0.04, 0.2, 750, 0);
      this.tone(195, 0.07, 'triangle', 0.35, 84, 115);
      this.noise(0.04, 0.18, 820, 115);
    },
    // Human voice "Call" + crisp clay-chip clink
    call() {
      this.speak('Call', { rate: 1.06, pitch: 0.96, volume: 1.0 });
      this.tone(2100, 0.065, 'sine', 0.26, 1680, 0);
      this.tone(2720, 0.055, 'triangle', 0.22, 2300, 42);
      this.tone(1920, 0.06, 'sine', 0.22, 1520, 92);
    },
    // Human voice "Raise!" + escalating chip cascade + upward chime
    raise() {
      this.speak('Raise!', { rate: 1.06, pitch: 1.04, volume: 1.0 });
      this.tone(1950, 0.06, 'sine', 0.25, 1600, 0);
      this.tone(2350, 0.06, 'sine', 0.25, 1950, 55);
      this.tone(2850, 0.07, 'triangle', 0.28, 2450, 110);
      this.tone(587.33, 0.13, 'triangle', 0.25, null, 70);
      this.tone(880.0, 0.19, 'triangle', 0.28, null, 150);
    },
    // Human voice "All in!" + dramatic slam + chip tower slide + brass chord
    allIn() {
      this.speak('All in!', { rate: 0.96, pitch: 0.88, volume: 1.0 });
      this.tone(125, 0.32, 'sine', 0.55, 38, 0);
      this.noise(0.2, 0.34, 650, 0);
      [0, 42, 84, 126, 168, 210].forEach((ms, i) => {
        this.tone(1900 + i * 190, 0.055, 'sine', 0.22, 1550 + i * 150, ms);
      });
      this.tone(329.63, 0.4, 'sawtooth', 0.16, null, 120);
      this.tone(440.0, 0.4, 'triangle', 0.24, null, 150);
      this.tone(659.25, 0.48, 'triangle', 0.28, null, 190);
    },
    // Card-slide whoosh
    fold() {
      this.noise(0.13, 0.24, 900);
      this.tone(250, 0.12, 'sine', 0.18, 115);
    },
    // Bright loud casino victory arpeggio + coin sparkle
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => this.tone(f, i === 3 ? 0.36 : 0.15, 'triangle', 0.34, null, i * 85));
      [260, 340, 420].forEach((ms, i) => this.tone(2400 + i * 320, 0.08, 'sine', 0.22, 2100, ms));
    },
    // EPIC LOUD Jackpot / Big Win / Ăn Trắng / Sáp / Sảnh Rồng explosion & fanfare!
    jackpot() {
      // Stage 1: Explosive boom + firework crackle
      this.tone(135, 0.38, 'sine', 0.6, 34, 0);
      this.noise(0.3, 0.36, 1400, 0);
      this.noise(0.24, 0.28, 2800, 120);
      // Stage 2: Triumphant golden fanfare chord progression
      const fanfare = [
        [523.25, 0.16, 80], [659.25, 0.16, 170], [783.99, 0.18, 260],
        [1046.5, 0.25, 360], [1318.5, 0.28, 480], [1567.98, 0.5, 600]
      ];
      fanfare.forEach(([f, d, ms]) => {
        this.tone(f, d, 'triangle', 0.34, null, ms);
        this.tone(f * 0.5, d, 'sawtooth', 0.14, null, ms);
      });
      // Stage 3: Rapid 10-coin golden waterfall
      for (let i = 0; i < 10; i++) {
        this.tone(2200 + (i % 4) * 380, 0.09, 'sine', 0.22, 1900 + (i % 3) * 240, 360 + i * 75);
      }
    },
    error() { this.tone(180, 0.14, 'sawtooth', 0.2, 140); }
  };

  // =========================================================================
  // GPU CASINO ANIMATION ENGINE (DEAL / COLLECT / CHIPS / PAYOUTS)
  // =========================================================================
  const FX = {
    layer() { return document.getElementById('fxLayer'); },

    centerPt() {
      const l = this.layer();
      if (!l) return { x: 0, y: 0 };
      return { x: l.clientWidth / 2, y: l.clientHeight / 2 };
    },

    seatPt(seatId) {
      const l = this.layer();
      if (!l) return { x: 0, y: 0 };
      const lRect = l.getBoundingClientRect();
      const plate = document.querySelector(`[data-mb-panel-seat="${seatId}"]`)
        || document.querySelector(`[data-open-host="${seatId}"]`);
      if (!plate) return this.centerPt();
      const r = plate.getBoundingClientRect();
      return {
        x: r.left - lRect.left + r.width / 2,
        y: r.top - lRect.top + r.height / 2
      };
    },

    flyEl(cls, from, to, opts = {}) {
      const l = this.layer();
      if (!l) return;
      const { duration = 820, delay = 0, rotFrom = 0, rotTo = 0, text = '', scaleFrom = 1, scaleTo = 1 } = opts;
      const el = document.createElement('div');
      el.className = cls;
      if (text) el.textContent = text;
      el.style.left = `${from.x}px`;
      el.style.top = `${from.y}px`;
      el.style.opacity = '0';
      l.appendChild(el);

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      if (el.animate) {
        const anim = el.animate([
          { transform: `translate(-50%, -50%) translate(0px, 0px) rotate(${rotFrom}deg) scale(${scaleFrom})`, opacity: 0.95 },
          { transform: `translate(-50%, -50%) translate(${dx * 0.5}px, ${dy * 0.5 - 26}px) rotate(${(rotFrom + rotTo) * 0.5}deg) scale(${(scaleFrom + scaleTo) * 0.56})`, opacity: 1, offset: 0.5 },
          { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(${rotTo}deg) scale(${scaleTo})`, opacity: 1, offset: 0.86 },
          { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(${rotTo}deg) scale(${scaleTo * 0.88})`, opacity: 0 }
        ], { duration, delay, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)', fill: 'forwards' });
        anim.onfinish = () => el.remove();
      } else {
        setTimeout(() => el.remove(), duration + delay);
      }
    },

    pulsePot() {
      const pot = document.getElementById('potDisplay');
      if (!pot) return;
      pot.classList.remove('pop');
      void pot.offsetWidth;
      pot.classList.add('pop');
    },

    collectCards(seatIds) {
      const c = this.centerPt();
      (seatIds || []).forEach((sid, idx) => {
        const from = this.seatPt(sid);
        for (let k = 0; k < 2; k++) {
          this.flyEl('fx-card', { x: from.x + (k - 0.5) * 10, y: from.y }, c, {
            duration: 720,
            delay: idx * 80 + k * 50,
            rotFrom: (idx % 2 ? 16 : -16),
            rotTo: 0,
            scaleFrom: 0.95,
            scaleTo: 0.65
          });
        }
      });
      SFX.fold();
    },

    dealCards(seatIds, cardsPerSeat = 3) {
      const c = this.centerPt();
      const visualCount = Math.min(cardsPerSeat, 3);
      let step = 0;
      for (let r = 0; r < visualCount; r++) {
        for (const sid of (seatIds || [])) {
          const to = this.seatPt(sid);
          const delay = step * 115;
          this.flyEl('fx-card', c, to, {
            duration: 640,
            delay,
            rotFrom: -28 + (step % 3) * 18,
            rotTo: (r - 1) * 7,
            scaleFrom: 0.68,
            scaleTo: 1
          });
          setTimeout(() => SFX.card(), delay);
          step++;
        }
      }
    },

    betPt(seatId) {
      const l = this.layer();
      if (!l) return this.centerPt();
      const lRect = l.getBoundingClientRect();
      const stackEl = document.querySelector(`[data-seat-bet="${seatId}"]`);
      if (stackEl) {
        const r = stackEl.getBoundingClientRect();
        return { x: r.left - lRect.left + r.width / 2, y: r.top - lRect.top + r.height / 2 };
      }
      const s = this.seatPt(seatId);
      const c = this.centerPt();
      return { x: s.x + (c.x - s.x) * 0.34, y: s.y + (c.y - s.y) * 0.34 };
    },

    betChip(seatId, amount) {
      const from = this.seatPt(seatId);
      const to = this.betPt(seatId);
      const chips = amount >= state.baseBet * 4 ? 4 : amount >= state.baseBet * 2 ? 3 : 2;
      for (let i = 0; i < chips; i++) {
        this.flyEl('fx-chip', { x: from.x, y: from.y - i * 3 }, { x: to.x, y: to.y - i * 4 }, {
          duration: 620,
          delay: i * 95,
          text: '★',
          scaleFrom: 0.9,
          scaleTo: 1
        });
      }
      setTimeout(() => {
        const stackEl = document.querySelector(`[data-seat-bet="${seatId}"]`);
        if (stackEl) {
          stackEl.classList.remove('stack-bounce');
          void stackEl.offsetWidth;
          stackEl.classList.add('stack-bounce');
        }
        this.pulsePot();
      }, 520);
    },

    collectAllChipsToWinner(seatIds, winnerId, amount) {
      const c = this.centerPt();
      const to = this.seatPt(winnerId);
      // Phase 1: Gather chips from every seat's front stack into center Pot
      (seatIds || []).forEach((sid, idx) => {
        const from = this.betPt(sid);
        for (let k = 0; k < 2; k++) {
          this.flyEl('fx-chip', { x: from.x, y: from.y - k * 4 }, { x: c.x + (idx - 2) * 6, y: c.y }, {
            duration: 500,
            delay: idx * 45 + k * 55,
            text: '★',
            scaleFrom: 0.95,
            scaleTo: 1
          });
        }
      });
      setTimeout(() => this.pulsePot(), 460);
      // Phase 2: Sweep all gathered chips from Pot straight to Winner!
      for (let i = 0; i < 7; i++) {
        this.flyEl('fx-chip', { x: c.x + (i - 3) * 8, y: c.y }, to, {
          duration: 820,
          delay: 540 + i * 75,
          text: '★',
          scaleFrom: 1.05,
          scaleTo: 0.92
        });
      }
      if (amount) setTimeout(() => this.floatAmount(winnerId, amount), 980);
    },

    foldCard(seatId) {
      const from = this.seatPt(seatId);
      const c = this.centerPt();
      for (let k = 0; k < 2; k++) {
        this.flyEl('fx-card', { x: from.x + (k - 0.5) * 12, y: from.y }, c, {
          duration: 760,
          delay: k * 70,
          rotFrom: k * 8 - 4,
          rotTo: 38,
          scaleFrom: 0.95,
          scaleTo: 0.55
        });
      }
    },

    playCards(seatId, count = 1) {
      const from = this.seatPt(seatId);
      const c = this.centerPt();
      const n = Math.min(4, Math.max(1, count));
      for (let i = 0; i < n; i++) {
        this.flyEl('fx-card', from, { x: c.x + (i - (n - 1) / 2) * 18, y: c.y }, {
          duration: 680,
          delay: i * 75,
          rotFrom: -12 + i * 6,
          rotTo: 0,
          scaleFrom: 0.95,
          scaleTo: 1.05
        });
      }
    },

    floatAmount(seatId, delta) {
      const l = this.layer();
      if (!l || !delta) return;
      const pt = this.seatPt(seatId);
      const el = document.createElement('div');
      el.className = `fx-float-amt tabular ${delta < 0 ? 'neg' : ''}`;
      el.textContent = `${delta > 0 ? '+' : ''}${fmtChips(delta)}`;
      el.style.left = `${pt.x}px`;
      el.style.top = `${pt.y - 26}px`;
      l.appendChild(el);
      setTimeout(() => el.remove(), 1850);
    },

    awardWin(seatId, amount) {
      const c = this.centerPt();
      const to = this.seatPt(seatId);
      for (let i = 0; i < 5; i++) {
        this.flyEl('fx-chip', { x: c.x + (i - 2) * 10, y: c.y }, to, {
          duration: 940,
          delay: i * 100,
          text: '★',
          scaleFrom: 1.05,
          scaleTo: 0.9
        });
      }
      if (amount) setTimeout(() => this.floatAmount(seatId, amount), 420);
    },

    popEmoji(seatId, emoji) {
      const l = this.layer();
      if (!l || !emoji) return;
      const pt = this.seatPt(seatId);
      const el = document.createElement('div');
      el.className = 'fx-emoji-pop';
      el.textContent = emoji;
      el.style.left = `${pt.x}px`;
      el.style.top = `${pt.y - 18}px`;
      l.appendChild(el);
      SFX.card();
      setTimeout(() => el.remove(), 1650);
    },

    jackpotSplash(title, subtitle = '') {
      const l = this.layer();
      if (!l || !title) return;
      const el = document.createElement('div');
      el.className = 'fx-jackpot-banner';
      el.innerHTML = `<div class="fx-jp-title">💥 ${title}</div>${subtitle ? `<div class="fx-jp-sub">${subtitle}</div>` : ''}`;
      l.appendChild(el);
      SFX.jackpot();
      setTimeout(() => el.remove(), 2650);
    }
  };

  function fmtChips(n) {
    const abs = Math.abs(Math.round(n));
    const sign = n < 0 ? '-' : '';
    if (abs >= 1_000_000) return sign + (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 2).replace(/\.?0+$/, '') + 'M';
    if (abs >= 10_000) return sign + (abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return sign + abs.toLocaleString('vi-VN');
  }

  function showToast(msg) {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; }, 2600);
    setTimeout(() => el.remove(), 2900);
  }

  function initials(name) {
    return (name || 'P').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'P';
  }

  const AVATAR_COLORS = [
    'linear-gradient(135deg,#c99634,#7d5410)',
    'linear-gradient(135deg,#257858,#114230)',
    'linear-gradient(135deg,#30649e,#183559)',
    'linear-gradient(135deg,#a83846,#5e1922)',
    'linear-gradient(135deg,#8c5c2e,#4d3015)',
    'linear-gradient(135deg,#475569,#1e293b)'
  ];

  const GAME_ICONS = {
    lieng: `<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
      <rect x="6" y="10" width="18" height="26" rx="3" transform="rotate(-14 15 23)" fill="#fcfbf8" stroke="#c89332" stroke-width="1.5"/>
      <rect x="15" y="7" width="18" height="26" rx="3" fill="#fcfbf8" stroke="#e5b85c" stroke-width="1.6"/>
      <rect x="24" y="10" width="18" height="26" rx="3" transform="rotate(14 33 23)" fill="#fcfbf8" stroke="#c89332" stroke-width="1.5"/>
      <text x="24" y="21" text-anchor="middle" fill="#c92632" font-size="11" font-weight="900" font-family="sans-serif">A♦</text>
      <circle cx="35" cy="35" r="8" fill="#e5b85c" stroke="#fff4d2" stroke-width="1.8" stroke-dasharray="3 2"/>
      <text x="35" y="38.5" text-anchor="middle" fill="#1a1205" font-size="9" font-weight="900" font-family="sans-serif">$</text>
    </svg>`,
    bacay: `<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
      <rect x="7" y="11" width="17" height="24" rx="3" transform="rotate(-12 15 23)" fill="#fcfbf8" stroke="#c89332" stroke-width="1.5"/>
      <rect x="16" y="8" width="17" height="24" rx="3" fill="#fcfbf8" stroke="#e5b85c" stroke-width="1.6"/>
      <rect x="25" y="11" width="17" height="24" rx="3" transform="rotate(12 33 23)" fill="#fcfbf8" stroke="#c89332" stroke-width="1.5"/>
      <text x="24.5" y="22" text-anchor="middle" fill="#c92632" font-size="12" font-weight="900" font-family="sans-serif">♦</text>
      <circle cx="24" cy="36" r="8.5" fill="#1fb878" stroke="#fff5d6" stroke-width="1.6"/>
      <text x="24" y="39.5" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="900" font-family="sans-serif">10</text>
    </svg>`,
    maubinh: `<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
      <rect x="13" y="5" width="22" height="9" rx="2.5" fill="#e5b85c" opacity="0.92"/>
      <rect x="8" y="18" width="32" height="10" rx="2.5" fill="#fcfbf8" stroke="#e5b85c" stroke-width="1.5"/>
      <rect x="5" y="32" width="38" height="11" rx="2.5" fill="#fcfbf8" stroke="#c89332" stroke-width="1.5"/>
      <text x="24" y="12" text-anchor="middle" fill="#1a1205" font-size="7.5" font-weight="900" font-family="sans-serif">CHI 1</text>
      <text x="24" y="25.5" text-anchor="middle" fill="#c92632" font-size="8.5" font-weight="900" font-family="sans-serif">♥ ♦ ♣ ♠</text>
      <text x="24" y="40" text-anchor="middle" fill="#181c24" font-size="8.5" font-weight="900" font-family="sans-serif">CHI CUỐI</text>
    </svg>`,
    tienlen: `<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
      <rect x="7" y="12" width="20" height="28" rx="3.5" transform="rotate(-10 17 26)" fill="#fcfbf8" stroke="#94a3b8" stroke-width="1.5"/>
      <text x="15" y="26" text-anchor="middle" fill="#161b24" font-size="11" font-weight="900" font-family="sans-serif" transform="rotate(-10 15 26)">3♠</text>
      <rect x="20" y="7" width="21" height="29" rx="3.5" transform="rotate(10 30 21)" fill="#fcfbf8" stroke="#e5b85c" stroke-width="1.8"/>
      <text x="31" y="22" text-anchor="middle" fill="#c92632" font-size="12" font-weight="900" font-family="sans-serif" transform="rotate(10 31 22)">2♥</text>
      <path d="M29 33l3-5 3 5h-6z" fill="#e5b85c"/>
    </svg>`,
    tienlenbac: `<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
      <rect x="6" y="12" width="19" height="27" rx="3.5" transform="rotate(-12 15 25)" fill="#fcfbf8" stroke="#c92632" stroke-width="1.6"/>
      <text x="14" y="26" text-anchor="middle" fill="#c92632" font-size="10.5" font-weight="900" font-family="sans-serif" transform="rotate(-12 14 26)">A♥</text>
      <rect x="21" y="8" width="20" height="28" rx="3.5" transform="rotate(10 31 22)" fill="#fcfbf8" stroke="#e5b85c" stroke-width="1.8"/>
      <text x="32" y="23" text-anchor="middle" fill="#c92632" font-size="11" font-weight="900" font-family="sans-serif" transform="rotate(10 32 23)">2♥</text>
      <circle cx="24" cy="38" r="6.5" fill="#c92632" stroke="#fff4d2" stroke-width="1.4"/>
      <text x="24" y="41" text-anchor="middle" fill="#fff" font-size="8" font-weight="900" font-family="sans-serif">B</text>
    </svg>`,
    samloc: `<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
      <rect x="8" y="10" width="18" height="26" rx="3" transform="rotate(-14 17 23)" fill="#fcfbf8" stroke="#e5b85c" stroke-width="1.5"/>
      <rect x="21" y="9" width="18" height="26" rx="3" transform="rotate(14 30 22)" fill="#fcfbf8" stroke="#e5b85c" stroke-width="1.5"/>
      <path d="M27 6L17 24h7l-3 18 12-20h-7l1-16z" fill="#f0b93c" stroke="#181207" stroke-width="1.3" stroke-linejoin="round"/>
    </svg>`,
    catte: `<svg viewBox="0 0 48 48" width="32" height="32" fill="none" aria-hidden="true">
      <rect x="6" y="11" width="18" height="26" rx="3" transform="rotate(-15 15 24)" fill="#1e88e5" stroke="#90caf9" stroke-width="1.5"/>
      <rect x="15" y="7" width="18" height="26" rx="3" fill="#e53935" stroke="#ffab91" stroke-width="1.6"/>
      <rect x="24" y="11" width="18" height="26" rx="3" transform="rotate(15 33 24)" fill="#26a65b" stroke="#80e29d" stroke-width="1.5"/>
      <text x="24" y="22" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="900" font-family="sans-serif">A♥</text>
      <circle cx="35" cy="36" r="8" fill="#e5b85c" stroke="#fff4d2" stroke-width="1.6"/>
      <text x="35" y="39.5" text-anchor="middle" fill="#1a1205" font-size="9.5" font-weight="900" font-family="sans-serif">6</text>
    </svg>`
  };

  function isClimbingGame(g) {
    return g === 'tienlen' || g === 'tienlenbac' || g === 'samloc';
  }

  function climbingRules(g) {
    if (g === 'tienlenbac') return R.TienLenBacRules;
    if (g === 'samloc') return R.SamLocRules;
    return R.TienLenRules;
  }

  const GAME_CATALOG = [
    {
      key: 'lieng', name: 'LIÊNG', icon: '♠', iconSvg: GAME_ICONS.lieng, max: 6,
      desc: '3 lá Poker • Sáp > Liêng > Ảnh > Điểm',
      rooms: [
        { key: 'lieng-1', label: 'Phòng 1', baseBet: 2000, stakes: 'Sàn 2K' },
        { key: 'lieng-2', label: 'Phòng 2', baseBet: 5000, stakes: 'Sàn 5K' },
        { key: 'lieng-3', label: 'Phòng 3', baseBet: 10000, stakes: 'Sàn 10K' },
        { key: 'lieng-4', label: 'Phòng 4', baseBet: 20000, stakes: 'Sàn 20K' }
      ]
    },
    {
      key: 'bacay', name: '3 CÂY', icon: '♦', iconSvg: GAME_ICONS.bacay, max: 6,
      desc: 'Bộ 36 lá A–9 • Cầm Chương • 10đ A♦',
      rooms: [
        { key: 'bacay-1', label: 'Phòng 1', baseBet: 2000, stakes: 'Cược 2K' },
        { key: 'bacay-2', label: 'Phòng 2', baseBet: 5000, stakes: 'Cược 5K' },
        { key: 'bacay-3', label: 'Phòng 3', baseBet: 10000, stakes: 'Cược 10K' },
        { key: 'bacay-4', label: 'Phòng 4', baseBet: 20000, stakes: 'Cược 20K' }
      ]
    },
    {
      key: 'maubinh', name: 'MẬU BINH', icon: '♣', iconSvg: GAME_ICONS.maubinh, max: 4,
      desc: '13 lá 3 Chi • Xếp bài & So Hàng Đặc Biệt',
      rooms: [
        { key: 'maubinh-1', label: 'Phòng 1', baseBet: 2000, stakes: '2K / Chi' },
        { key: 'maubinh-2', label: 'Phòng 2', baseBet: 5000, stakes: '5K / Chi' },
        { key: 'maubinh-3', label: 'Phòng 3', baseBet: 10000, stakes: '10K / Chi' },
        { key: 'maubinh-4', label: 'Phòng 4', baseBet: 20000, stakes: '20K / Chi' }
      ]
    },
    {
      key: 'tienlen', name: 'TIẾN LÊN MIỀN NAM', icon: '♥', iconSvg: GAME_ICONS.tienlen, max: 4,
      desc: '13 lá • 3♠ đi trước • Chặt Heo & Đôi Thông',
      rooms: [
        { key: 'tienlen-1', label: 'Phòng 1', baseBet: 2000, stakes: '2K / Lá' },
        { key: 'tienlen-2', label: 'Phòng 2', baseBet: 5000, stakes: '5K / Lá' },
        { key: 'tienlen-3', label: 'Phòng 3', baseBet: 10000, stakes: '10K / Lá' },
        { key: 'tienlen-4', label: 'Phòng 4', baseBet: 20000, stakes: '20K / Lá' }
      ]
    },
    {
      key: 'tienlenbac', name: 'TIẾN LÊN MIỀN BẮC', icon: '♥', iconSvg: GAME_ICONS.tienlenbac, max: 4,
      desc: '13 lá • Đồng Chất / Đồng Màu • Cấm 2 cuối',
      rooms: [
        { key: 'tienlenbac-1', label: 'Phòng 1', baseBet: 2000, stakes: '2K / Lá' },
        { key: 'tienlenbac-2', label: 'Phòng 2', baseBet: 5000, stakes: '5K / Lá' },
        { key: 'tienlenbac-3', label: 'Phòng 3', baseBet: 10000, stakes: '10K / Lá' },
        { key: 'tienlenbac-4', label: 'Phòng 4', baseBet: 20000, stakes: '20K / Lá' }
      ]
    },
    {
      key: 'samloc', name: 'SÂM LỐC', icon: '⚡', iconSvg: GAME_ICONS.samloc, max: 5,
      desc: '10 lá • Không phân biệt chất • Báo Sâm & A-2-3',
      rooms: [
        { key: 'samloc-1', label: 'Phòng 1', baseBet: 2000, stakes: '2K / Lá' },
        { key: 'samloc-2', label: 'Phòng 2', baseBet: 5000, stakes: '5K / Lá' },
        { key: 'samloc-3', label: 'Phòng 3', baseBet: 10000, stakes: '10K / Lá' },
        { key: 'samloc-4', label: 'Phòng 4', baseBet: 20000, stakes: '20K / Lá' }
      ]
    },
    {
      key: 'catte', name: 'CÁT TÊ 6 LÁ', icon: '★', iconSvg: GAME_ICONS.catte, max: 6,
      desc: '6 lá Miền Nam • Tranh Tùng 4 vòng • Chưng & Lật cuối',
      rooms: [
        { key: 'catte-1', label: 'Phòng 1', baseBet: 2000, stakes: 'Sàn 2K' },
        { key: 'catte-2', label: 'Phòng 2', baseBet: 5000, stakes: 'Sàn 5K' },
        { key: 'catte-3', label: 'Phòng 3', baseBet: 10000, stakes: 'Sàn 10K' },
        { key: 'catte-4', label: 'Phòng 4', baseBet: 20000, stakes: 'Sàn 20K' }
      ]
    }
  ];

  function getRoomMeta(roomKey) {
    for (const g of GAME_CATALOG) {
      for (const r of g.rooms) {
        if (r.key === roomKey) return { game: g, room: r };
      }
    }
    return { game: GAME_CATALOG[0], room: GAME_CATALOG[0].rooms[0] };
  }

  function defaultSeats() {
    return [
      { id: 0, name: 'Người chơi 1', chips: 200000, active: true, isBot: false, isRemote: false, ready: false, peerId: null, avatar: 'N1', color: AVATAR_COLORS[0] },
      { id: 1, name: 'Bot Minh Khôi', chips: 200000, active: false, isBot: false, isRemote: false, ready: false, peerId: null, avatar: 'MK', color: AVATAR_COLORS[1] },
      { id: 2, name: 'Bot Hoàng Yến', chips: 200000, active: false, isBot: false, isRemote: false, ready: false, peerId: null, avatar: 'HY', color: AVATAR_COLORS[2] },
      { id: 3, name: 'Bot Quốc Bảo', chips: 200000, active: false, isBot: false, isRemote: false, ready: false, peerId: null, avatar: 'QB', color: AVATAR_COLORS[3] },
      { id: 4, name: 'Bot Tuấn Kiệt', chips: 200000, active: false, isBot: false, isRemote: false, ready: false, peerId: null, avatar: 'TK', color: AVATAR_COLORS[4] },
      { id: 5, name: 'Bot Thảo Nhi', chips: 200000, active: false, isBot: false, isRemote: false, ready: false, peerId: null, avatar: 'TN', color: AVATAR_COLORS[5] }
    ];
  }

  // =========================================================================
  // GLOBAL STATE
  // =========================================================================
  const state = {
    view: 'lobby', // 'lobby' | 'room'
    lobbyFilter: 'all',
    playerName: '',
    roomKey: null, // e.g. 'maubinh-1'
    game: 'lieng',
    theme: 'emerald',
    deck4Color: true,
    baseBet: 2000,
    seats: defaultSeats(),
    dealerIdx: 0,
    chuongIdx: 0,
    handNumber: 0,
    timers: [],
    round: null,
    animBusy: false,

    // Client-local UI selections (not overwritten on guest state sync)
    localSelectedTl: new Set(),
    localSelectedMb: null,
    localSelectedCt: null,
    localRaiseAmount: 4000,
    mbUndoStack: [],
    mbSuggestPreview: null,
    mbSubmitting: false,
    leaveAfterHand: false,
    lastMbResult: null,
    mbTimerInterval: null,
    rebuyTicker: null,
    autoNextEndsAt: null,
    autoNextTicker: null,
    someoneLeftSinceHand: false,
    mbMobileOppId: null,
    tlSortByGroup: false,
    gameLog: [],
    playerLedger: {}, // normalizedName -> { name, chips, lastSeen, lastRoom, handsPlayed, totalAdded, totalWithdrawn, color }
    adminSearch: '',
    adminStepAmount: 50000
  };

  const ADMIN_NAMES = new Set(['mon1712']);
  const LEDGER_KEY = 'royal_club_player_ledger_v2';

  function isAdmin() {
    const nm = (state.playerName || '').trim().toLowerCase();
    if (ADMIN_NAMES.has(nm)) return true;
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.get('admin') === '1') return true;
    } catch (_) {}
    return false;
  }

  function updateAdminUiVisibility() {
    const show = isAdmin();
    ['btnAdminList', 'btnTableAdminList', 'btnAddBot', 'btnHostModal'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = show ? 'inline-flex' : 'none';
    });
  }

  function updateLobbyBalance() {
    const valEl = document.getElementById('lobbyMyChips');
    const pillEl = document.getElementById('lobbyBalancePill');
    if (!valEl) return;
    const chips = getLedgerChips(state.playerName, 200000);
    valEl.textContent = chips.toLocaleString('vi-VN');
    if (pillEl) pillEl.classList.toggle('broke', chips <= 0);
  }

  function normalizePlayerKey(name) {
    return String(name || '').trim().toLowerCase();
  }

  function loadPlayerLedger() {
    try {
      const raw = localStorage.getItem(LEDGER_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.playerLedger = parsed;
      }
    } catch (_) {}
  }

  function savePlayerLedger() {
    try {
      localStorage.setItem(LEDGER_KEY, JSON.stringify(state.playerLedger || {}));
    } catch (_) {}
  }

  function recordPlayerPlayed(name, chips = null, roomLabel = null, incrementHand = false) {
    const clean = String(name || '').trim().slice(0, 16);
    if (!clean || /^bot\b/i.test(clean)) return null;
    const key = normalizePlayerKey(clean);
    const existing = state.playerLedger[key];
    const now = Date.now();
    if (!existing) {
      const colorIdx = Object.keys(state.playerLedger).length % AVATAR_COLORS.length;
      state.playerLedger[key] = {
        name: clean,
        chips: typeof chips === 'number' ? Math.max(0, Math.round(chips)) : 200000,
        lastSeen: now,
        lastRoom: roomLabel || 'Sảnh CLB',
        handsPlayed: 1,
        totalAdded: 0,
        totalWithdrawn: 0,
        color: AVATAR_COLORS[colorIdx]
      };
    } else {
      existing.name = clean;
      if (typeof chips === 'number') existing.chips = Math.max(0, Math.round(chips));
      existing.lastSeen = now;
      if (roomLabel) existing.lastRoom = roomLabel;
      if (incrementHand) existing.handsPlayed = (existing.handsPlayed || 0) + 1;
    }
    savePlayerLedger();
    return state.playerLedger[key];
  }

  function getLedgerChips(name, fallback = 200000) {
    const key = normalizePlayerKey(name);
    const entry = key ? state.playerLedger[key] : null;
    return entry && typeof entry.chips === 'number' ? Math.max(0, Math.round(entry.chips)) : fallback;
  }

  function syncLiveSeatsToLedger() {
    if (state.view !== 'room') return;
    const meta = state.roomKey ? getRoomMeta(state.roomKey) : null;
    const roomLabel = meta ? `${meta.game.name} • ${meta.room.label}` : null;
    const rdPlayers = state.round && state.round.players ? state.round.players : null;
    let changed = false;
    for (const s of state.seats) {
      if (!s.active || s.isBot) continue;
      const clean = String(s.name || '').trim();
      if (!clean || /^bot\b/i.test(clean)) continue;
      const key = normalizePlayerKey(clean);
      const ex = state.playerLedger[key];
      const inActiveHand = !!(rdPlayers && rdPlayers[s.id]);
      if (!ex) {
        // Only register players once they actually participate in a game hand
        if (inActiveHand) {
          recordPlayerPlayed(clean, s.chips, roomLabel, false);
          changed = true;
        }
      } else {
        if (ex.chips !== s.chips || (roomLabel && ex.lastRoom !== roomLabel)) {
          ex.name = clean;
          ex.chips = Math.max(0, Math.round(s.chips));
          if (roomLabel) ex.lastRoom = roomLabel;
          ex.lastSeen = Date.now();
          changed = true;
        }
      }
    }
    if (changed) savePlayerLedger();
  }

  function pushLog(text) {
    if (!text) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    state.gameLog.unshift({ time: `${hh}:${mm}:${ss}`, text: String(text) });
    if (state.gameLog.length > 50) state.gameLog.pop();
  }

  function openGameLogModal() {
    const body = document.getElementById('gameLogModalBody');
    if (!body) return;
    const mbBtn = (state.game === 'maubinh' && state.lastMbResult)
      ? `<div style="margin-bottom:10px;display:flex;justify-content:flex-end;"><button class="btn btn-primary btn-sm" id="btnLogOpenMbResult">📊 Mở bảng điểm Mậu Binh vừa rồi</button></div>`
      : '';
    const rows = state.gameLog.length
      ? state.gameLog.map(item => `
          <div class="gamelog-row">
            <span>${item.text}</span>
            <span class="gamelog-time">${item.time}</span>
          </div>
        `).join('')
      : `<div style="font-size:12.5px;color:var(--text-secondary);text-align:center;padding:18px 0;">Chưa có sự kiện nào trong bàn này.</div>`;
    body.innerHTML = `${mbBtn}<div class="gamelog-list">${rows}</div>`;
    document.getElementById('gameLogModal').classList.add('open');
  }

  function mySeatId() {
    return (Net && typeof Net.mySeatId === 'number') ? Net.mySeatId : 0;
  }

  function isGuest() {
    return Net && Net.mode === 'guest';
  }

  function isHostOnline() {
    return Net && Net.mode === 'host';
  }

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.playerName) state.playerName = String(saved.playerName).slice(0, 16);
        if (saved.theme) state.theme = saved.theme;
        if (typeof saved.deck4Color === 'boolean') state.deck4Color = saved.deck4Color;
      }
    } catch (_) {}
    loadPlayerLedger();
  }

  function savePersisted() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        playerName: state.playerName,
        theme: state.theme,
        deck4Color: state.deck4Color
      }));
    } catch (_) {}
    syncLiveSeatsToLedger();
  }

  function resetHumanReady() {
    state.seats.forEach(s => {
      if (s.active && s.chips >= state.baseBet) s.ready = !!s.isBot;
      else s.ready = false;
    });
  }

  function stopAutoNextTimer() {
    if (state.autoNextTicker) {
      clearInterval(state.autoNextTicker);
      state.autoNextTicker = null;
    }
    state.autoNextEndsAt = null;
  }

  function cancelAutoNextForLeave() {
    stopAutoNextTimer();
    state.someoneLeftSinceHand = true;
    resetHumanReady();
  }

  function ensureAutoNextTicker() {
    if (state.autoNextTicker) return;
    state.autoNextTicker = setInterval(() => {
      if (state.view !== 'room' || !state.autoNextEndsAt) {
        stopAutoNextTimer();
        return;
      }
      const leftMs = state.autoNextEndsAt - Date.now();
      const sec = Math.max(0, Math.ceil(leftMs / 1000));
      const secEl = document.getElementById('autoNextSec');
      if (secEl) secEl.textContent = `${sec}s`;
      const btnEl = document.getElementById('autoNextBtnLabel');
      if (btnEl) btnEl.textContent = `⏱ Ván mới sau ${sec}s`;

      if (leftMs <= 0) {
        stopAutoNextTimer();
        if (!isGuest()) {
          const activeSeats = state.seats.filter(x => x.active);
          if (
            (!state.round || state.round.phase === 'showdown') &&
            !state.someoneLeftSinceHand &&
            activeSeats.length >= 2 &&
            activeSeats.every(x => x.chips >= state.baseBet)
          ) {
            activeSeats.forEach(x => { x.ready = true; });
            startNewHand();
          } else {
            resetHumanReady();
            renderAll();
          }
        }
      }
    }, 250);
  }

  function onHandFinished() {
    if (isGuest()) return;
    const activeSeats = state.seats.filter(s => s.active);
    const canAutoNext =
      !state.someoneLeftSinceHand &&
      activeSeats.length >= 2 &&
      activeSeats.every(s => s.chips >= state.baseBet);
    if (canAutoNext) {
      activeSeats.forEach(s => { s.ready = true; });
      state.autoNextEndsAt = Date.now() + 5000;
      ensureAutoNextTicker();
    } else {
      stopAutoNextTimer();
      resetHumanReady();
    }
  }

  function stopMbTimer() {
    if (state.mbTimerInterval) {
      clearInterval(state.mbTimerInterval);
      state.mbTimerInterval = null;
    }
  }

  function stopRebuyTicker() {
    if (state.rebuyTicker) {
      clearInterval(state.rebuyTicker);
      state.rebuyTicker = null;
    }
  }

  function syncRebuyTimers() {
    if (state.view !== 'room') { stopRebuyTicker(); return; }
    const betweenHands = !state.round || state.round.phase === 'showdown';
    const now = Date.now();
    let anyBroke = false;

    if (!isGuest()) {
      for (const s of state.seats) {
        if (!s.active) { s.rebuyEndsAt = null; continue; }
        if (betweenHands && s.chips < state.baseBet) {
          s.ready = false;
          if (!s.rebuyEndsAt) s.rebuyEndsAt = now + 30000;
          anyBroke = true;
        } else if (s.chips >= state.baseBet) {
          s.rebuyEndsAt = null;
        }
      }
    } else {
      anyBroke = state.seats.some(s => s.active && s.rebuyEndsAt);
    }

    if (anyBroke) ensureRebuyTicker();
    else stopRebuyTicker();
  }

  function ensureRebuyTicker() {
    if (state.rebuyTicker) return;
    state.rebuyTicker = setInterval(() => {
      if (state.view !== 'room') { stopRebuyTicker(); return; }
      const now = Date.now();
      let stillAny = false;
      const expiredSeats = [];

      state.seats.forEach(s => {
        if (!s.active || !s.rebuyEndsAt) return;
        const sec = Math.max(0, Math.ceil((s.rebuyEndsAt - now) / 1000));
        stillAny = true;
        const cdEl = document.querySelector(`[data-rebuy-cd="${s.id}"]`);
        if (cdEl) {
          cdEl.textContent = `${sec}s`;
          cdEl.classList.toggle('urgent', sec <= 10);
        }
        const tagEl = document.querySelector(`[data-rebuy-tag="${s.id}"]`);
        if (tagEl) tagEl.textContent = `💸 HẾT CHIP (${sec}s)`;
        if (sec <= 0) expiredSeats.push(s);
      });

      if (!stillAny) { stopRebuyTicker(); return; }

      if (!isGuest() && expiredSeats.length) {
        let hostExpired = false;
        expiredSeats.forEach(s => {
          if (s.chips >= state.baseBet) { s.rebuyEndsAt = null; return; }
          if (s.id === mySeatId()) {
            hostExpired = true;
          } else if (s.isRemote) {
            const msg = `⏰ ${s.name} hết 30s chưa bơm chip — đã rời khỏi phòng.`;
            showToast(msg); Net.broadcastToast(msg);
            Net.kickSeat(s.id);
            cancelAutoNextForLeave();
          } else if (s.isBot) {
            const bName = s.name;
            s.active = false; s.isBot = false; s.ready = false; s.rebuyEndsAt = null;
            showToast(`⏰ ${bName} hết chip quá 30s — đã rời khỏi phòng.`);
            cancelAutoNextForLeave();
          }
        });
        if (hostExpired) {
          showToast('⏰ Hết 30s chưa bơm thêm chip — bạn đã rời khỏi phòng!');
          showLobby();
          return;
        }
        renderAll();
      }
    }, 500);
  }

  function clearTimers() {
    while (state.timers.length) clearTimeout(state.timers.pop());
    stopMbTimer();
    stopRebuyTicker();
    stopAutoNextTimer();
    state.animBusy = false;
  }

  function schedule(fn, ms) {
    const id = setTimeout(() => {
      state.timers = state.timers.filter(t => t !== id);
      fn();
    }, ms);
    state.timers.push(id);
    return id;
  }

  // =========================================================================
  // SANITIZED P2P STATE BROADCAST (HOST -> EACH GUEST)
  // =========================================================================
  function buildPayloadForSeat(targetSeatId) {
    let safeRound = null;
    if (state.round) {
      const rd = state.round;
      const safePlayers = {};
      for (const [k, p] of Object.entries(rd.players || {})) {
        const sid = Number(k);
        const isSelf = sid === targetSeatId;
        const isShowdown = rd.phase === 'showdown';

        if (rd.game === 'lieng') {
          const reveal = isSelf || !!p.shown;
          safePlayers[sid] = {
            ...p,
            cards: reveal ? p.cards : p.cards.map(() => null)
          };
        } else if (rd.game === 'bacay') {
          const reveal = isSelf || p.revealed || isShowdown;
          safePlayers[sid] = {
            ...p,
            cards: reveal ? p.cards : p.cards.map(() => null)
          };
        } else if (rd.game === 'maubinh') {
          const step = rd.revealStep || 0;
          // Compare order: Chi Đầu (step 1) -> Chi Giữa (step 2) -> Chi Cuối (step 3)
          const r1 = isSelf || isShowdown || step >= 1;
          const r2 = isSelf || isShowdown || step >= 2;
          const r3 = isSelf || isShowdown || step >= 3;
          safePlayers[sid] = {
            seatId: p.seatId,
            ready: p.ready,
            netChi: p.netChi,
            chiScores: p.chiScores || [0, 0, 0],
            tag: p.tag,
            tagClass: p.tagClass,
            all: (isSelf || isShowdown) ? p.all : [],
            chi1: r1 ? p.chi1 : [null, null, null],
            chi2: r2 ? p.chi2 : [null, null, null, null, null],
            chi3: r3 ? p.chi3 : [null, null, null, null, null]
          };
        } else if (isClimbingGame(rd.game)) {
          safePlayers[sid] = {
            seatId: p.seatId,
            passed: p.passed,
            tag: p.tag,
            tagClass: p.tagClass,
            cardCount: p.cards.length,
            cards: (isSelf || isShowdown) ? p.cards : p.cards.map(() => null)
          };
        } else if (rd.game === 'catte') {
          safePlayers[sid] = {
            seatId: p.seatId,
            tungs: p.tungs || 0,
            deadTung: !!p.deadTung,
            trickCard: (p.trickFaceUp || isShowdown) ? p.trickCard : (p.trickCard ? null : undefined),
            hasTrickCard: !!p.trickCard,
            trickFaceUp: !!p.trickFaceUp,
            tag: p.tag,
            tagClass: p.tagClass,
            cardCount: p.cards.length,
            cards: (isSelf || isShowdown) ? p.cards : p.cards.map(() => null)
          };
        }
      }

      safeRound = {
        game: rd.game,
        phase: rd.phase,
        revealStep: rd.revealStep || 0,
        arrangeEndsAt: rd.arrangeEndsAt || null,
        mbResult: rd.mbResult || null,
        trickNum: rd.trickNum || 0,
        leadSuit: rd.leadSuit || null,
        highestCard: rd.highestCard || null,
        highestOwner: rd.highestOwner ?? null,
        chungOwnerId: rd.chungOwnerId ?? null,
        order: rd.order,
        players: safePlayers,
        pot: rd.pot,
        currentBet: rd.currentBet,
        minRaise: rd.minRaise,
        turnIdx: rd.turnIdx,
        chuongId: rd.chuongId,
        mustInclude3S: rd.mustInclude3S,
        baoSamId: rd.baoSamId,
        canBaoSam: rd.canBaoSam,
        tableCombo: rd.tableCombo,
        tableOwnerId: rd.tableOwnerId,
        winners: rd.winners || [],
        jackpotTitle: rd.jackpotTitle || null,
        jackpotSub: rd.jackpotSub || null,
        banner: rd.banner
      };
    }

    return {
      roomKey: state.roomKey,
      game: state.game,
      theme: state.theme,
      baseBet: state.baseBet,
      dealerIdx: state.dealerIdx,
      chuongIdx: state.chuongIdx,
      handNumber: state.handNumber,
      autoNextEndsAt: state.autoNextEndsAt || null,
      seats: state.seats.map(s => ({
        id: s.id, name: s.name, chips: s.chips, active: s.active,
        isBot: s.isBot, isRemote: s.isRemote, ready: !!s.ready,
        rebuyEndsAt: s.rebuyEndsAt || null, avatar: s.avatar, color: s.color
      })),
      round: safeRound
    };
  }

  function syncOnline() {
    if (isHostOnline()) {
      Net.broadcastPersonalized(buildPayloadForSeat);
    }
  }

  function applyGuestState(payload) {
    if (!payload) return;
    const prevHand = state.handNumber;
    const prevGame = state.game;
    const prevRound = state.round;
    const prevChips = state.seats.map(s => s.chips);

    state.game = payload.game;
    state.theme = payload.theme;
    state.baseBet = payload.baseBet;
    state.dealerIdx = payload.dealerIdx;
    state.chuongIdx = payload.chuongIdx;
    state.handNumber = payload.handNumber;
    state.autoNextEndsAt = payload.autoNextEndsAt || null;
    if (state.autoNextEndsAt && state.autoNextEndsAt > Date.now()) ensureAutoNextTicker();
    else stopAutoNextTimer();
    state.seats = payload.seats;
    state.round = payload.round;

    const newHand = (prevHand !== state.handNumber || prevGame !== state.game) && state.round;
    if (newHand) {
      state.localSelectedTl.clear();
      state.localSelectedMb = null;
      state.mbUndoStack = [];
      state.mbSuggestPreview = null;
      state.mbSubmitting = false;
    } else if (state.round && isClimbingGame(state.round.game)) {
      const myP = state.round.players && state.round.players[mySeatId()];
      if (myP && myP.cards) {
        const valid = new Set(myP.cards.filter(Boolean).map(c => c.id));
        state.localSelectedTl.forEach(id => { if (!valid.has(id)) state.localSelectedTl.delete(id); });
      }
    }

    if (state.round && state.round.game === 'maubinh') {
      const myP = state.round.players && state.round.players[mySeatId()];
      if (myP && myP.ready) state.mbSubmitting = false;
      if (state.round.phase === 'arranging' && state.round.arrangeEndsAt) {
        MauBinhEngine.ensureClientTimer();
      } else {
        stopMbTimer();
      }
      if (state.round.mbResult) state.lastMbResult = state.round.mbResult;
      if (state.round.phase === 'showdown' && prevRound && prevRound.phase !== 'showdown' && state.leaveAfterHand) {
        state.leaveAfterHand = false;
        showToast('🚪 Đã hoàn tất ván — Đang rời bàn về Sảnh...');
        setTimeout(() => showLobby(), 2800);
      }
    } else {
      stopMbTimer();
    }

    renderAll(false);

    // Trigger visual FX for Guest
    if (newHand && state.round && state.round.order) {
      if (prevRound && prevRound.order) FX.collectCards(prevRound.order);
      const perSeat = (state.game === 'lieng' || state.game === 'bacay') ? 3 : 4;
      setTimeout(() => FX.dealCards(state.round.order, perSeat), prevRound ? 180 : 30);
    }
    if (state.round && prevRound && state.round.game === prevRound.game) {
      if (state.round.game === 'lieng') {
        state.round.order.forEach(sid => {
          const curP = state.round.players[sid];
          const oldP = prevRound.players?.[sid];
          if (!curP || !oldP) return;
          if (curP.folded && !oldP.folded) { FX.foldCard(sid); SFX.fold(); }
          else if ((curP.bet || 0) > (oldP.bet || 0)) {
            FX.betChip(sid, curP.bet - oldP.bet);
            if (curP.allIn) SFX.allIn();
            else if (curP.tag && curP.tag.startsWith('TỐ')) SFX.raise();
            else SFX.call();
          } else if (curP.tag === 'XEM' && oldP.tag !== 'XEM') {
            SFX.check();
          }
        });
      }
      if (isClimbingGame(state.round.game) && state.round.tableCombo && (!prevRound.tableCombo || prevRound.tableOwnerId !== state.round.tableOwnerId || prevRound.tableCombo.label !== state.round.tableCombo.label)) {
        FX.playCards(state.round.tableOwnerId, state.round.tableCombo.cards.length);
        SFX.card();
      }
      if (state.round.game === 'maubinh' && state.round.phase === 'comparing' && state.round.revealStep !== prevRound.revealStep && state.round.revealStep >= 1 && state.round.revealStep <= 3) {
        SFX.card();
        // Step 1 = Chi Đầu (index 0), Step 2 = Chi Giữa (index 1), Step 3 = Chi Cuối (index 2)
        const idx = state.round.revealStep - 1;
        (state.round.order || []).forEach(sid => {
          const sc = state.round.players?.[sid]?.chiScores?.[idx] || 0;
          if (sc !== 0) FX.floatAmount(sid, sc * state.baseBet);
        });
      }
      // Showdown winners payout burst + Jackpot splash
      if (state.round.phase === 'showdown' && prevRound.phase !== 'showdown') {
        (state.round.winners || []).forEach(wid => {
          const delta = (state.seats[wid]?.chips || 0) - (prevChips[wid] || 0);
          if (state.round.game === 'lieng') {
            FX.collectAllChipsToWinner(state.round.order, wid, delta > 0 ? delta : 0);
          } else {
            FX.awardWin(wid, delta > 0 ? delta : 0);
          }
        });
        if (state.round.jackpotTitle) {
          FX.jackpotSplash(state.round.jackpotTitle, state.round.jackpotSub || '');
        } else {
          SFX.win();
        }
      }
    }
  }

  // =========================================================================
  // CARD HTML RENDERER
  // =========================================================================
  function renderCardHTML(card, opts = {}) {
    const { mini = false, hero = false, faceDown = false, selected = false, playable = false, extraClass = '', dataAttr = '' } = opts;
    if (faceDown || !card) {
      return `<div class="card back ${mini ? 'mini' : ''} ${hero ? 'hero-card' : ''} ${extraClass}" ${dataAttr}></div>`;
    }
    const isRed = R.SUIT_RED[card.suit];
    const sym = R.SUIT_SYMBOL[card.suit];
    const rk = R.RANK_LABEL[card.rank];
    return `
      <div class="card suit-${card.suit} ${isRed ? 'red' : ''} ${mini ? 'mini' : ''} ${hero ? 'hero-card' : ''} ${selected ? 'selected' : ''} ${playable ? 'playable' : ''} ${extraClass}" ${dataAttr}>
        <div class="card-corner">
          <span class="c-rank">${rk}</span>
          <span class="c-suit-sm">${sym}</span>
        </div>
        <div class="c-center">${sym}</div>
      </div>
    `;
  }

  // =========================================================================
  // GAME 1: LIÊNG ENGINE (Up to 6 Players)
  // =========================================================================
  const LiengEngine = {
    startHand() {
      if (isGuest()) return;
      clearTimers();
      const prevOrder = state.round && state.round.order ? state.round.order.slice() : null;
      const eligible = state.seats.filter(s => s.active && s.chips >= state.baseBet);
      if (eligible.length < 2) {
        showToast('Cần ít nhất 2 người đủ chip (≥ tiền sàn). Mở "Cấp Chip" để nạp thêm!');
        state.round = null;
        renderAll();
        return;
      }
      state.handNumber++;
      const deck = R.shuffle(R.createDeck52());
      const players = {};
      const order = eligible.map(s => s.id);
      const nextDealerPos = order.findIndex(id => id > state.dealerIdx);
      state.dealerIdx = nextDealerPos >= 0 ? order[nextDealerPos] : order[0];

      let pot = 0;
      for (const seat of eligible) {
        const ante = Math.min(seat.chips, state.baseBet);
        seat.chips -= ante;
        pot += ante;
        players[seat.id] = {
          seatId: seat.id,
          cards: [deck.pop(), deck.pop(), deck.pop()],
          bet: ante,
          totalPut: ante,
          folded: false,
          allIn: seat.chips === 0,
          acted: false,
          shown: false,
          tag: `Sàn ${fmtChips(ante)}`,
          tagClass: 'tag-info'
        };
      }
      const firstIdx = (order.indexOf(state.dealerIdx) + 1) % order.length;
      state.round = {
        game: 'lieng', phase: 'betting', winByFold: false, order, players, pot,
        currentBet: state.baseBet, minRaise: state.baseBet,
        turnIdx: order[firstIdx], winners: [],
        banner: `Ván #${state.handNumber} • Tiền sàn ${fmtChips(state.baseBet)} • Lượt của ${state.seats[order[firstIdx]].name}`
      };
      state.localRaiseAmount = state.baseBet * 2;
      state.animBusy = true;
      SFX.chip(); savePersisted(); renderAll();
      if (prevOrder) FX.collectCards(prevOrder);
      const dealStart = prevOrder ? 620 : 120;
      schedule(() => {
        order.forEach(sid => FX.betChip(sid, state.baseBet));
        FX.dealCards(order, 3);
      }, dealStart);
      schedule(() => {
        state.animBusy = false;
        this.checkBotTurn();
      }, dealStart + 1000);
    },

    activeNonFolded() { return state.round.order.filter(id => !state.round.players[id].folded); },

    nextActionableSeat(fromId) {
      const rd = state.round, idx = rd.order.indexOf(fromId);
      for (let step = 1; step <= rd.order.length; step++) {
        const candId = rd.order[(idx + step) % rd.order.length], p = rd.players[candId];
        if (!p.folded && !p.allIn && (!p.acted || p.bet < rd.currentBet)) return candId;
      }
      return null;
    },

    act(seatId, action, amount = 0) {
      if (isGuest()) {
        Net.sendToHost({ type: 'LIENG_ACT', action, amount });
        return;
      }
      const rd = state.round;
      if (!rd || rd.phase !== 'betting' || rd.turnIdx !== seatId || state.animBusy) return;
      const seat = state.seats[seatId], p = rd.players[seatId];
      state.animBusy = true;

      if (action === 'fold') {
        p.folded = true; p.acted = true; p.tag = 'ÚP BÀI'; p.tagClass = 'tag-fold'; SFX.fold(); FX.foldCard(seatId);
      } else if (action === 'check') {
        p.acted = true; p.tag = 'XEM'; p.tagClass = 'tag-info'; SFX.check();
      } else if (action === 'call') {
        const toCall = Math.max(0, rd.currentBet - p.bet), paid = Math.min(seat.chips, toCall);
        seat.chips -= paid; p.bet += paid; p.totalPut += paid; rd.pot += paid; p.acted = true;
        if (seat.chips === 0) { p.allIn = true; p.tag = 'ALL-IN'; p.tagClass = 'tag-allin'; SFX.allIn(); }
        else { p.tag = toCall === 0 ? 'XEM' : `THEO ${fmtChips(paid)}`; p.tagClass = 'tag-call'; if (toCall === 0) SFX.check(); else SFX.call(); }
        if (paid > 0) FX.betChip(seatId, paid);
      } else if (action === 'raise') {
        const maxPossible = seat.chips + p.bet;
        let req = Math.round(amount);
        if (req < maxPossible) req = Math.max(1000, Math.round(req / 1000) * 1000);
        const targetBet = Math.min(maxPossible, Math.max(rd.currentBet + rd.minRaise, req));
        const paid = Math.min(seat.chips, Math.max(0, targetBet - p.bet));
        seat.chips -= paid; p.bet += paid; p.totalPut += paid; rd.pot += paid;
        if (p.bet > rd.currentBet) {
          rd.minRaise = Math.max(state.baseBet, p.bet - rd.currentBet);
          rd.currentBet = p.bet;
          rd.order.forEach(id => { if (id !== seatId && !rd.players[id].folded && !rd.players[id].allIn) rd.players[id].acted = false; });
        }
        p.acted = true;
        if (seat.chips === 0) { p.allIn = true; p.tag = 'ALL-IN'; p.tagClass = 'tag-allin'; SFX.allIn(); }
        else { p.tag = `TỐ ${fmtChips(p.bet)}`; p.tagClass = 'tag-raise'; SFX.raise(); }
        if (paid > 0) FX.betChip(seatId, paid);
      }

      rd.banner = `${seat.name}: ${p.tag} • Pot ${fmtChips(rd.pot)}`;
      savePersisted();
      renderAll();

      // Deliberate ~1s pacing so players can clearly watch chips fly / fold sweep before next turn or showdown
      const waitMs = action === 'check' ? 650 : 1000;
      schedule(() => {
        state.animBusy = false;
        if (!state.round || state.round.phase !== 'betting') return;
        const alive = this.activeNonFolded();
        if (alive.length === 1) { this.finishByFold(alive[0]); return; }
        const nextId = this.nextActionableSeat(seatId);
        if (nextId === null) { this.showdown(); return; }

        rd.turnIdx = nextId;
        rd.banner = `Pot ${fmtChips(rd.pot)} • Lượt của ${state.seats[nextId].name}`;
        renderAll();
        this.checkBotTurn();
      }, waitMs);
    },

    finishByFold(winnerId) {
      const rd = state.round; rd.phase = 'showdown'; rd.winByFold = true; rd.turnIdx = -1; rd.winners = [winnerId];
      state.seats[winnerId].chips += rd.pot;
      rd.players[winnerId].tag = `THẮNG +${fmtChips(rd.pot)}`; rd.players[winnerId].tagClass = 'tag-win';
      rd.banner = `${state.seats[winnerId].name} thắng ${fmtChips(rd.pot)} chip (đối thủ úp bài)!`;
      onHandFinished();
      SFX.win(); savePersisted(); renderAll();
      FX.collectAllChipsToWinner(rd.order, winnerId, rd.pot);
    },

    showdown() {
      const rd = state.round; rd.phase = 'showdown'; rd.winByFold = false; rd.turnIdx = -1;
      const alive = this.activeNonFolded();
      let bestIds = [alive[0]];
      for (let i = 1; i < alive.length; i++) {
        const cmp = R.LiengRules.compareHands(rd.players[alive[i]].cards, rd.players[bestIds[0]].cards);
        if (cmp > 0) bestIds = [alive[i]]; else if (cmp === 0) bestIds.push(alive[i]);
      }
      const share = Math.floor(rd.pot / bestIds.length);
      bestIds.forEach(id => { state.seats[id].chips += share; });
      rd.winners = bestIds;
      alive.forEach(id => {
        rd.players[id].shown = true;
        const ev = R.LiengRules.evaluateHand(rd.players[id].cards);
        if (bestIds.includes(id)) { rd.players[id].tag = `${ev.label} • +${fmtChips(share)}`; rd.players[id].tagClass = 'tag-win'; }
        else { rd.players[id].tag = ev.label; rd.players[id].tagClass = 'tag-info'; }
      });
      const winNames = bestIds.map(id => state.seats[id].name).join(', ');
      const bestEv = R.LiengRules.evaluateHand(rd.players[bestIds[0]].cards);
      rd.banner = `🏆 ${winNames} thắng ${fmtChips(rd.pot)} với ${bestEv.label}!`;
      const isBig = bestEv.category >= 2 || rd.pot >= state.baseBet * 12;
      if (isBig) {
        rd.jackpotTitle = bestEv.category === 3 ? `NỔ SÁP! ${bestEv.label}` : bestEv.category === 2 ? `LIÊNG! ${bestEv.label}` : `BIG WIN +${fmtChips(rd.pot)}!`;
        rd.jackpotSub = `${winNames} thắng lớn!`;
      }
      onHandFinished();
      savePersisted(); renderAll();
      if (isBig) FX.jackpotSplash(rd.jackpotTitle, rd.jackpotSub);
      else SFX.win();
      bestIds.forEach(id => FX.collectAllChipsToWinner(rd.order, id, share));
    },

    showCards(seatId) {
      if (isGuest()) { Net.sendToHost({ type: 'LIENG_SHOW' }); return; }
      const rd = state.round;
      if (!rd || rd.game !== 'lieng' || rd.phase !== 'showdown') return;
      const p = rd.players[seatId];
      if (!p || p.shown || !p.cards || p.cards.length !== 3) return;
      p.shown = true;
      const ev = R.LiengRules.evaluateHand(p.cards);
      if (rd.winners && rd.winners.includes(seatId)) {
        p.tag = `${ev.label} • THẮNG +${fmtChips(rd.pot)}`;
        p.tagClass = 'tag-win';
      } else {
        p.tag = `👁 SHOW: ${ev.label}`;
        p.tagClass = 'tag-info';
      }
      const msg = `👁 ${state.seats[seatId].name} đã Show bài: ${ev.label}!`;
      showToast(msg);
      Net.broadcastToast(msg);
      pushLog(msg);
      SFX.card();
      renderAll();
    },

    checkBotTurn() {
      if (isGuest() || state.animBusy) return;
      const rd = state.round; if (!rd || rd.phase !== 'betting') return;
      const seat = state.seats[rd.turnIdx]; if (!seat || !seat.isBot) return;
      schedule(() => {
        if (!state.round || state.round.phase !== 'betting' || state.round.turnIdx !== seat.id) return;
        const p = rd.players[seat.id], ev = R.LiengRules.evaluateHand(p.cards), toCall = Math.max(0, rd.currentBet - p.bet);
        let str = ev.category === 3 ? 0.99 : ev.category === 2 ? 0.93 : ev.category === 1 ? 0.84 : (ev.points || 0) / 11;
        const rnd = Math.random();
        if (toCall === 0) {
          if (str > 0.68 && seat.chips > rd.minRaise && rnd < 0.72) this.act(seat.id, 'raise', rd.currentBet + state.baseBet * (str > 0.85 ? 3 : 2));
          else this.act(seat.id, 'check');
        } else {
          const potOdds = toCall / Math.max(1, rd.pot + toCall);
          if (str > 0.78 && seat.chips > toCall + rd.minRaise && rnd < 0.55) this.act(seat.id, 'raise', rd.currentBet + state.baseBet * 2);
          else if (str >= potOdds * 0.9 || (toCall <= state.baseBet * 2 && str > 0.35) || rnd < 0.14) this.act(seat.id, 'call');
          else this.act(seat.id, 'fold');
        }
      }, 1050 + Math.random() * 450);
    }
  };

  // =========================================================================
  // GAME 2: 3 CÂY ENGINE
  // =========================================================================
  const BaCayEngine = {
    startBetting() {
      if (isGuest()) return;
      clearTimers();
      const eligible = state.seats.filter(s => s.active && s.chips >= state.baseBet);
      if (eligible.length < 2) { showToast('Cần ít nhất 2 người đủ chip để chơi 3 Cây!'); state.round = null; renderAll(); return; }
      if (!eligible.some(s => s.id === state.chuongIdx)) state.chuongIdx = eligible[0].id;
      const players = {};
      for (const s of eligible) {
        const isChuong = s.id === state.chuongIdx;
        const botMult = [1, 1, 2, 2, 3][Math.floor(Math.random() * 5)];
        const bet = isChuong ? 0 : Math.min(s.chips, state.baseBet * (s.isBot ? botMult : 1));
        players[s.id] = { seatId: s.id, isChuong, bet, cards: [], revealed: false, tag: isChuong ? 'CẦM CHƯƠNG' : `Cược ${fmtChips(bet)}`, tagClass: isChuong ? 'tag-raise' : 'tag-info' };
      }
      state.round = {
        game: 'bacay', phase: 'betting', order: eligible.map(s => s.id), players, chuongId: state.chuongIdx, winners: [],
        banner: `${state.seats[state.chuongIdx].name} Cầm Chương • Con chọn mức cược rồi bấm Chia Bài`
      };
      renderAll();
    },

    setBet(seatId, mult) {
      if (isGuest()) {
        Net.sendToHost({ type: 'BACAY_BET', mult });
        return;
      }
      const rd = state.round; if (!rd || rd.phase !== 'betting') return;
      const p = rd.players[seatId]; if (!p || p.isChuong) return;
      const safeMult = Math.max(1, Math.min(10, Number(mult) || 1));
      p.bet = Math.min(state.seats[seatId].chips, state.baseBet * safeMult);
      p.tag = `Cược ${fmtChips(p.bet)}`;
      FX.betChip(seatId, p.bet);
      SFX.chip(); renderAll();
    },

    dealCards() {
      if (isGuest()) return;
      const rd = state.round; if (!rd || rd.phase !== 'betting') return;
      state.handNumber++;
      const deck = R.shuffle(R.createDeck36());
      rd.order.forEach(id => { rd.players[id].cards = [deck.pop(), deck.pop(), deck.pop()]; rd.players[id].revealed = false; });
      rd.phase = 'dealt';
      rd.banner = `Ván #${state.handNumber} • Đã chia 3 lá (bộ 36 lá A–9) • Bấm "Lật Bài & So Điểm"`;
      renderAll();
      rd.order.forEach(id => { if (!rd.players[id].isChuong) FX.betChip(id, rd.players[id].bet); });
      FX.dealCards(rd.order, 3);
    },

    showdown() {
      if (isGuest()) return;
      const rd = state.round; if (!rd || rd.phase !== 'dealt') return;
      rd.phase = 'showdown';
      const chuongSeat = state.seats[rd.chuongId], chuongP = rd.players[rd.chuongId], chuongEv = R.BaCayRules.evaluateHand(chuongP.cards);
      chuongP.revealed = true;
      let chuongNet = 0, winners = [], nextChuongCandidate = null;
      const payouts = {};
      rd.order.forEach(id => {
        if (id === rd.chuongId) return;
        const p = rd.players[id], seat = state.seats[id]; p.revealed = true;
        const ev = R.BaCayRules.evaluateHand(p.cards), cmp = R.BaCayRules.compareHands(p.cards, chuongP.cards);
        if (cmp > 0) {
          const actual = Math.min(chuongSeat.chips, p.bet);
          chuongSeat.chips -= actual; seat.chips += actual; chuongNet -= actual; winners.push(id); payouts[id] = actual;
          p.tag = `${ev.label} • +${fmtChips(actual)}`; p.tagClass = 'tag-win';
          if (ev.isTen && (!nextChuongCandidate || R.BaCayRules.compareHands(p.cards, rd.players[nextChuongCandidate].cards) > 0)) nextChuongCandidate = id;
        } else {
          const actual = Math.min(seat.chips, p.bet);
          seat.chips -= actual; chuongSeat.chips += actual; chuongNet += actual; payouts[id] = -actual;
          p.tag = `${ev.label} • -${fmtChips(actual)}`; p.tagClass = 'tag-fold';
        }
      });
      payouts[rd.chuongId] = chuongNet;
      chuongP.tag = `${chuongEv.label} • ${chuongNet >= 0 ? '+' : ''}${fmtChips(chuongNet)}`;
      chuongP.tagClass = chuongNet >= 0 ? 'tag-win' : 'tag-fold';
      if (chuongNet >= 0) winners.push(rd.chuongId);
      rd.winners = winners;
      let rotateMsg = '';
      if (nextChuongCandidate !== null) {
        state.chuongIdx = nextChuongCandidate;
        rotateMsg = ` • ${state.seats[nextChuongCandidate].name} được 10 điểm → Cầm Chương ván sau!`;
        rd.jackpotTitle = '10 ĐIỂM (MƯỜI TỊT)!';
        rd.jackpotSub = `${state.seats[nextChuongCandidate].name} lên Cầm Chương!`;
      } else if (chuongEv.points === 10) {
        rd.jackpotTitle = 'CHƯƠNG 10 ĐIỂM!';
        rd.jackpotSub = `${chuongSeat.name} càn quét cả bàn!`;
      }
      rd.banner = `Chương (${chuongSeat.name}): ${chuongEv.label} (${chuongNet >= 0 ? '+' : ''}${fmtChips(chuongNet)})${rotateMsg}`;
      onHandFinished();
      savePersisted(); renderAll();
      if (rd.jackpotTitle) FX.jackpotSplash(rd.jackpotTitle, rd.jackpotSub);
      else SFX.win();
      Object.entries(payouts).forEach(([sid, delta]) => {
        if (delta > 0) FX.awardWin(Number(sid), delta);
        else if (delta < 0) FX.floatAmount(Number(sid), delta);
      });
    }
  };

  // =========================================================================
  // GAME 3: MẬU BINH ENGINE (GDD F-02 → F-10 / QA-01 → QA-11)
  // =========================================================================
  const MauBinhEngine = {
    ARRANGE_SECONDS: 45,

    getRemainingSec() {
      const rd = state.round;
      if (!rd || rd.game !== 'maubinh' || rd.phase !== 'arranging' || !rd.arrangeEndsAt) return 0;
      return Math.max(0, Math.ceil((rd.arrangeEndsAt - Date.now()) / 1000));
    },

    ensureClientTimer() {
      stopMbTimer();
      state.mbTimerInterval = setInterval(() => {
        const rd = state.round;
        if (!rd || rd.game !== 'maubinh' || rd.phase !== 'arranging' || !rd.arrangeEndsAt) {
          stopMbTimer();
          return;
        }
        const sec = this.getRemainingSec();
        const el = document.getElementById('mbTimerPill');
        if (el) {
          el.textContent = sec <= 10 ? `🔥 ${sec}s (Sắp hết giờ!)` : `⏱ ${sec}s`;
          el.classList.toggle('urgent', sec <= 10);
        }
        if (sec <= 0 && !isGuest()) {
          stopMbTimer();
          this.handleTimeout();
        }
      }, 250);
    },

    _snapshot(p) {
      return {
        chi1: p.chi1.map(c => c.id),
        chi2: p.chi2.map(c => c.id),
        chi3: p.chi3.map(c => c.id)
      };
    },

    _pushLocalUndo() {
      const rd = state.round, sid = mySeatId();
      const p = rd && rd.players && rd.players[sid];
      if (!p || !p.chi1) return;
      state.mbUndoStack.push(this._snapshot(p));
      if (state.mbUndoStack.length > 20) state.mbUndoStack.shift();
    },

    startHand() {
      if (isGuest()) return;
      clearTimers();
      const prevOrder = state.round && state.round.order ? state.round.order.slice() : null;
      const eligible = state.seats.filter(s => s.active && s.chips >= state.baseBet);
      if (eligible.length < 2) { showToast('Cần ít nhất 2 người đủ chip để chơi Mậu Binh!'); state.round = null; renderAll(); return; }
      state.handNumber++;
      const activeList = eligible.slice(0, 4), deck = R.shuffle(R.createDeck52()), players = {};
      activeList.forEach(seat => {
        const hand13 = deck.splice(0, 13);
        const arranged = seat.isBot
          ? R.MauBinhRules.autoArrange(hand13)
          : { chi1: hand13.slice(0, 3), chi2: hand13.slice(3, 8), chi3: hand13.slice(8, 13) };
        players[seat.id] = {
          seatId: seat.id, all: hand13, chi1: arranged.chi1, chi2: arranged.chi2, chi3: arranged.chi3,
          ready: seat.isBot, netChi: 0,
          tag: seat.isBot ? 'Đã chốt ✓' : 'Đang xếp bài...', tagClass: seat.isBot ? 'tag-call' : 'tag-raise'
        };
      });
      state.localSelectedMb = null;
      state.mbUndoStack = [];
      state.mbSuggestPreview = null;
      state.mbSubmitting = false;
      state.leaveAfterHand = false;

      state.round = {
        game: 'maubinh',
        phase: 'arranging',
        revealStep: 0,
        arrangeEndsAt: Date.now() + this.ARRANGE_SECONDS * 1000,
        mbResult: null,
        order: activeList.map(s => s.id),
        players,
        winners: [],
        banner: `Mậu Binh Ván #${state.handNumber} • Xếp 3 Chi trong 45s • ${fmtChips(state.baseBet)}/Chi`
      };
      this.ensureClientTimer();
      renderAll();
      if (prevOrder) FX.collectCards(prevOrder);
      setTimeout(() => FX.dealCards(state.round.order, 4), prevOrder ? 180 : 30);
    },

    clickCard(chiKey, idx) {
      const rd = state.round;
      const sid = mySeatId();
      const p = rd && rd.players && rd.players[sid];
      if (!rd || rd.phase !== 'arranging' || !p || p.ready || state.mbSubmitting) return;
      if (!state.localSelectedMb) {
        state.localSelectedMb = { chi: chiKey, idx };
        SFX.card();
        renderAll(false);
      } else {
        const prev = state.localSelectedMb;
        state.localSelectedMb = null;
        if (prev.chi === chiKey && prev.idx === idx) {
          renderAll(false);
          return;
        }
        this.swapCards(sid, prev, { chi: chiKey, idx });
      }
    },

    swapCards(seatId, from, to) {
      const rd = state.round;
      if (!rd || rd.phase !== 'arranging' || !rd.players[seatId]) return;
      const p = rd.players[seatId];
      if (p.ready || (seatId === mySeatId() && state.mbSubmitting)) return;
      if (seatId === mySeatId()) {
        this._pushLocalUndo();
        state.mbSuggestPreview = null;
      }
      if (isGuest()) { Net.sendToHost({ type: 'MB_SWAP', from, to }); return; }
      if (!p[from.chi] || !p[to.chi] || !p[from.chi][from.idx] || !p[to.chi][to.idx]) return;
      const tmp = p[from.chi][from.idx];
      p[from.chi][from.idx] = p[to.chi][to.idx];
      p[to.chi][to.idx] = tmp;
      p.ready = false;
      p.tag = 'Đang xếp bài...'; p.tagClass = 'tag-raise';
      SFX.card(); renderAll();
    },

    applyLayoutByIds(seatId, layout) {
      if (isGuest()) { Net.sendToHost({ type: 'MB_SET_LAYOUT', layout }); return; }
      const rd = state.round;
      if (!rd || rd.phase !== 'arranging' || !rd.players[seatId]) return;
      const p = rd.players[seatId];
      if (p.ready || !layout) return;
      const byId = new Map(p.all.map(c => [c.id, c]));
      const c1 = (layout.chi1 || []).map(id => byId.get(id)).filter(Boolean);
      const c2 = (layout.chi2 || []).map(id => byId.get(id)).filter(Boolean);
      const c3 = (layout.chi3 || []).map(id => byId.get(id)).filter(Boolean);
      const uniq = new Set([...c1, ...c2, ...c3].map(c => c.id));
      if (c1.length === 3 && c2.length === 5 && c3.length === 5 && uniq.size === 13) {
        p.chi1 = c1; p.chi2 = c2; p.chi3 = c3;
        p.tag = 'Đang xếp bài...'; p.tagClass = 'tag-raise';
        SFX.card(); renderAll();
      }
    },

    undoLocal() {
      const rd = state.round, sid = mySeatId();
      const p = rd && rd.players && rd.players[sid];
      if (!rd || rd.phase !== 'arranging' || !p || p.ready || state.mbSubmitting) return;
      if (!state.mbUndoStack.length) { showToast('Không còn bước trước để hoàn tác.'); return; }
      const prev = state.mbUndoStack.pop();
      state.localSelectedMb = null;
      state.mbSuggestPreview = null;
      this.applyLayoutByIds(sid, prev);
      showToast('↩ Đã hoàn tác 1 bước');
    },

    openSuggestPreview() {
      const rd = state.round, sid = mySeatId();
      const p = rd && rd.players && rd.players[sid];
      if (!rd || rd.phase !== 'arranging' || !p || p.ready || state.mbSubmitting) return;
      const arr = R.MauBinhRules.autoArrange(p.all);
      const val = R.MauBinhRules.validateArrangement(arr.chi1, arr.chi2, arr.chi3);
      state.mbSuggestPreview = {
        chi1: arr.chi1, chi2: arr.chi2, chi3: arr.chi3,
        e1: val.e1, e2: val.e2, e3: val.e3
      };
      SFX.card();
      renderHeroTray();
    },

    dismissSuggestPreview() {
      state.mbSuggestPreview = null;
      renderHeroTray();
    },

    applySuggestion(seatId) {
      const rd = state.round;
      const p = rd && rd.players && rd.players[seatId];
      if (!rd || rd.phase !== 'arranging' || !p || p.ready) return;
      if (seatId === mySeatId()) {
        if (state.mbSubmitting) return;
        this._pushLocalUndo();
        state.mbSuggestPreview = null;
        state.localSelectedMb = null;
      }
      if (isGuest()) { Net.sendToHost({ type: 'MB_AUTO' }); return; }
      const arr = R.MauBinhRules.autoArrange(p.all);
      p.chi1 = arr.chi1; p.chi2 = arr.chi2; p.chi3 = arr.chi3;
      if (seatId === 0) showToast('✓ Đã áp dụng gợi ý xếp bài hợp lệ!');
      SFX.card(); renderAll();
    },

    autoSort(seatId) {
      this.applySuggestion(seatId);
    },

    swapMidBot(seatId) {
      const rd = state.round;
      const p = rd && rd.players && rd.players[seatId];
      if (!rd || rd.phase !== 'arranging' || !p || p.ready) return;
      if (seatId === mySeatId()) {
        if (state.mbSubmitting) return;
        this._pushLocalUndo();
        state.mbSuggestPreview = null;
        state.localSelectedMb = null;
      }
      if (isGuest()) { Net.sendToHost({ type: 'MB_SWAP_23' }); return; }
      const tmp = p.chi2; p.chi2 = p.chi3; p.chi3 = tmp;
      SFX.card(); renderAll();
    },

    isArrangementValid(p) {
      if (!p || !p.chi1 || !p.chi2 || !p.chi3) return { ok: false, reason: 'Thiếu lá bài' };
      if (p.chi1.length !== 3 || p.chi2.length !== 5 || p.chi3.length !== 5) return { ok: false, reason: 'Chưa đủ 13 lá (3-5-5)' };
      const val = R.MauBinhRules.validateArrangement(p.chi1, p.chi2, p.chi3);
      const sp = R.MauBinhRules.checkSpecial(p.all, p.chi1, p.chi2, p.chi3);
      if (val.isLung && !sp) return { ok: false, reason: 'Binh lủng — Chi cuối phải ≥ Chi giữa ≥ Chi đầu' };
      return { ok: true, reason: '' };
    },

    lockHand(seatId) {
      const rd = state.round;
      const p = rd && rd.players && rd.players[seatId];
      if (!rd || rd.phase !== 'arranging' || !p || p.ready) return;
      if (seatId === mySeatId() && state.mbSubmitting) return;
      if (!p.chi1 || p.chi1.length !== 3 || !p.chi2 || p.chi2.length !== 5 || !p.chi3 || p.chi3.length !== 5) return;

      if (isGuest()) {
        state.mbSubmitting = true;
        state.mbSuggestPreview = null;
        state.localSelectedMb = null;
        renderAll(false);
        Net.sendToHost({ type: 'MB_READY' });
        showToast('⏳ Đang gửi chốt bài...');
        return;
      }

      p.ready = true;
      p.tag = 'Đã chốt ✓';
      p.tagClass = 'tag-call';
      state.mbSuggestPreview = null;
      state.localSelectedMb = null;
      SFX.chip();

      if (rd.order.every(id => rd.players[id].ready)) {
        stopMbTimer();
        this.finishAndScore();
      } else {
        renderAll();
      }
    },

    markReady(seatId) {
      this.lockHand(seatId);
    },

    handleTimeout() {
      if (isGuest()) return;
      const rd = state.round;
      if (!rd || rd.phase !== 'arranging') return;
      const autoNotes = [];
      rd.order.forEach(id => {
        const p = rd.players[id];
        if (p.ready) return;
        const check = this.isArrangementValid(p);
        p.ready = true;
        p.tag = check.ok ? 'Tự chốt (hết giờ)' : 'Binh lủng (hết giờ)';
        p.tagClass = check.ok ? 'tag-call' : 'tag-fold';
        autoNotes.push(`${state.seats[id].name}: ${check.ok ? 'tự chốt' : 'binh lủng'}`);
      });
      if (autoNotes.length) {
        const msg = `⏰ Hết giờ xếp bài! ${autoNotes.join(' • ')}`;
        showToast(msg);
        Net.broadcastToast(msg);
      }
      this.finishAndScore();
    },

    finishAndScore() {
      if (isGuest()) return;
      const rd = state.round; if (!rd || rd.phase !== 'arranging') return;
      stopMbTimer();
      rd.phase = 'comparing';
      rd.revealStep = 0;
      state.localSelectedMb = null;
      state.mbSuggestPreview = null;
      state.mbSubmitting = false;

      // Precompute pairwise per-chi scores and full F-08 breakdown
      const netChiMap = {};
      const perChiMap = {};
      const pairBreakdown = {};
      rd.order.forEach(id => {
        netChiMap[id] = 0;
        perChiMap[id] = [0, 0, 0]; // [chi1, chi2, chi3]
        pairBreakdown[id] = [];
      });

      for (let i = 0; i < rd.order.length; i++) {
        for (let j = i + 1; j < rd.order.length; j++) {
          const idA = rd.order[i], idB = rd.order[j];
          const res = R.MauBinhRules.scoreMatchup(rd.players[idA], rd.players[idB]);
          netChiMap[idA] += res.total;
          netChiMap[idB] -= res.total;
          for (let c = 0; c < 3; c++) {
            perChiMap[idA][c] += (res.chiResults[c] || 0);
            perChiMap[idB][c] -= (res.chiResults[c] || 0);
          }
          pairBreakdown[idA].push({
            oppId: idB,
            oppName: state.seats[idB].name,
            chi3: res.chiResults[2] || 0,
            chi2: res.chiResults[1] || 0,
            chi1: res.chiResults[0] || 0,
            total: res.total,
            note: res.note || ''
          });
          pairBreakdown[idB].push({
            oppId: idA,
            oppName: state.seats[idA].name,
            chi3: -(res.chiResults[2] || 0),
            chi2: -(res.chiResults[1] || 0),
            chi1: -(res.chiResults[0] || 0),
            total: -res.total,
            note: res.note || ''
          });
        }
      }

      rd.order.forEach(id => {
        rd.players[id].chiScores = perChiMap[id];
      });

      // GDD F-07: Compare in order Chi Cuối (step 1, idx 2) -> Chi Giữa (step 2, idx 1) -> Chi Đầu (step 3, idx 0)
      const runStep = (stepNum, chiIdx, title) => {
        if (!state.round || state.round !== rd) return;
        rd.revealStep = stepNum;
        rd.banner = title;
        rd.order.forEach(id => {
          const p = rd.players[id];
          const v = R.MauBinhRules.validateArrangement(p.chi1, p.chi2, p.chi3);
          const ev = chiIdx === 2 ? v.e3 : chiIdx === 1 ? v.e2 : v.e1;
          const sc = p.chiScores[chiIdx];
          p.tag = v.isLung ? 'BINH LỦNG' : `${ev.label} (${sc >= 0 ? '+' : ''}${sc} chi)`;
          p.tagClass = sc > 0 ? 'tag-win' : sc < 0 ? 'tag-fold' : 'tag-info';
        });
        SFX.card();
        renderAll();
        rd.order.forEach(id => {
          const sc = rd.players[id].chiScores[chiIdx];
          if (sc !== 0) FX.floatAmount(id, sc * state.baseBet);
        });
      };

      // Step 1: Chi Đầu (3 lá)
      runStep(1, 0, '🃏 SO CHI ĐẦU (3 lá)...');

      // Step 2: Chi Giữa (5 lá)
      schedule(() => runStep(2, 1, '🃏 SO CHI GIỮA (5 lá)...'), 1900);

      // Step 3: Chi Cuối (5 lá)
      schedule(() => runStep(3, 2, '🃏 SO CHI CUỐI (5 lá)...'), 3800);

      // Step 4: Final Settlement (F-08 Kết quả)
      schedule(() => {
        if (!state.round || state.round !== rd) return;
        rd.phase = 'showdown';
        rd.revealStep = 4;
        let maxChi = -Infinity;
        const deltas = {};
        const playerSummaries = {};
        rd.order.forEach(id => {
          const netChi = netChiMap[id], deltaChips = netChi * state.baseBet;
          deltas[id] = deltaChips;
          state.seats[id].chips = Math.max(0, state.seats[id].chips + deltaChips);
          if (netChi > maxChi) maxChi = netChi;
          rd.players[id].netChi = netChi;
          rd.players[id].tag = `Tổng: ${netChi >= 0 ? '+' : ''}${netChi} chi (${deltaChips >= 0 ? '+' : ''}${fmtChips(deltaChips)})`;
          rd.players[id].tagClass = netChi > 0 ? 'tag-win' : netChi < 0 ? 'tag-fold' : 'tag-info';
          playerSummaries[id] = {
            seatId: id,
            name: state.seats[id].name,
            netChi,
            deltaChips,
            chiScores: perChiMap[id],
            pairs: pairBreakdown[id]
          };
        });
        rd.winners = rd.order.filter(id => netChiMap[id] === maxChi && maxChi > 0);
        rd.mbResult = {
          handNumber: state.handNumber,
          baseBet: state.baseBet,
          players: playerSummaries
        };
        state.lastMbResult = rd.mbResult;

        const hostPairs = pairBreakdown[0] || [];
        const lines = hostPairs.map(pr => `vs ${pr.oppName}: ${pr.total >= 0 ? '+' : ''}${pr.total} chi${pr.note ? ` (${pr.note})` : ''}`);
        rd.banner = lines.length ? `🏆 KẾT QUẢ: ${lines.join(' • ')}` : '🏆 Đã so 3 Chi hoàn tất!';
        pushLog(`Mậu Binh Ván #${state.handNumber}: ${rd.banner}`);

        // Detect Mậu Binh Ăn Trắng / Sập 3 Chi / Big Win (>= 10 chi)
        let jpTitle = null, jpSub = '';
        for (const id of rd.order) {
          const p = rd.players[id];
          const sp = R.MauBinhRules.checkSpecial(p.all, p.chi1, p.chi2, p.chi3);
          if (sp) { jpTitle = `MẬU BINH! ${sp.label}`; jpSub = `${state.seats[id].name} ăn trắng (+${sp.chiBonus} chi/nhà)`; break; }
        }
        if (!jpTitle) {
          const sapHit = Object.values(pairBreakdown).flat().find(pr => pr.note && pr.note.includes('Sập'));
          if (sapHit) { jpTitle = 'SẬP 3 CHI (x2)!'; jpSub = sapHit.note; }
          else if (maxChi >= 10) {
            const topW = rd.winners[0];
            jpTitle = `BIG WIN +${maxChi} CHI!`;
            jpSub = `${state.seats[topW]?.name || ''} (+${fmtChips(maxChi * state.baseBet)})`;
          }
        }
        rd.jackpotTitle = jpTitle;
        rd.jackpotSub = jpSub;

        onHandFinished();
        savePersisted(); renderAll();
        if (jpTitle) FX.jackpotSplash(jpTitle, jpSub);
        else SFX.win();
        Object.entries(deltas).forEach(([sid, d]) => {
          if (d > 0) FX.awardWin(Number(sid), d);
          else if (d < 0) FX.floatAmount(Number(sid), d);
        });

        // F-09: Leave after hand if queued
        if (state.leaveAfterHand) {
          state.leaveAfterHand = false;
          showToast('🚪 Đã hoàn tất ván — Đang rời bàn về Sảnh...');
          schedule(() => showLobby(), 2800);
        }
      }, 5700);
    },

    openResultModal(resObj = null) {
      const res = resObj || state.lastMbResult;
      if (!res) { showToast('Chưa có kết quả ván Mậu Binh nào.'); return; }
      const me = mySeatId();
      const mySum = res.players[me] || Object.values(res.players)[0];
      const titleEl = document.getElementById('mbResultModalTitle');
      const bodyEl = document.getElementById('mbResultModalBody');
      if (titleEl) titleEl.textContent = `📊 KẾT QUẢ MẬU BINH — VÁN #${res.handNumber}`;

      const fmtChi = (n) => (n === 0 ? 'Hòa (0)' : `${n > 0 ? '+' : ''}${n}`);
      const clsChi = (n) => n > 0 ? 'pos' : n < 0 ? 'neg' : '';

      const allRows = Object.values(res.players).map(ps => `
        <div class="mb-pair-row">
          <strong>${ps.name}${ps.seatId === me ? ' (Bạn)' : ''}</strong>
          <div class="mb-pair-chis">
            <span class="mb-pair-pill ${clsChi(ps.netChi)}">${ps.netChi === 0 ? 'Hòa (0 chi)' : `${ps.netChi > 0 ? '+' : ''}${ps.netChi} chi × ${fmtChips(res.baseBet)}`}</span>
            <span class="mb-pair-pill ${clsChi(ps.deltaChips)} tabular">= ${ps.deltaChips >= 0 ? '+' : ''}${fmtChips(ps.deltaChips)}</span>
          </div>
        </div>
      `).join('');

      const myPairsHTML = mySum && mySum.pairs.length
        ? mySum.pairs.map(pr => `
          <div class="mb-pair-row">
            <div>
              <strong>vs ${pr.oppName}</strong>
              ${pr.note ? `<div style="font-size:11px;color:var(--gold);margin-top:2px;">✨ ${pr.note}</div>` : ''}
            </div>
            <div class="mb-pair-chis">
              <span class="mb-pair-pill ${clsChi(pr.chi1)}">Đầu ${fmtChi(pr.chi1)}</span>
              <span class="mb-pair-pill ${clsChi(pr.chi2)}">Giữa ${fmtChi(pr.chi2)}</span>
              <span class="mb-pair-pill ${clsChi(pr.chi3)}">Cuối ${fmtChi(pr.chi3)}</span>
              <span class="mb-pair-pill ${clsChi(pr.total)}">= ${pr.total === 0 ? 'Hòa' : `${pr.total > 0 ? '+' : ''}${pr.total} chi`}</span>
            </div>
          </div>
        `).join('')
        : '<div style="font-size:12px;color:var(--text-secondary);">Bạn không tham gia ván này.</div>';

      bodyEl.innerHTML = `
        ${mySum ? `
          <div class="mb-res-summary">
            <div>
              <div style="font-size:11px;color:var(--text-secondary);">TỔNG RÒNG CỦA BẠN (${fmtChips(res.baseBet)}/Chi)</div>
              <div style="font-size:17px;font-weight:900;color:${mySum.netChi > 0 ? '#7af5be' : mySum.netChi < 0 ? '#ff99a2' : '#cbd5e1'};">
                ${mySum.netChi === 0 ? 'Hòa (0 chi = 0)' : `${mySum.netChi > 0 ? '+' : ''}${mySum.netChi} chi × ${fmtChips(res.baseBet)} = ${mySum.deltaChips >= 0 ? '+' : ''}${fmtChips(mySum.deltaChips)}`}
              </div>
            </div>
            <button class="btn btn-primary btn-sm" data-close-modal>Đóng</button>
          </div>
        ` : ''}
        <div style="font-size:11.5px;font-weight:800;color:var(--gold);margin:8px 0 6px;">SO CHI THEO TỪNG ĐỐI THỦ (ĐẦU → GIỮA → CUỐI)</div>
        <div class="mb-pair-list">${myPairsHTML}</div>
        <div style="font-size:11.5px;font-weight:800;color:var(--gold);margin:14px 0 6px;">BẢNG TỔNG KẾT CẢ BÀN</div>
        <div class="mb-pair-list">${allRows}</div>
      `;
      document.getElementById('mbResultModal').classList.add('open');
    }
  };

  // =========================================================================
  // GAME 4/5/6: CLIMBING ENGINE (TIẾN LÊN MIỀN NAM • TIẾN LÊN MIỀN BẮC • SÂM LỐC)
  // =========================================================================
  const TienLenEngine = {
    lastWinnerId: null,
    startHand() {
      if (isGuest()) return;
      clearTimers();
      const g = state.game;
      const rules = climbingRules(g);
      const isSam = g === 'samloc';
      const maxPlayers = isSam ? 5 : 4;
      const cardsPerHand = isSam ? 10 : 13;

      const prevOrder = state.round && state.round.order ? state.round.order.slice() : null;
      const eligible = state.seats.filter(s => s.active && s.chips >= state.baseBet);
      if (eligible.length < 2) { showToast('Cần ít nhất 2 người đủ chip để bắt đầu!'); state.round = null; renderAll(); return; }
      state.handNumber++;
      const activeList = eligible.slice(0, maxPlayers), deck = R.shuffle(R.createDeck52()), players = {};
      let holder3S = null;
      let lowestSamCard = null;
      let lowestSamSeat = activeList[0].id;

      activeList.forEach(seat => {
        const cards = rules.sortHand(deck.splice(0, cardsPerHand));
        if (!isSam && cards.some(c => c.rank === 3 && c.suit === 'S')) holder3S = seat.id;
        if (isSam && cards.length) {
          const c0 = cards[0];
          const val = R.SamLocRules.samRank(c0.rank) * 10 + (c0.suit === 'S' ? 0 : c0.suit === 'C' ? 1 : c0.suit === 'D' ? 2 : 3);
          if (lowestSamCard === null || val < lowestSamCard) {
            lowestSamCard = val;
            lowestSamSeat = seat.id;
          }
        }
        players[seat.id] = { seatId: seat.id, cards, passed: false, tag: `${cardsPerHand} lá`, tagClass: 'tag-info' };
      });

      let firstId = activeList[0].id, mustInclude3S = false;
      if (this.lastWinnerId !== null && players[this.lastWinnerId]) {
        firstId = this.lastWinnerId;
      } else if (!isSam && holder3S !== null) {
        firstId = holder3S;
        mustInclude3S = true;
      } else if (isSam) {
        firstId = lowestSamSeat;
      }

      state.localSelectedTl.clear();
      state.round = {
        game: g, phase: 'playing', order: activeList.map(s => s.id), players, turnIdx: firstId, mustInclude3S,
        baoSamId: null,
        canBaoSam: isSam,
        tableCombo: null, tableOwnerId: null, winners: [],
        banner: mustInclude3S
          ? `${state.seats[firstId].name} cầm 3♠ đi trước!`
          : (isSam ? `Sâm Lốc • ${state.seats[firstId].name} đi trước (có thể bấm ⚡ Báo Sâm)!` : `${state.seats[firstId].name} đi trước!`)
      };

      if (typeof rules.checkInstantWin === 'function') {
        for (const id of state.round.order) {
          const iw = rules.checkInstantWin(players[id].cards);
          if (iw) { this.finishInstantWin(id, iw); return; }
        }
      }

      state.animBusy = true;
      renderAll();
      if (prevOrder) FX.collectCards(prevOrder);
      const dealStart = prevOrder ? 620 : 100;
      schedule(() => FX.dealCards(state.round.order, 3), dealStart);
      schedule(() => {
        state.animBusy = false;
        this.checkBotTurn();
      }, dealStart + 950);
    },

    declareBaoSam(seatId) {
      if (isGuest()) { Net.sendToHost({ type: 'SAM_BAO' }); return; }
      const rd = state.round;
      if (!rd || rd.game !== 'samloc' || rd.phase !== 'playing' || !rd.canBaoSam || rd.baoSamId !== null) return;
      rd.baoSamId = seatId;
      rd.canBaoSam = false;
      rd.turnIdx = seatId;
      rd.tableCombo = null;
      rd.players[seatId].tag = '⚡ BÁO SÂM!';
      rd.players[seatId].tagClass = 'tag-allin';
      const msg = `⚡ ${state.seats[seatId].name} BÁO SÂM! Nếu về nhất không bị chặn → Ăn 20x mỗi nhà!`;
      rd.banner = msg;
      showToast(msg);
      Net.broadcastToast(msg);
      SFX.win();
      renderAll();
      this.checkBotTurn();
    },

    toggleSelectCard(cardId) {
      const rd = state.round; if (!rd || rd.phase !== 'playing') return;
      if (state.localSelectedTl.has(cardId)) state.localSelectedTl.delete(cardId);
      else state.localSelectedTl.add(cardId);
      SFX.card(); renderAll(false);
    },

    hintLocal() {
      const rd = state.round, sid = mySeatId();
      if (!rd || rd.phase !== 'playing' || rd.turnIdx !== sid) return;
      const rules = climbingRules(rd.game);
      const myCards = (rd.players[sid]?.cards || []).filter(Boolean);
      const plays = rules.findValidPlays(myCards, rd.tableCombo, rd.mustInclude3S);
      if (!plays.length) { showToast('Không có bài chặn được — hãy Bỏ lượt!'); SFX.error(); return; }
      plays.sort((a, b) => (a.highVal ?? a.highRank) - (b.highVal ?? b.highRank));
      state.localSelectedTl = new Set(plays[0].cards.map(c => c.id));
      SFX.card(); renderAll(false);
    },

    playSelectedLocal() {
      const rd = state.round, sid = mySeatId();
      if (!rd || rd.phase !== 'playing' || rd.turnIdx !== sid) return;
      const rules = climbingRules(rd.game);
      const hand = (rd.players[sid]?.cards || []).filter(Boolean);
      const chosen = hand.filter(c => state.localSelectedTl.has(c.id));
      if (!chosen.length) { showToast('Chọn lá bài muốn đánh!'); SFX.error(); return; }
      const combo = rules.identifyCombo(chosen);
      if (!combo) {
        const hint = rd.game === 'tienlenbac'
          ? 'Bộ bài không hợp lệ (TLMB: Đôi phải đồng màu, Sảnh phải đồng chất)!'
          : (rd.game === 'samloc' ? 'Bộ bài không hợp lệ theo luật Sâm Lốc!' : 'Bộ bài không hợp lệ theo luật Tiến Lên Miền Nam!');
        showToast(hint); SFX.error(); return;
      }
      if (rd.mustInclude3S && !chosen.some(c => c.rank === 3 && c.suit === 'S')) { showToast('Ván đầu tiên phải đánh kèm lá 3♠!'); SFX.error(); return; }
      if (!rules.canBeat(combo, rd.tableCombo)) {
        const hint = rd.game === 'tienlenbac'
          ? 'Chưa chặn được (TLMB cần đồng chất với Rác/Sảnh, đồng màu với Đôi)!'
          : (rd.game === 'samloc' ? 'Sâm Lốc cần lá/bộ có giá trị LỚN HƠN hẳn (không so chất)!' : 'Bộ bài không đủ lớn để chặn bài trên bàn!');
        showToast(hint); SFX.error(); return;
      }
      if (typeof rules.isForbiddenLastTwo === 'function' && rules.isForbiddenLastTwo(combo, hand)) {
        showToast('❌ Luật Tiến Lên Miền Bắc: Không được đánh 2 (Heo) ở lượt cuối (Thối 2)!');
        SFX.error();
        return;
      }
      state.localSelectedTl.clear();
      if (isGuest()) {
        Net.sendToHost({ type: 'TL_PLAY', cardIds: chosen.map(c => c.id) });
      } else {
        this.executePlay(sid, combo);
      }
    },

    handleRemotePlay(seatId, cardIds) {
      const rd = state.round; if (!rd || rd.phase !== 'playing' || rd.turnIdx !== seatId) return;
      const rules = climbingRules(rd.game);
      const idSet = new Set(cardIds || []);
      const hand = rd.players[seatId].cards;
      const chosen = hand.filter(c => idSet.has(c.id));
      const combo = rules.identifyCombo(chosen);
      if (!combo) return;
      if (rd.mustInclude3S && !chosen.some(c => c.rank === 3 && c.suit === 'S')) return;
      if (!rules.canBeat(combo, rd.tableCombo)) return;
      if (typeof rules.isForbiddenLastTwo === 'function' && rules.isForbiddenLastTwo(combo, hand)) return;
      this.executePlay(seatId, combo);
    },

    executePlay(seatId, combo) {
      if (state.animBusy) return;
      state.animBusy = true;
      const rd = state.round, p = rd.players[seatId], rules = climbingRules(rd.game);
      rd.canBaoSam = false;

      // Sâm Lốc: If someone blocks the Báo Sâm player -> Đền Sâm immediately!
      if (rd.game === 'samloc' && rd.baoSamId !== null && seatId !== rd.baoSamId) {
        const playedIds = new Set(combo.cards.map(c => c.id));
        p.cards = p.cards.filter(c => !playedIds.has(c.id));
        rd.tableCombo = combo; rd.tableOwnerId = seatId;
        FX.playCards(seatId, combo.cards.length);
        SFX.card();
        renderAll();
        schedule(() => {
          state.animBusy = false;
          this.finishDenSam(rd.baoSamId, seatId);
        }, 900);
        return;
      }

      const cut = rules.isCutPlay(combo, rd.tableCombo);
      if (cut && rd.tableOwnerId !== null && rd.tableOwnerId !== seatId) {
        const victim = state.seats[rd.tableOwnerId], bonus = Math.min(victim.chips, cut.mult * state.baseBet);
        victim.chips -= bonus; state.seats[seatId].chips += bonus;
        const msg = `🔥 ${state.seats[seatId].name} ${cut.label} ${victim.name} (+${fmtChips(bonus)})`;
        showToast(msg); Net.broadcastToast(msg);
        FX.jackpotSplash(cut.label, `${state.seats[seatId].name} +${fmtChips(bonus)}`);
        FX.awardWin(seatId, bonus);
        FX.floatAmount(rd.tableOwnerId, -bonus);
      }

      const playedIds = new Set(combo.cards.map(c => c.id));
      p.cards = p.cards.filter(c => !playedIds.has(c.id));
      rd.tableCombo = combo; rd.tableOwnerId = seatId; rd.mustInclude3S = false;
      if (rd.game === 'samloc' && p.cards.length === 1) {
        p.tag = '⚠️ BÁO 1 LÁ!';
        p.tagClass = 'tag-allin';
        const bMsg = `⚠️ ${state.seats[seatId].name} BÁO 1 LÁ!`;
        showToast(bMsg); Net.broadcastToast(bMsg);
      } else {
        p.tag = combo.label; p.tagClass = 'tag-raise';
      }
      SFX.card();
      FX.playCards(seatId, combo.cards.length);
      renderAll();

      schedule(() => {
        state.animBusy = false;
        if (!state.round || state.round.phase !== 'playing') return;
        if (p.cards.length === 0) {
          if (rd.game === 'samloc' && rd.baoSamId === seatId) {
            this.finishInstantWin(seatId, { label: '⚡ ĂN SÂM THÀNH CÔNG!', mult: 20 });
          } else {
            this.finishNormalWin(seatId);
          }
          return;
        }
        this.advanceTurn(seatId);
      }, 900);
    },

    finishDenSam(samId, blockerId) {
      const rd = state.round; rd.phase = 'showdown'; rd.turnIdx = -1; rd.winners = [blockerId]; this.lastWinnerId = blockerId;
      const oppCount = rd.order.length - 1;
      const totalPenalty = Math.min(state.seats[samId].chips, 20 * oppCount * state.baseBet);
      state.seats[samId].chips -= totalPenalty;
      state.seats[blockerId].chips += totalPenalty;
      rd.players[samId].tag = `ĐỀN SÂM -${fmtChips(totalPenalty)}`; rd.players[samId].tagClass = 'tag-fold';
      rd.players[blockerId].tag = `BẮT SÂM +${fmtChips(totalPenalty)}`; rd.players[blockerId].tagClass = 'tag-win';
      rd.banner = `🔥 ${state.seats[blockerId].name} BẮT SÂM ${state.seats[samId].name}! Đền Sâm ${fmtChips(totalPenalty)} chip!`;
      rd.jackpotTitle = 'BẮT SÂM! ĐỀN LÀNG!';
      rd.jackpotSub = `${state.seats[blockerId].name} +${fmtChips(totalPenalty)}`;
      onHandFinished();
      savePersisted(); renderAll();
      FX.jackpotSplash(rd.jackpotTitle, rd.jackpotSub);
      FX.awardWin(blockerId, totalPenalty);
      FX.floatAmount(samId, -totalPenalty);
    },

    passTurn(seatId) {
      if (isGuest()) { Net.sendToHost({ type: 'TL_PASS' }); state.localSelectedTl.clear(); return; }
      const rd = state.round; if (!rd || rd.phase !== 'playing' || rd.turnIdx !== seatId || state.animBusy) return;
      if (!rd.tableCombo) { showToast('Bạn đang mở vòng mới, không thể bỏ lượt!'); SFX.error(); return; }
      state.animBusy = true;
      rd.players[seatId].passed = true; rd.players[seatId].tag = 'BỎ LƯỢT'; rd.players[seatId].tagClass = 'tag-fold';
      if (seatId === 0) state.localSelectedTl.clear();
      SFX.fold();
      renderAll();
      schedule(() => {
        state.animBusy = false;
        if (!state.round || state.round.phase !== 'playing') return;
        this.advanceTurn(seatId);
      }, 750);
    },

    advanceTurn(fromId) {
      const rd = state.round, idx = rd.order.indexOf(fromId);
      let nextId = null;
      for (let step = 1; step <= rd.order.length; step++) {
        const candId = rd.order[(idx + step) % rd.order.length];
        if (candId === rd.tableOwnerId) {
          rd.tableCombo = null;
          rd.order.forEach(id => { rd.players[id].passed = false; if (id !== candId) { rd.players[id].tag = `${rd.players[id].cards.length} lá`; rd.players[id].tagClass = 'tag-info'; } });
          nextId = candId; break;
        }
        if (!rd.players[candId].passed) { nextId = candId; break; }
      }
      // TLMB: If leader opening a new round ONLY has 2(s) left, they cannot legally go out -> pass lead (Thối 2)!
      if (rd.game === 'tienlenbac' && !rd.tableCombo && rd.players[nextId]?.cards?.length > 0 && rd.players[nextId].cards.every(c => c.rank === 2)) {
        const stuckName = state.seats[nextId]?.name || 'Người chơi';
        const altId = rd.order.find(id => id !== nextId && rd.players[id]?.cards?.some(c => c.rank !== 2));
        if (altId !== undefined) {
          const msg = `⚠️ ${stuckName} chỉ còn 2 (Thối 2 — không được đánh 2 cuối)! Chuyển quyền mở vòng cho ${state.seats[altId].name}.`;
          showToast(msg); Net.broadcastToast(msg);
          nextId = altId;
        }
      }
      rd.turnIdx = nextId;
      rd.banner = rd.tableCombo
        ? `${state.seats[rd.tableOwnerId].name} đánh ${rd.tableCombo.label} • Lượt của ${state.seats[nextId].name}`
        : `${state.seats[nextId].name} mở vòng mới!`;
      renderAll(); this.checkBotTurn();
    },

    finishInstantWin(winnerId, iw) {
      const rd = state.round; rd.phase = 'showdown'; rd.turnIdx = -1; rd.winners = [winnerId]; this.lastWinnerId = winnerId;
      let totalGain = 0;
      rd.order.forEach(id => {
        if (id === winnerId) return;
        const pay = Math.min(state.seats[id].chips, iw.mult * state.baseBet);
        state.seats[id].chips -= pay; totalGain += pay;
        rd.players[id].tag = `Thua -${fmtChips(pay)}`; rd.players[id].tagClass = 'tag-fold';
      });
      state.seats[winnerId].chips += totalGain;
      rd.players[winnerId].tag = `${iw.label} +${fmtChips(totalGain)}`; rd.players[winnerId].tagClass = 'tag-win';
      rd.banner = `🏆 ${state.seats[winnerId].name} ${iw.label} (+${fmtChips(totalGain)})!`;
      rd.jackpotTitle = `ĂN TRẮNG! ${iw.label}`;
      rd.jackpotSub = `${state.seats[winnerId].name} +${fmtChips(totalGain)}`;
      onHandFinished();
      savePersisted(); renderAll();
      FX.jackpotSplash(rd.jackpotTitle, rd.jackpotSub);
      FX.awardWin(winnerId, totalGain);
    },

    finishNormalWin(winnerId) {
      const rd = state.round, rules = climbingRules(rd.game);
      rd.phase = 'showdown'; rd.turnIdx = -1; rd.winners = [winnerId]; this.lastWinnerId = winnerId;
      let totalGain = 0;
      const losses = {};
      rd.order.forEach(id => {
        if (id === winnerId) return;
        const pen = rules.calculatePenalties(rd.players[id].cards), pay = Math.min(state.seats[id].chips, pen.mult * state.baseBet);
        state.seats[id].chips -= pay; totalGain += pay; losses[id] = pay;
        rd.players[id].tag = `Còn ${rd.players[id].cards.length} lá • -${fmtChips(pay)}${pen.notes.length ? ` (${pen.notes[0]})` : ''}`;
        rd.players[id].tagClass = 'tag-fold';
      });
      state.seats[winnerId].chips += totalGain;
      rd.players[winnerId].tag = `NHẤT • +${fmtChips(totalGain)}`; rd.players[winnerId].tagClass = 'tag-win';
      rd.banner = `🏆 ${state.seats[winnerId].name} về NHẤT (+${fmtChips(totalGain)} chip)!`;
      onHandFinished();
      SFX.win(); savePersisted(); renderAll();
      FX.awardWin(winnerId, totalGain);
      Object.entries(losses).forEach(([sid, p]) => { if (p > 0) FX.floatAmount(Number(sid), -p); });
    },

    checkBotTurn() {
      if (isGuest() || state.animBusy) return;
      const rd = state.round; if (!rd || rd.phase !== 'playing') return;
      const seat = state.seats[rd.turnIdx]; if (!seat || !seat.isBot) return;
      const rules = climbingRules(rd.game);
      schedule(() => {
        if (!state.round || state.round.phase !== 'playing' || state.round.turnIdx !== seat.id) return;
        const p = rd.players[seat.id], plays = rules.findValidPlays(p.cards, rd.tableCombo, rd.mustInclude3S);
        if (!plays.length) { this.passTurn(seat.id); return; }
        const val = c => (c.highVal !== undefined ? c.highVal : c.highRank);
        if (!rd.tableCombo) plays.sort((a, b) => (b.len - a.len) * 25 + (val(a) - val(b)));
        else plays.sort((a, b) => val(a) - val(b));
        const pick = plays[0];
        if (rd.tableCombo && pick.highRank === 15 && p.cards.length > 5 && Math.random() < 0.25) { this.passTurn(seat.id); return; }
        this.executePlay(seat.id, pick);
      }, 1000 + Math.random() * 450);
    }
  };

  // =========================================================================
  // GAME 7: CÁT TÊ 6 LÁ MIỀN NAM ENGINE (2–6 PLAYERS)
  // =========================================================================
  const CatTeEngine = {
    lastWinnerId: null,

    _rotateOrder(list, startId) {
      const idx = list.indexOf(startId);
      if (idx <= 0) return list.slice();
      return [...list.slice(idx), ...list.slice(0, idx)];
    },

    startHand() {
      if (isGuest()) return;
      clearTimers();
      const prevOrder = state.round && state.round.order ? state.round.order.slice() : null;
      const eligible = state.seats.filter(s => s.active && s.chips >= state.baseBet);
      if (eligible.length < 2) { showToast('Cần ít nhất 2 người đủ chip để chơi Cát Tê!'); state.round = null; renderAll(); return; }
      state.handNumber++;
      const activeList = eligible.slice(0, 6);
      const deck = R.shuffle(R.createDeck52());
      const players = {};
      let pot = 0;

      activeList.forEach(seat => {
        const ante = Math.min(seat.chips, state.baseBet);
        seat.chips -= ante;
        pot += ante;
        const cards = R.CatTeRules.sortHand(deck.splice(0, 6));
        players[seat.id] = {
          seatId: seat.id,
          cards,
          tungs: 0,
          deadTung: false,
          trickCard: null,
          trickFaceUp: false,
          tag: '0 Tùng',
          tagClass: 'tag-info'
        };
      });

      const order = activeList.map(s => s.id);
      const firstId = (this.lastWinnerId !== null && players[this.lastWinnerId]) ? this.lastWinnerId : order[0];
      const trickOrder = this._rotateOrder(order, firstId);
      state.localSelectedCt = null;

      state.round = {
        game: 'catte',
        phase: 'playing',
        trickNum: 1,
        order,
        trickOrder,
        playedInTrick: 0,
        players,
        pot,
        turnIdx: firstId,
        leadSuit: null,
        highestCard: null,
        highestOwner: null,
        chungOwnerId: null,
        winners: [],
        banner: `Cát Tê Ván #${state.handNumber} • Vòng 1/6 (Tranh Tùng) • ${state.seats[firstId].name} đánh trước!`
      };

      // Check Thắng Trắng (Tứ Quý / 6 lá cùng chất / 6 lá < 6)
      for (const id of order) {
        const iw = R.CatTeRules.checkInstantWin(players[id].cards);
        if (iw) {
          this.finishInstantWin(id, iw);
          return;
        }
      }

      state.animBusy = true;
      renderAll();
      if (prevOrder) FX.collectCards(prevOrder);
      const dealStart = prevOrder ? 550 : 100;
      order.forEach(id => FX.betChip(id, state.baseBet));
      schedule(() => FX.dealCards(order, 3), dealStart);
      schedule(() => {
        state.animBusy = false;
        this.checkBotTurn();
      }, dealStart + 950);
    },

    toggleSelectCard(cardId) {
      const rd = state.round;
      if (!rd || rd.game !== 'catte' || rd.phase !== 'playing') return;
      state.localSelectedCt = (state.localSelectedCt === cardId) ? null : cardId;
      SFX.card();
      renderAll(false);
    },

    playSelectedLocal(forceFold = false) {
      const rd = state.round, sid = mySeatId();
      if (!rd || rd.game !== 'catte' || rd.phase !== 'playing' || rd.turnIdx !== sid) return;
      const p = rd.players[sid];
      if (!p || p.deadTung) return;
      const cardId = state.localSelectedCt;
      if (!cardId) { showToast('Hãy chạm chọn 1 lá bài trước!'); SFX.error(); return; }
      const card = (p.cards || []).find(c => c && c.id === cardId);
      if (!card) return;

      const isLeading = !rd.highestCard;
      if (isLeading && forceFold) {
        showToast('Bạn đang đánh đầu vòng — phải đánh lá bài mở!');
        SFX.error();
        return;
      }
      if (!isLeading && !forceFold && !R.CatTeRules.canBeatTrick(card, rd.highestCard)) {
        showToast(`Lá ${R.cardLabel(card)} không bắt được ${R.cardLabel(rd.highestCard)} — hãy chọn lá cùng chất lớn hơn hoặc bấm Úp Bài!`);
        SFX.error();
        return;
      }

      state.localSelectedCt = null;
      if (isGuest()) {
        Net.sendToHost({ type: 'CATTE_PLAY', cardId, forceFold: !!forceFold });
      } else {
        this.executePlay(sid, cardId, !!forceFold);
      }
    },

    executePlay(seatId, cardId, forceFold = false) {
      if (isGuest() || state.animBusy) return;
      const rd = state.round;
      if (!rd || rd.game !== 'catte' || rd.phase !== 'playing' || rd.turnIdx !== seatId) return;
      const p = rd.players[seatId];
      if (!p || p.deadTung) return;
      const cardIdx = p.cards.findIndex(c => c.id === cardId);
      if (cardIdx === -1) return;

      const card = p.cards[cardIdx];
      const isLeading = !rd.highestCard;
      const canBeat = isLeading || (!forceFold && R.CatTeRules.canBeatTrick(card, rd.highestCard));

      state.animBusy = true;
      p.cards.splice(cardIdx, 1);
      p.trickCard = card;
      p.trickFaceUp = canBeat;
      rd.playedInTrick++;

      if (canBeat) {
        if (isLeading) rd.leadSuit = card.suit;
        rd.highestCard = card;
        rd.highestOwner = seatId;
        p.tag = rd.trickNum === 5
          ? (isLeading ? `⚡ CHƯNG ${R.cardLabel(card)}` : `⚡ BẮT CHƯNG ${R.cardLabel(card)}`)
          : (isLeading ? `MỞ ${R.cardLabel(card)}` : `BẮT ${R.cardLabel(card)}`);
        p.tagClass = 'tag-raise';
        SFX.card();
        FX.playCards(seatId, 1);
      } else {
        p.tag = 'ÚP BÀI (THIỆP)';
        p.tagClass = 'tag-fold';
        SFX.fold();
        FX.foldCard(seatId);
      }

      renderAll();

      schedule(() => {
        state.animBusy = false;
        if (!state.round || state.round !== rd || rd.phase !== 'playing') return;
        if (rd.playedInTrick >= rd.trickOrder.length) {
          this.resolveTrick();
        } else {
          rd.turnIdx = rd.trickOrder[rd.playedInTrick];
          rd.banner = `Vòng ${rd.trickNum}/6 • Đang cao nhất: ${R.cardLabel(rd.highestCard)} (${state.seats[rd.highestOwner].name}) • Lượt ${state.seats[rd.turnIdx].name}`;
          renderAll();
          this.checkBotTurn();
        }
      }, 850);
    },

    resolveTrick() {
      const rd = state.round;
      if (!rd || rd.game !== 'catte') return;
      const winId = rd.highestOwner;
      const winName = state.seats[winId]?.name || 'Người chơi';

      if (rd.trickNum <= 4) {
        rd.players[winId].tungs++;
        rd.players[winId].tag = `★ THẮNG VÒNG ${rd.trickNum} (${rd.players[winId].tungs} Tùng)`;
        rd.players[winId].tagClass = 'tag-win';
        rd.banner = `★ ${winName} thắng Vòng ${rd.trickNum} (${R.cardLabel(rd.highestCard)}) — Được ${rd.players[winId].tungs} Tùng!`;
        SFX.chip();
        renderAll();

        schedule(() => {
          if (!state.round || state.round !== rd) return;
          // Clear trick table
          rd.order.forEach(id => {
            rd.players[id].trickCard = null;
            rd.players[id].trickFaceUp = false;
          });
          rd.highestCard = null;
          rd.highestOwner = null;
          rd.leadSuit = null;
          rd.playedInTrick = 0;

          if (rd.trickNum < 4) {
            rd.trickNum++;
            rd.trickOrder = this._rotateOrder(rd.order, winId);
            rd.turnIdx = winId;
            rd.order.forEach(id => {
              const t = rd.players[id].tungs;
              rd.players[id].tag = `${t} Tùng`;
              rd.players[id].tagClass = t > 0 ? 'tag-call' : 'tag-info';
            });
            rd.banner = `Vòng ${rd.trickNum}/6 (Tranh Tùng) • ${winName} đánh trước!`;
            renderAll();
            this.checkBotTurn();
            return;
          }

          // After Round 4: Luật Tùng!
          const deadNames = [];
          rd.order.forEach(id => {
            if (rd.players[id].tungs === 0) {
              rd.players[id].deadTung = true;
              rd.players[id].tag = '☠️ CHẾT TÙNG';
              rd.players[id].tagClass = 'tag-fold';
              deadNames.push(state.seats[id].name);
            } else {
              rd.players[id].tag = `★ ${rd.players[id].tungs} Tùng (Vào Chưng)`;
              rd.players[id].tagClass = 'tag-call';
            }
          });
          if (deadNames.length) {
            const msg = `☠️ Chết Tùng (loại): ${deadNames.join(', ')}`;
            showToast(msg); Net.broadcastToast(msg);
          }

          const survivors = rd.order.filter(id => !rd.players[id].deadTung);
          if (survivors.length === 1) {
            rd.jackpotTitle = 'THẮNG TÙNG!';
            rd.jackpotSub = `${state.seats[survivors[0]].name} toàn thắng 4 vòng!`;
            this.finishWin(survivors[0], `🏆 ${state.seats[survivors[0]].name} THẮNG TÙNG (toàn bộ đối thủ Chết Tùng)!`);
            return;
          }

          // Start Vòng 5: Chưng bài!
          rd.trickNum = 5;
          rd.chungOwnerId = winId;
          rd.trickOrder = this._rotateOrder(survivors, winId);
          rd.turnIdx = winId;
          rd.banner = `⚡ VÒNG 5 (CHƯNG BÀI) • ${winName} chọn 1 trong 2 lá để Chưng!`;
          renderAll();
          this.checkBotTurn();
        }, 1350);
        return;
      }

      // End of Vòng 5 (Chưng): winner leads Vòng 6 (Lật bài cuối)!
      if (rd.trickNum === 5) {
        rd.players[winId].tag = `⚡ THẮNG CHƯNG!`;
        rd.players[winId].tagClass = 'tag-win';
        rd.banner = `⚡ ${winName} thắng Vòng Chưng (${R.cardLabel(rd.highestCard)}) → Mở bài cuối Vòng 6!`;
        SFX.chip();
        renderAll();

        schedule(() => {
          if (!state.round || state.round !== rd) return;
          this.resolveRound6(winId);
        }, 1450);
      }
    },

    resolveRound6(v5Winner) {
      const rd = state.round;
      if (!rd || rd.game !== 'catte') return;
      rd.trickNum = 6;
      const survivors = this._rotateOrder(rd.order.filter(id => !rd.players[id].deadTung), v5Winner);
      const leadCard = rd.players[v5Winner].cards[0];
      rd.leadSuit = leadCard ? leadCard.suit : null;
      let bestCard = leadCard;
      let bestOwner = v5Winner;

      survivors.forEach(id => {
        const p = rd.players[id];
        const c = p.cards[0];
        p.trickCard = c;
        p.trickFaceUp = true;
        if (c && bestCard && id !== v5Winner && c.suit === rd.leadSuit && c.rank > bestCard.rank) {
          bestCard = c;
          bestOwner = id;
        }
      });

      rd.highestCard = bestCard;
      rd.highestOwner = bestOwner;
      this.finishWin(
        bestOwner,
        `🏆 VÒNG 6: ${state.seats[v5Winner].name} mở ${R.cardLabel(leadCard)} • ${state.seats[bestOwner].name} thắng bằng ${R.cardLabel(bestCard)}!`
      );
    },

    finishInstantWin(winnerId, iw) {
      const rd = state.round;
      rd.phase = 'showdown';
      rd.turnIdx = -1;
      rd.winners = [winnerId];
      this.lastWinnerId = winnerId;
      let extraGain = 0;
      rd.order.forEach(id => {
        if (id === winnerId) return;
        const pay = Math.min(state.seats[id].chips, (iw.mult - 1) * state.baseBet);
        state.seats[id].chips -= pay;
        extraGain += pay;
        rd.players[id].tag = `Thua trắng -${fmtChips(pay + state.baseBet)}`;
        rd.players[id].tagClass = 'tag-fold';
      });
      const totalWon = rd.pot + extraGain;
      state.seats[winnerId].chips += totalWon;
      rd.players[winnerId].tag = `✨ ${iw.label} +${fmtChips(totalWon)}`;
      rd.players[winnerId].tagClass = 'tag-win';
      rd.banner = `✨ ${state.seats[winnerId].name} ${iw.label} (+${fmtChips(totalWon)} chip)!`;
      rd.jackpotTitle = `THẮNG TRẮNG! ${iw.label}`;
      rd.jackpotSub = `${state.seats[winnerId].name} +${fmtChips(totalWon)}`;
      pushLog(`Cát Tê Ván #${state.handNumber}: ${rd.banner}`);
      onHandFinished();
      savePersisted(); renderAll();
      FX.jackpotSplash(rd.jackpotTitle, rd.jackpotSub);
      FX.awardWin(winnerId, totalWon);
    },

    finishWin(winnerId, bannerText) {
      const rd = state.round;
      rd.phase = 'showdown';
      rd.turnIdx = -1;
      rd.winners = [winnerId];
      this.lastWinnerId = winnerId;
      const totalWon = rd.pot;
      state.seats[winnerId].chips += totalWon;
      rd.order.forEach(id => {
        const p = rd.players[id];
        if (id === winnerId) {
          p.tag = `🏆 THẮNG +${fmtChips(totalWon)}`;
          p.tagClass = 'tag-win';
        } else if (!p.deadTung) {
          p.tag = p.trickCard ? `Lá cuối ${R.cardLabel(p.trickCard)}` : 'Thua ván';
          p.tagClass = 'tag-fold';
        }
      });
      rd.banner = `${bannerText} (+${fmtChips(totalWon)} chip)`;
      pushLog(`Cát Tê Ván #${state.handNumber}: ${rd.banner}`);
      onHandFinished();
      savePersisted(); renderAll();
      if (rd.jackpotTitle) FX.jackpotSplash(rd.jackpotTitle, rd.jackpotSub);
      else SFX.win();
      FX.awardWin(winnerId, totalWon);
    },

    checkBotTurn() {
      if (isGuest() || state.animBusy) return;
      const rd = state.round;
      if (!rd || rd.game !== 'catte' || rd.phase !== 'playing') return;
      const seat = state.seats[rd.turnIdx];
      if (!seat || !seat.isBot) return;
      const p = rd.players[seat.id];
      if (!p || !p.cards.length || p.deadTung) return;

      schedule(() => {
        if (!state.round || state.round !== rd || rd.phase !== 'playing' || rd.turnIdx !== seat.id) return;
        const hand = p.cards.slice();
        if (!rd.highestCard) {
          // Leading a trick
          hand.sort((a, b) => a.rank - b.rank);
          let pick;
          if (rd.trickNum === 5) {
            // Chưng: lead stronger card
            pick = hand[hand.length - 1];
          } else if (p.tungs === 0) {
            // Need Tùng: lead strongest card
            pick = hand[hand.length - 1];
          } else {
            // Already have Tùng: play medium-low card to save A/K for Vòng 5–6
            pick = hand[Math.floor(hand.length / 2)];
          }
          this.executePlay(seat.id, pick.id, false);
        } else {
          // Following a trick: try to beat with lowest winning card, else fold weakest card
          const beats = R.CatTeRules.findBeatCards(hand, rd.highestCard);
          if (beats.length > 0) {
            this.executePlay(seat.id, beats[0].id, false);
          } else {
            hand.sort((a, b) => a.rank - b.rank);
            this.executePlay(seat.id, hand[0].id, true);
          }
        }
      }, 950 + Math.random() * 450);
    }
  };

  // =========================================================================
  // RENDERING (WITH 6-SEAT PERSPECTIVE ROTATION FOR GUESTS)
  // =========================================================================
  function renderSeats() {
    const container = document.getElementById('seatsLayer'); if (!container) return;
    const rd = state.round;
    const me = mySeatId();
    const maxCap = getRoomMeta(state.roomKey).game.max;
    let html = '';

    for (let seatId = 0; seatId < maxCap; seatId++) {
      const visualSlot = (seatId - me + maxCap) % maxCap; // Local player ALWAYS at visual slot 0 (bottom center)
      const seatPosClass = maxCap === 4 ? `seat-4p-${visualSlot}` : maxCap === 5 ? `seat-5p-${visualSlot}` : `seat-${visualSlot}`;
      const isHero = visualSlot === 0;
      const seat = state.seats[seatId];
      const p = rd && rd.players ? rd.players[seatId] : null;
      const isTurn = rd && rd.turnIdx === seatId;
      const isWinner = rd && rd.winners && rd.winners.includes(seatId);
      const isFolded = (p && p.folded) || (p && p.deadTung);
      const isSpectating = seat.active && rd && !p;

      let badgeText = '';
      if (state.game === 'lieng' && state.dealerIdx === seatId && seat.active) badgeText = 'D';
      if (state.game === 'bacay' && state.chuongIdx === seatId && seat.active) badgeText = 'C';
      if (state.game === 'catte' && rd && rd.chungOwnerId === seatId && seat.active) badgeText = '★';

      let cardsHTML = '';
      if (p && seat.active) {
        if (state.game === 'lieng') {
          const reveal = isHero || !!p.shown;
          cardsHTML = p.cards.map(c => renderCardHTML(c, { mini: !isHero, hero: isHero, faceDown: !reveal || !c })).join('');
        } else if (state.game === 'bacay' && p.cards.length === 3) {
          const reveal = isHero || p.revealed;
          cardsHTML = p.cards.map(c => renderCardHTML(c, { mini: !isHero, hero: isHero, faceDown: !reveal || !c })).join('');
        } else if (isClimbingGame(state.game) && !isHero) {
          const cnt = p.cardCount !== undefined ? p.cardCount : (p.cards ? p.cards.length : 0);
          cardsHTML = Array.from({ length: Math.min(3, cnt) }).map(() => renderCardHTML(null, { mini: true, faceDown: true })).join('') + `<span class="card-count-badge tabular">${cnt} lá</span>`;
        } else if (state.game === 'catte') {
          const hasTrick = p.trickCard || p.hasTrickCard;
          const cnt = p.cardCount !== undefined ? p.cardCount : (p.cards ? p.cards.length : 0);
          if (hasTrick) {
            cardsHTML = renderCardHTML(p.trickCard, { mini: !isHero, faceDown: !p.trickFaceUp || !p.trickCard });
          } else if (!isHero && !p.deadTung && cnt > 0) {
            cardsHTML = renderCardHTML(null, { mini: true, faceDown: true }) + `<span class="card-count-badge tabular">${cnt} lá</span>`;
          }
        } else if (state.game === 'maubinh' && !isHero) {
          if (rd.phase === 'comparing' || rd.phase === 'showdown') {
            cardsHTML = ''; // Full 3-Chi cards are displayed prominently in the center showdown arena!
          } else {
            cardsHTML = renderCardHTML(null, { mini: true, faceDown: true }) + `<span class="card-count-badge">13 lá</span>`;
          }
        }
      }

      const renderChipStackHTML = (sid, amt) => {
        const count = Math.min(7, Math.max(1, Math.ceil(amt / Math.max(1000, state.baseBet))));
        const tierCls = amt >= 50000 ? 'c-vip' : amt >= 10000 ? 'c-blue' : amt >= 5000 ? 'c-red' : 'c-green';
        const altCls = amt >= 50000 ? 'c-gold' : amt >= 10000 ? 'c-red' : 'c-gold';
        const discs = Array.from({ length: count }).map((_, i) =>
          `<span class="chip-disc ${i === count - 1 ? tierCls : (i % 2 === 0 ? tierCls : altCls)}" style="bottom:${i * 3}px;"></span>`
        ).join('');
        return `<div class="seat-chip-stack tabular" data-seat-bet="${sid}"><span class="chip-tower" style="height:${14 + count * 3}px;">${discs}</span><span>${fmtChips(amt)}</span></div>`;
      };

      let betHTML = '';
      if (p && state.game === 'lieng' && p.bet > 0 && rd.phase !== 'showdown') betHTML = renderChipStackHTML(seatId, p.bet);
      else if (p && state.game === 'bacay' && !p.isChuong && p.bet > 0) betHTML = renderChipStackHTML(seatId, p.bet);

      const isBroke = seat.active && !!seat.rebuyEndsAt && seat.chips < state.baseBet;
      const rebuySec = isBroke ? Math.max(0, Math.ceil((seat.rebuyEndsAt - Date.now()) / 1000)) : 0;
      const isWaitingMidHand = seat.active && rd && rd.phase !== 'showdown' && !p;
      const isWaitingGray = seat.active && !isBroke && (isWaitingMidHand || ((!rd || rd.phase === 'showdown') && !seat.ready));

      let tagHTML = '';
      if (!seat.active) tagHTML = `<div class="seat-status-tag">GHẾ TRỐNG</div>`;
      else if (isBroke) {
        tagHTML = `<div class="seat-status-tag tag-fold" data-rebuy-tag="${seatId}">💸 HẾT CHIP (${rebuySec}s)</div>`;
      }
      else if (!rd || rd.phase === 'showdown') {
        const readyPill = seat.ready
          ? `<div class="seat-status-tag tag-win">✓ SẴN SÀNG</div>`
          : `<div class="seat-status-tag tag-raise">⏳ CHƯA SẴN SÀNG</div>`;
        if (rd && rd.phase === 'showdown' && p && p.tag) {
          tagHTML = `<div class="seat-status-tag ${p.tagClass || ''}">${p.tag}</div>${readyPill}`;
        } else {
          tagHTML = readyPill;
        }
      }
      else if (isWaitingMidHand || isSpectating) tagHTML = `<div class="seat-status-tag tag-raise">⏳ CHỜ HẾT VÁN</div>`;
      else if (p && p.tag) {
        const isSamOne = state.game === 'samloc' && rd.phase === 'playing' && ((p.cardCount !== undefined ? p.cardCount : (p.cards ? p.cards.length : 0)) === 1);
        const isChuongBadge = state.game === 'bacay' && p.isChuong ? `<div class="seat-status-tag tag-raise">👑 CẦM CHƯƠNG</div>` : '';
        tagHTML = isSamOne
          ? `<div class="seat-status-tag tag-onecard">⚠️ CÒN 1 LÁ</div>`
          : `${isChuongBadge}<div class="seat-status-tag ${p.tagClass || ''}">${p.tag}</div>`;
      }

      const onlineDot = seat.isRemote ? `<span class="online-dot" title="Người chơi Online"></span>` : '';
      const plateHTML = `
        <div class="seat-card-plate" data-open-host="${seatId}" title="${isAdmin() ? `Bấm để cấp chip hoặc chỉnh sửa ghế ${seatId + 1}` : seat.name}">
          <div class="avatar-wrap">
            <div class="avatar-circle" style="background:${seat.active ? seat.color : '#1e2532'}">${seat.active ? seat.avatar : '+'}</div>
            ${isBroke ? `<div class="avatar-countdown ${rebuySec <= 10 ? 'urgent' : ''}" data-rebuy-cd="${seatId}">${rebuySec}s</div>` : ''}
            ${badgeText ? `<div class="dealer-badge">${badgeText}</div>` : ''}
          </div>
          <div class="seat-info">
            <div class="seat-name">${onlineDot}${seat.active ? seat.name : `Ghế ${seatId + 1} (Trống)`}</div>
            <div class="seat-chips tabular">
              <span class="mini-chip"></span>
              <span>${seat.active ? fmtChips(seat.chips) : 'Ghế trống'}</span>
            </div>
          </div>
        </div>`;

      const basePodCls = `seat-pod ${seatPosClass} ${!seat.active ? 'empty-seat' : ''} ${isBroke ? 'seat-broke' : ''} ${isWaitingGray ? 'seat-waiting-gray' : ''} ${isTurn ? 'active-turn' : ''} ${isWinner ? 'winner' : ''} ${isFolded ? 'folded' : ''} ${isSpectating ? 'spectating' : ''}`;

      // 6-seat horizontal non-overlapping layout (Liêng, 3 Cây, Cát Tê)
      if (maxCap === 6) {
        if (visualSlot === 1 || visualSlot === 2) {
          html += `
            <div class="${basePodCls} pod-side-left">
              <div class="seat-main-col">${plateHTML}${tagHTML}</div>
              ${(cardsHTML || betHTML) ? `<div class="seat-front-zone">${cardsHTML ? `<div class="seat-cards-row">${cardsHTML}</div>` : ''}${betHTML}</div>` : ''}
            </div>`;
        } else if (visualSlot === 4 || visualSlot === 5) {
          html += `
            <div class="${basePodCls} pod-side-right">
              <div class="seat-main-col">${plateHTML}${tagHTML}</div>
              ${(cardsHTML || betHTML) ? `<div class="seat-front-zone">${cardsHTML ? `<div class="seat-cards-row">${cardsHTML}</div>` : ''}${betHTML}</div>` : ''}
            </div>`;
        } else if (visualSlot === 3) {
          html += `
            <div class="${basePodCls} pod-top-row">
              <div class="seat-inline-row">
                <div class="seat-main-col">${plateHTML}${tagHTML}</div>
                ${cardsHTML ? `<div class="seat-cards-row">${cardsHTML}</div>` : ''}
              </div>
              ${betHTML}
            </div>`;
        } else {
          // Hero (visualSlot === 0): Chip stack in front (above), Plate + Hero Cards side-by-side!
          html += `
            <div class="${basePodCls} pod-hero-row">
              ${betHTML}
              <div class="seat-inline-row">
                <div class="seat-main-col">${plateHTML}${tagHTML}</div>
                ${cardsHTML ? `<div class="seat-cards-row">${cardsHTML}</div>` : ''}
              </div>
            </div>`;
        }
        continue;
      }

      // 4-seat and 5-seat tables
      const isTopSeat = (maxCap === 4 && visualSlot === 2) || (maxCap === 5 && (visualSlot === 2 || visualSlot === 3));
      const cardsBelow = isHero || isTopSeat;

      html += `
        <div class="${basePodCls}">
          ${!cardsBelow && cardsHTML ? `<div class="seat-cards-row">${cardsHTML}</div>` : ''}
          ${betHTML}
          ${plateHTML}
          ${tagHTML}
          ${cardsBelow && cardsHTML ? `<div class="seat-cards-row" style="margin-top:2px;">${cardsHTML}</div>` : ''}
        </div>`;
    }
    container.innerHTML = html;
  }

  function renderTableCenter() {
    const potEl = document.getElementById('potDisplay');
    const centerCards = document.getElementById('centerCardsZone');
    const bannerEl = document.getElementById('centerBanner');
    const meta = getRoomMeta(state.roomKey);
    document.getElementById('wmMain').textContent = `${meta.game.name} • ${meta.room.label.toUpperCase()}`;

    const rd = state.round;
    if (!rd) {
      potEl.style.display = 'none';
      centerCards.innerHTML = '';
      const activeSeats = state.seats.filter(s => s.active);
      const readyCount = activeSeats.filter(s => s.ready).length;
      if (activeSeats.length < 2) {
        bannerEl.textContent = `${meta.game.name} • ${meta.room.label} (${activeSeats.length}/${meta.game.max} người) — Cần tối thiểu 2 người để chơi`;
      } else if (readyCount < activeSeats.length) {
        bannerEl.textContent = `Đã sẵn sàng ${readyCount}/${activeSeats.length} người — Tất cả bấm "Sẵn Sàng" để bắt đầu!`;
      } else {
        bannerEl.textContent = `✅ Tất cả ${readyCount}/${activeSeats.length} đã sẵn sàng — Đang tự động bắt đầu ván mới...`;
      }
      return;
    }

    if (state.game === 'lieng') {
      potEl.style.display = 'inline-flex';
      document.getElementById('potValue').textContent = fmtChips(rd.pot);
      centerCards.innerHTML = '';
    } else if (state.game === 'catte') {
      potEl.style.display = 'inline-flex';
      document.getElementById('potValue').textContent = fmtChips(rd.pot);
      const roundTag = `<span class="seat-status-tag tag-info" style="margin-right:8px;">VÒNG ${rd.trickNum || 1}/6${rd.trickNum === 5 ? ' • CHƯNG' : rd.trickNum === 6 ? ' • LẬT CUỐI' : ''}</span>`;
      centerCards.innerHTML = rd.highestCard
        ? `${roundTag}${renderCardHTML(rd.highestCard)}`
        : `${roundTag}<span style="font-size:12px;color:rgba(255,255,255,0.65);font-weight:700;">Mở vòng mới — Đánh 1 lá bất kỳ</span>`;
    } else if (isClimbingGame(state.game)) {
      potEl.style.display = 'none';
      centerCards.innerHTML = rd.tableCombo
        ? rd.tableCombo.cards.map(c => renderCardHTML(c)).join('')
        : `<span style="font-size:12px;color:rgba(255,255,255,0.55);font-weight:700;">Bàn trống — Mở vòng mới</span>`;
    } else if (state.game === 'maubinh' && (rd.phase === 'comparing' || rd.phase === 'showdown')) {
      potEl.style.display = 'none';
      const me = mySeatId();
      const step = rd.revealStep || 4;
      // Show ALL players (2-4P) side-by-side on desktop; on mobile (<=768px) show Hero + selected opponent tab (MBV12)
      const orderedIds = (rd.order || []).slice().sort((a, b) => (a === me ? -1 : b === me ? 1 : a - b));
      const oppIds = orderedIds.filter(id => id !== me);
      if (oppIds.length && !oppIds.includes(state.mbMobileOppId)) {
        state.mbMobileOppId = oppIds[0];
      }
      const oppTabsHTML = oppIds.length > 1 ? `
        <div class="mb-opp-tabs" role="tablist" aria-label="Chọn đối thủ so bài">
          ${oppIds.map(oid => `
            <button class="mb-opp-tab ${state.mbMobileOppId === oid ? 'active' : ''}" data-mb-opp-tab="${oid}" role="tab">
              vs ${state.seats[oid]?.name || `Ghế ${oid + 1}`}
            </button>`).join('')}
        </div>` : '';

      centerCards.innerHTML = `
        ${oppTabsHTML}
        <div class="mb-full-grid">
          ${orderedIds.map(sid => {
            const seat = state.seats[sid];
            const p = rd.players[sid];
            if (!seat || !p) return '';
            const isHero = sid === me;
            const mobileHidden = !isHero && oppIds.length > 1 && state.mbMobileOppId !== sid;
            const scores = p.chiScores || [0, 0, 0];
            const isWin = (rd.winners || []).includes(sid);

            const mkChiBox = (revealAtStep, chiIdx, title, cardsArr, isThree) => {
              const revealed = isHero || step >= revealAtStep;
              const isActive = rd.phase === 'comparing' && step === revealAtStep;
              const showScore = step >= revealAtStep;
              const sc = scores[chiIdx] || 0;
              let rankTxt = '—';
              if (revealed && cardsArr && cardsArr.every(Boolean)) {
                rankTxt = (isThree ? R.MauBinhRules.evaluateThree(cardsArr) : R.MauBinhRules.evaluateFive(cardsArr)).label;
              }
              const deltaHTML = showScore
                ? `<span class="mb-chi-delta ${sc > 0 ? 'pos' : sc < 0 ? 'neg' : ''}">${sc === 0 ? 'Hòa' : `${sc > 0 ? '+' : ''}${sc} chi`}</span>`
                : '';
              const cardsRow = (cardsArr || []).map(c => renderCardHTML(c, { faceDown: !revealed || !c })).join('');
              return `
                <div class="mb-pbox-chi ${isActive ? 'mb-row-active mb-row-flip' : ''}">
                  <div class="mb-pbox-chi-meta">
                    <span>${title} ${deltaHTML}</span>
                    <span class="mb-pbox-chi-rank">${rankTxt}</span>
                  </div>
                  <div class="mb-pbox-cards">${cardsRow}</div>
                </div>`;
            };

            const readyPill = rd.phase === 'showdown'
              ? (seat.ready ? `<span style="color:#6ef2b8;">✓ Sẵn sàng</span>` : `<span style="color:var(--gold);">⏳ Chờ</span>`)
              : '';

            return `
              <div class="mb-player-box ${isHero ? 'is-hero' : ''} ${isWin ? 'is-winner' : ''} ${mobileHidden ? 'mb-mobile-hidden' : ''}" data-mb-panel-seat="${sid}">
                <div class="mb-pbox-head">
                  <div class="mb-pbox-user">
                    <span class="mb-pbox-avatar" style="background:${seat.color}">${seat.avatar}</span>
                    <span class="mb-pbox-name">${seat.name}${isHero ? ' (Bạn)' : ''}</span>
                  </div>
                  <span class="mb-pbox-chips tabular">${fmtChips(seat.chips)}</span>
                </div>
                ${mkChiBox(1, 0, 'Chi Đầu (3 lá)', p.chi1, true)}
                ${mkChiBox(2, 1, 'Chi Giữa (5 lá)', p.chi2, false)}
                ${mkChiBox(3, 2, 'Chi Cuối (5 lá)', p.chi3, false)}
                <div class="mb-pbox-foot">
                  <span style="color:${p.tagClass === 'tag-win' ? '#7af5be' : p.tagClass === 'tag-fold' ? '#ff99a2' : 'var(--gold)'};">${p.tag || ''}</span>
                  ${readyPill}
                </div>
              </div>`;
          }).join('')}
        </div>`;
    } else if (state.game === 'maubinh' && rd.phase === 'arranging' && !rd.players[mySeatId()]) {
      // F-02 / QA-02: Joined mid-hand
      potEl.style.display = 'none';
      centerCards.innerHTML = `<div class="mb-locked-banner">⏳ Bạn sẽ vào từ ván sau (bàn đang xếp bài)</div>`;
    } else {
      potEl.style.display = 'none';
      centerCards.innerHTML = '';
    }
    bannerEl.textContent = rd.banner || '';
  }

  function renderHeroTray() {
    const tray = document.getElementById('heroTray');
    const rd = state.round;
    const me = mySeatId();
    if (!rd || !rd.players[me]) { tray.innerHTML = ''; return; }

    if (state.game === 'catte' && rd.phase === 'playing') {
      const myP = rd.players[me];
      if (!myP || myP.deadTung) { tray.innerHTML = ''; return; }
      const cards = (myP.cards || []).filter(Boolean);
      tray.innerHTML = `<div class="hero-cards-fan">${cards.map(c => renderCardHTML(c, {
        hero: true, playable: true, selected: state.localSelectedCt === c.id, extraClass: 'tl-card', dataAttr: `data-ct-card="${c.id}"`
      })).join('')}</div>`;
      return;
    }

    if (isClimbingGame(state.game) && rd.phase === 'playing') {
      let cards = (rd.players[me].cards || []).filter(Boolean).slice();
      if (state.tlSortByGroup) {
        const counts = {};
        cards.forEach(c => { counts[c.rank] = (counts[c.rank] || 0) + 1; });
        cards.sort((a, b) => (counts[b.rank] - counts[a.rank]) || (a.rank - b.rank));
      }
      tray.innerHTML = `<div class="hero-cards-fan">${cards.map(c => renderCardHTML(c, {
        hero: true, playable: true, selected: state.localSelectedTl.has(c.id), extraClass: 'tl-card', dataAttr: `data-tl-card="${c.id}"`
      })).join('')}</div>`;
      return;
    }

    if (state.game === 'maubinh') {
      const p = rd.players[me];
      if (!p.chi1 || p.chi1.length !== 3) { tray.innerHTML = ''; return; }
      const val = R.MauBinhRules.validateArrangement(p.chi1, p.chi2, p.chi3);
      const sp = R.MauBinhRules.checkSpecial(p.all, p.chi1, p.chi2, p.chi3);
      const sel = state.localSelectedMb;
      const step = rd.revealStep || 0;
      const scores = p.chiScores || [0, 0, 0];
      const isComparingOrDone = rd.phase === 'comparing' || rd.phase === 'showdown';
      const isLocked = !!p.ready || state.mbSubmitting || isComparingOrDone;
      const secLeft = MauBinhEngine.getRemainingSec();

      // Inline Binh Lủng flags per Chi (F-04)
      const c2LtC1 = !sp && val.isLung && R.MauBinhRules.compareEval(val.e2, val.e1) < 0;
      const c3LtC2 = !sp && val.isLung && R.MauBinhRules.compareEval(val.e3, val.e2) < 0;

      const renderChiRow = (revealAtStep, chiIdx, chiKey, title, maxLen, cards, evalObj, errText) => {
        const isActive = rd.phase === 'comparing' && step === revealAtStep;
        const showScore = isComparingOrDone && step >= revealAtStep;
        const sc = scores[chiIdx] || 0;
        const deltaBadge = showScore
          ? ` <span class="mb-chi-delta ${sc > 0 ? 'pos' : sc < 0 ? 'neg' : ''}">${sc >= 0 ? '+' : ''}${sc} chi</span>`
          : '';
        const errBadge = errText ? `<span class="mb-chi-err-tag">${errText}</span>` : '';
        return `
        <div class="mb-chi-row ${isActive ? 'mb-row-active mb-row-flip' : ''} ${errText ? 'chi-invalid' : ''} ${isLocked ? 'mb-readonly' : ''}" style="padding:3px 6px;border-radius:8px;border:1px solid transparent;">
          <div class="mb-chi-meta">
            <span class="mb-chi-title">${title} (${cards.length}/${maxLen})${deltaBadge}${errBadge}</span>
            <span class="mb-chi-rank">${evalObj.label}</span>
          </div>
          <div class="mb-chi-cards">${cards.map((c, idx) => renderCardHTML(c, {
            extraClass: 'mb-card', selected: !isLocked && sel && sel.chi === chiKey && sel.idx === idx, dataAttr: `data-mb-chi="${chiKey}" data-mb-idx="${idx}"`
          })).join('')}</div>
        </div>`;
      };

      const suggestBarHTML = (!isLocked && state.mbSuggestPreview) ? `
        <div class="mb-suggest-bar">
          <span>💡 <strong>Gợi ý:</strong> Đầu <b>${state.mbSuggestPreview.e1.label}</b> • Giữa <b>${state.mbSuggestPreview.e2.label}</b> • Cuối <b>${state.mbSuggestPreview.e3.label}</b></span>
          <div class="mb-suggest-actions">
            <button class="btn btn-primary btn-sm" id="btnMbApplySuggest">✓ Áp Dụng</button>
            <button class="btn btn-ghost btn-sm" id="btnMbDismissSuggest">✕ Bỏ Qua</button>
          </div>
        </div>` : '';

      const statusStripHTML = `
        <div class="mb-status-strip">
          ${rd.phase === 'arranging' ? `<span class="mb-timer-pill ${secLeft <= 10 ? 'urgent' : ''}" id="mbTimerPill">${secLeft <= 10 ? `🔥 ${secLeft}s (Sắp hết giờ!)` : `⏱ ${secLeft}s`}</span>` : '<span></span>'}
          ${state.leaveAfterHand ? `<span class="mb-leave-after-pill">🚪 Sẽ rời sau ván này <button class="mb-leave-cancel" id="btnCancelLeaveAfter">Hủy</button></span>` : ''}
        </div>`;

      tray.innerHTML = `
        <div class="mb-board">
          ${statusStripHTML}
          ${rd.phase === 'arranging' && p.ready ? `<div class="mb-locked-banner">🔒 Đã chốt bài (chỉ xem) — Đang chờ người chơi khác...</div>` : ''}
          ${rd.phase === 'arranging' && !p.ready && state.mbSubmitting ? `<div class="mb-locked-banner">⏳ Đang gửi chốt bài lên chủ bàn...</div>` : ''}
          ${sp ? `<div class="seat-status-tag tag-win" style="text-align:center;">✨ MẬU BINH ĂN TRẮNG: ${sp.label} (+${sp.chiBonus} chi/người)</div>` : ''}
          ${val.isLung && !sp ? `<div class="mb-lung-warn">⚠️ CẢNH BÁO BINH LỦNG! Chi Cuối phải ≥ Chi Giữa ≥ Chi Đầu</div>` : ''}
          ${suggestBarHTML}
          ${renderChiRow(1, 0, 'chi1', 'Chi Đầu', 3, p.chi1, val.e1, c2LtC1 ? 'Lớn hơn Chi Giữa' : '')}
          ${renderChiRow(2, 1, 'chi2', 'Chi Giữa', 5, p.chi2, val.e2, c2LtC1 ? 'Nhỏ hơn Chi Đầu' : (c3LtC2 ? 'Lớn hơn Chi Cuối' : ''))}
          ${renderChiRow(3, 2, 'chi3', 'Chi Cuối', 5, p.chi3, val.e3, c3LtC2 ? 'Nhỏ hơn Chi Giữa' : '')}
        </div>`;
      return;
    }

    tray.innerHTML = '';
  }

  function renderActionDock() {
    const leftEl = document.getElementById('dockLeft');
    const ctrlEl = document.getElementById('dockControls');
    const rd = state.round;
    const me = mySeatId();
    const mySeat = state.seats[me];

    if (!rd || rd.phase === 'showdown') {
      const activeSeats = state.seats.filter(s => s.active);
      const readyCount = activeSeats.filter(s => s.ready).length;
      const canStart = activeSeats.length >= 2 && readyCount === activeSeats.length;
      const myReady = !!(mySeat && mySeat.ready);
      const myBroke = !!(mySeat && mySeat.chips < state.baseBet);
      const autoNextLeft = state.autoNextEndsAt ? Math.max(0, Math.ceil((state.autoNextEndsAt - Date.now()) / 1000)) : 0;
      const isAutoCounting = autoNextLeft > 0;
      const adminMode = isAdmin();

      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">Chip của bạn: ${fmtChips(mySeat ? mySeat.chips : 0)} • Sẵn sàng: ${readyCount}/${activeSeats.length}</span>
          <span class="hero-hint-sub">${
            myBroke
              ? '💸 Hết chip! Hãy bơm thêm chip trong 30s hoặc bạn sẽ tự động rời phòng.'
              : isAutoCounting
                ? `⏱ Ván mới sẽ tự động bắt đầu sau <strong id="autoNextSec" class="tabular">${autoNextLeft}s</strong>...`
                : activeSeats.length < 2
                  ? (adminMode ? 'Cần tối thiểu 2 người trong phòng (gửi Link Mời hoặc bấm + Bot)' : 'Cần tối thiểu 2 người trong phòng — bấm 🔗 Mời để gửi link cho bạn bè')
                  : (canStart ? '✅ Tất cả đã sẵn sàng!' : 'Tất cả người chơi cần bấm "Sẵn Sàng" để bắt đầu')
          }</span>
        </div>`;

      const readyBtnHTML = myBroke
        ? `<button class="btn btn-fold" id="btnToggleReady" disabled>💸 Hết Chip</button>`
        : isAutoCounting
          ? `<button class="btn btn-call" id="autoNextBtnLabel" disabled>⏱ Ván mới sau ${autoNextLeft}s</button>`
          : (myReady
            ? `<button class="btn btn-ghost" id="btnToggleReady">✕ Hủy Sẵn Sàng</button>`
            : `<button class="btn btn-call" id="btnToggleReady">✓ Sẵn Sàng</button>`);
      const mbDetailBtnHTML = (state.game === 'maubinh' && state.lastMbResult)
        ? `<button class="btn btn-ghost" id="btnMbShowResult">📊 Chi Tiết Ván</button>`
        : '';
      const liengMyP = (rd && rd.phase === 'showdown' && state.game === 'lieng' && rd.players) ? rd.players[me] : null;
      const liengShowBtnHTML = (liengMyP && !liengMyP.shown)
        ? `<button class="btn btn-raise" id="btnLiengShow">👁 Show Bài</button>`
        : '';
      const adminDockBtns = adminMode
        ? `<button class="btn btn-ghost" id="btnAddBotDock">🤖 + Bot</button>
           <button class="btn btn-ghost" id="btnOpenHostDock">💰 Cấp Chip</button>`
        : '';

      ctrlEl.innerHTML = `${liengShowBtnHTML}${mbDetailBtnHTML}${adminDockBtns}${readyBtnHTML}`;
      return;
    }

    if (!rd.players || !rd.players[me]) {
      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">⏳ Đang chờ hết ván hiện tại • Chip: ${fmtChips(mySeat ? mySeat.chips : 0)}</span>
          <span class="hero-hint-sub">Bạn đã ngồi vào bàn — sẽ tham gia ngay khi ván đấu này kết thúc!</span>
        </div>`;
      ctrlEl.innerHTML = `<button class="btn btn-ghost" disabled>⏳ Chờ hết ván...</button>`;
      return;
    }

    if (state.game === 'lieng') {
      const heroP = rd.players[me];
      const hasCards = heroP && heroP.cards && heroP.cards.every(Boolean);
      const ev = hasCards ? R.LiengRules.evaluateHand(heroP.cards) : null;
      const isHeroTurn = rd.turnIdx === me;
      const toCall = heroP ? Math.max(0, rd.currentBet - heroP.bet) : 0;
      const maxTotalBet = heroP ? mySeat.chips + heroP.bet : 0;
      const minRaiseTo = Math.min(maxTotalBet, rd.currentBet + rd.minRaise);

      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">${ev ? `Bài của bạn: ${ev.label}` : 'Đang theo dõi bàn'}</span>
          <span class="hero-hint-sub">Đã góp: <strong>${fmtChips(heroP ? heroP.bet : 0)}</strong> • Cần theo: <strong>${fmtChips(toCall)}</strong> • Hũ: <strong>${fmtChips(rd.pot)}</strong> • ${isHeroTurn ? 'Đến lượt bạn!' : `Chờ ${state.seats[rd.turnIdx]?.name || '...'}`}</span>
        </div>`;

      if (!isHeroTurn) { ctrlEl.innerHTML = `<span class="hero-hint-sub">Đang chờ đối thủ quyết định...</span>`; return; }

      const minRound = Math.min(maxTotalBet, Math.ceil(minRaiseTo / 1000) * 1000);
      const curRaise = Math.max(minRound, Math.min(maxTotalBet, Math.round((state.localRaiseAmount || minRound) / 1000) * 1000));
      state.localRaiseAmount = curRaise;
      ctrlEl.innerHTML = `
        <button class="btn btn-fold" id="btnLiengFold">Úp Bài</button>
        <button class="btn btn-call" id="btnLiengCall">${toCall === 0 ? 'Xem (Check)' : `Theo ${fmtChips(Math.min(mySeat.chips, toCall))}`}</button>
        ${mySeat.chips > toCall ? `
          <div class="bet-slider-box">
            <div class="quick-bets">
              <button class="qb-btn" data-qb="min">Min</button>
              <button class="qb-btn" data-qb="half">½ Pot</button>
              <button class="qb-btn" data-qb="pot">Pot</button>
              <button class="qb-btn" data-qb="allin">All-In</button>
            </div>
            <div class="raise-num-wrap">
              <button class="raise-step-btn" id="btnRaiseMinus" title="Giảm 1.000">−1K</button>
              <input type="number" class="raise-num-input" id="liengRaiseInput" min="${minRound}" max="${maxTotalBet}" step="1000" value="${curRaise}" aria-label="Số tiền tố tròn nghìn" />
              <button class="raise-step-btn" id="btnRaisePlus" title="Tăng 1.000">+1K</button>
            </div>
          </div>
          <button class="btn btn-raise" id="btnLiengRaise">Tố <span id="raiseValText" class="tabular">${fmtChips(curRaise)}</span></button>
        ` : ''}`;
      return;
    }

    if (state.game === 'bacay') {
      const heroP = rd.players[me];
      if (rd.phase === 'betting') {
        leftEl.innerHTML = `
          <div class="hero-hand-summary">
            <span class="hero-strength-label">${heroP && heroP.isChuong ? 'Bạn đang Cầm Chương' : `Cược cửa của bạn: ${fmtChips(heroP ? heroP.bet : 0)}`}</span>
            <span class="hero-hint-sub">Bộ bài 36 lá (A–9) • 10 điểm A♦ lớn nhất</span>
          </div>`;
        ctrlEl.innerHTML = `
          ${heroP && !heroP.isChuong ? `<div class="quick-bets"><button class="qb-btn" data-bc-mult="1">1x</button><button class="qb-btn" data-bc-mult="2">2x</button><button class="qb-btn" data-bc-mult="3">3x</button><button class="qb-btn" data-bc-mult="5">5x</button></div>` : ''}
          <button class="btn btn-primary" id="btnBaCayDeal">🃏 Chia Bài</button>`;
      } else {
        const hasCards = heroP && heroP.cards && heroP.cards.every(Boolean);
        const ev = hasCards ? R.BaCayRules.evaluateHand(heroP.cards) : null;
        leftEl.innerHTML = `
          <div class="hero-hand-summary">
            <span class="hero-strength-label">${ev ? `Bài của bạn: ${ev.label}` : 'Đã chia bài'}</span>
            <span class="hero-hint-sub">Bấm Lật Bài để so điểm với Chương</span>
          </div>`;
        ctrlEl.innerHTML = `<button class="btn btn-primary" id="btnBaCayReveal">✨ Lật Bài & So Điểm</button>`;
      }
      return;
    }

    if (state.game === 'maubinh') {
      const heroP = rd.players[me];
      if (rd.phase === 'comparing') {
        const stepLabel = rd.revealStep === 1 ? 'Đang so Chi Đầu (3 lá)...' : rd.revealStep === 2 ? 'Đang so Chi Giữa (5 lá)...' : 'Đang so Chi Cuối (5 lá)...';
        leftEl.innerHTML = `
          <div class="hero-hand-summary">
            <span class="hero-strength-label">🃏 ${stepLabel}</span>
            <span class="hero-hint-sub">Lật từng Chi theo thứ tự Đầu → Giữa → Cuối</span>
          </div>`;
        ctrlEl.innerHTML = `<span class="hero-hint-sub">⏳ Đang so bài...</span>`;
        return;
      }
      if (!heroP) {
        leftEl.innerHTML = `
          <div class="hero-hand-summary">
            <span class="hero-strength-label">⏳ Bạn sẽ vào từ ván sau</span>
            <span class="hero-hint-sub">Bàn đang xếp bài — chờ ván hiện tại kết thúc</span>
          </div>`;
        ctrlEl.innerHTML = `<span class="hero-hint-sub">Đang xem bàn...</span>`;
        return;
      }

      const validCheck = MauBinhEngine.isArrangementValid(heroP);
      const locked = !!heroP.ready || state.mbSubmitting;
      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">${locked ? '🔒 Đã chốt bài' : (validCheck.ok ? '✓ Bài hợp lệ — Sẵn sàng chốt' : `⚠️ Cảnh báo: ${validCheck.reason}`)}</span>
          <span class="hero-hint-sub">${locked ? 'Đang chờ người chơi khác chốt bài...' : 'Kéo/trượt hoặc chạm 2 lá để đổi • Hết 45s sẽ tự chốt'}</span>
        </div>`;

      if (locked) {
        ctrlEl.innerHTML = `<span class="hero-hint-sub">${state.mbSubmitting ? '⏳ Đang gửi chốt...' : '✓ Đã chốt — Chờ đối thủ...'}</span>`;
        return;
      }

      const hasUndo = state.mbUndoStack.length > 0;
      ctrlEl.innerHTML = `
        <button class="btn btn-ghost" id="btnMbUndo" ${!hasUndo ? 'disabled' : ''}>↩ Hoàn Tác</button>
        <button class="btn btn-ghost" id="btnMbSwap">⇅ 2↔3</button>
        <button class="btn btn-primary" id="btnMbLock">✓ Chốt Bài</button>`;
      return;
    }

    if (state.game === 'catte') {
      const heroP = rd.players[me];
      const isHeroTurn = rd.turnIdx === me;
      const isLeading = !rd.highestCard;
      const cards = (heroP?.cards || []).filter(Boolean);
      const selCard = cards.find(c => c.id === state.localSelectedCt) || null;
      const canBeatSel = selCard && (isLeading || R.CatTeRules.canBeatTrick(selCard, rd.highestCard));

      if (!heroP || heroP.deadTung) {
        leftEl.innerHTML = `
          <div class="hero-hand-summary">
            <span class="hero-strength-label">${heroP && heroP.deadTung ? '☠️ Bạn đã Chết Tùng (0 Tùng sau 4 vòng)' : 'Đang theo dõi bàn Cát Tê'}</span>
            <span class="hero-hint-sub">Chờ những người còn lại hoàn tất Vòng Chưng &amp; Vòng 6</span>
          </div>`;
        ctrlEl.innerHTML = `<span class="hero-hint-sub">Đang xem...</span>`;
        return;
      }

      const turnHint = isHeroTurn
        ? (isLeading
          ? (rd.trickNum === 5 ? 'Vòng 5 (Chưng): Chọn 1 trong 2 lá để Chưng!' : `Vòng ${rd.trickNum}/6: Chọn 1 lá bất kỳ để mở vòng!`)
          : `Vòng ${rd.trickNum}/6: Chọn lá cùng chất ${R.SUIT_SYMBOL[rd.leadSuit]} lớn hơn ${R.cardLabel(rd.highestCard)} để Bắt, hoặc chọn lá bất kỳ để Úp!`)
        : `Đang chờ ${state.seats[rd.turnIdx]?.name || '...'} • Bạn có ${heroP.tungs} Tùng`;

      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">${selCard ? `Đang chọn: ${R.cardLabel(selCard)}` : `Cát Tê • Vòng ${rd.trickNum}/6 • ${heroP.tungs} Tùng`}</span>
          <span class="hero-hint-sub">${turnHint}</span>
        </div>`;

      const playLabel = isLeading
        ? (rd.trickNum === 5 ? '⚡ Chưng Bài' : 'Đánh Mở Vòng')
        : (rd.trickNum === 5 ? '⚡ Bắt Chưng' : 'Đánh Bắt Bài');

      ctrlEl.innerHTML = `
        ${!isLeading ? `<button class="btn btn-fold" id="btnCatTeFold" ${!isHeroTurn || !selCard ? 'disabled' : ''}>Úp Bài (Thiệp)</button>` : ''}
        <button class="btn btn-primary" id="btnCatTePlay" ${!isHeroTurn || !canBeatSel ? 'disabled' : ''}>${playLabel}</button>`;
      return;
    }

    if (isClimbingGame(state.game)) {
      const isHeroTurn = rd.turnIdx === me;
      const rules = climbingRules(state.game);
      const hand = (rd.players[me]?.cards || []).filter(Boolean);
      const chosen = hand.filter(c => state.localSelectedTl.has(c.id));
      const previewCombo = chosen.length ? rules.identifyCombo(chosen) : null;
      const showBaoSam = state.game === 'samloc' && rd.canBaoSam && rd.baoSamId === null;

      // B02 / R05: Explicit inline validation reason when cards are selected
      let inlineErr = '';
      let canPlayNow = false;
      if (chosen.length > 0) {
        if (!previewCombo) {
          inlineErr = state.game === 'tienlenbac'
            ? '❌ TLMB: Bộ không hợp lệ (Đôi cần đồng màu, Sảnh cần đồng chất)'
            : '❌ Bộ bài chưa hợp lệ';
        } else if (rd.mustInclude3S && !chosen.some(c => c.rank === 3 && c.suit === 'S')) {
          inlineErr = '❌ Ván đầu bắt buộc đánh kèm lá 3♠';
        } else if (typeof rules.isForbiddenLastTwo === 'function' && rules.isForbiddenLastTwo(previewCombo, hand)) {
          inlineErr = '❌ TLMB: Không được đánh 2 (Heo) về cuối (Thối 2)!';
        } else if (!rules.canBeat(previewCombo, rd.tableCombo)) {
          inlineErr = state.game === 'tienlenbac'
            ? '❌ TLMB: Cần chặn đúng chất (Rác/Sảnh) hoặc cùng màu (Đôi)'
            : (state.game === 'samloc' ? '❌ Sâm Lốc: Cần giá trị lớn hơn hẳn (không so chất)' : '❌ Chưa đủ lớn để chặn bài trên bàn');
        } else {
          canPlayNow = isHeroTurn;
        }
      }

      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">${inlineErr ? `<span class="inline-err-hint">${inlineErr}</span>` : (previewCombo ? `✓ Đang chọn: ${previewCombo.label}` : (isHeroTurn ? 'Đến lượt bạn đánh bài!' : `Đang chờ ${state.seats[rd.turnIdx]?.name || '...'}`))}</span>
          <span class="hero-hint-sub">${rd.tableCombo ? `Bài cần chặn: ${rd.tableCombo.label}` : 'Vòng mới — Đánh bộ bất kỳ'}</span>
        </div>`;

      if (showBaoSam) {
        ctrlEl.innerHTML = `
          <button class="btn btn-raise" id="btnBaoSam">⚡ Báo Sâm (Xin Làng)</button>
          <button class="btn btn-ghost" id="btnSkipBaoSam">Bỏ Qua Báo Sâm</button>`;
        return;
      }

      ctrlEl.innerHTML = `
        <button class="btn btn-ghost" id="btnTlSort" title="Đổi kiểu sắp bài">${state.tlSortByGroup ? '⇅ Theo Chất/Số' : '⇅ Gom Đôi/Bộ'}</button>
        <button class="btn btn-ghost" id="btnTlClear" ${chosen.length === 0 ? 'disabled' : ''}>✕ Bỏ Chọn</button>
        <button class="btn btn-ghost" id="btnTlHint" ${!isHeroTurn ? 'disabled' : ''}>💡 Gợi Ý</button>
        ${rd.tableCombo ? `<button class="btn btn-fold" id="btnTlPass" ${!isHeroTurn ? 'disabled' : ''}>Bỏ Lượt</button>` : ''}
        <button class="btn btn-primary" id="btnTlPlay" ${!isHeroTurn || (chosen.length > 0 && !canPlayNow) ? 'disabled' : ''}>Đánh Bài</button>`;
    }
  }

  function renderHudRoomHeader() {
    const meta = getRoomMeta(state.roomKey);
    const titleEl = document.getElementById('roomTitleText');
    if (titleEl) {
      const activeCount = state.seats.filter(s => s.active).length;
      titleEl.textContent = `${meta.game.name} • ${meta.room.label.toUpperCase()} (${activeCount}/${meta.game.max})`;
    }
    const stakesEl = document.getElementById('stakesBadge');
    if (stakesEl) stakesEl.textContent = `Sàn ${fmtChips(state.baseBet)}`;

    const showAdmin = isAdmin();
    const hostBtn = document.getElementById('btnHostModal');
    if (hostBtn) hostBtn.style.display = showAdmin ? 'inline-flex' : 'none';
    const addBotBtn = document.getElementById('btnAddBot');
    if (addBotBtn) addBotBtn.style.display = showAdmin ? 'inline-flex' : 'none';
    const lastResBtn = document.getElementById('btnLastMbResult');
    if (lastResBtn) lastResBtn.style.display = (state.game === 'maubinh' && state.lastMbResult) ? 'inline-flex' : 'none';
  }

  function renderAll(shouldBroadcast = true) {
    document.body.classList.remove('theme-crimson', 'theme-navy');
    if (state.theme === 'crimson') document.body.classList.add('theme-crimson');
    if (state.theme === 'navy') document.body.classList.add('theme-navy');
    document.body.classList.toggle('deck-2color', !state.deck4Color);
    const isMbFull = state.view === 'room' && state.game === 'maubinh' && state.round && (state.round.phase === 'comparing' || state.round.phase === 'showdown');
    document.body.classList.toggle('mb-full-arena', !!isMbFull);
    if (state.view !== 'room') return;
    syncLiveSeatsToLedger();
    updateAdminUiVisibility();
    syncRebuyTimers();
    renderHudRoomHeader();
    renderSeats();
    renderTableCenter();
    renderHeroTray();
    renderActionDock();
    if (shouldBroadcast) syncOnline();
  }

  // =========================================================================
  // 4-GAME LOBBY RENDERER & ROOM NAVIGATION
  // =========================================================================
  function renderLobby() {
    const nameInput = document.getElementById('lobbyPlayerName');
    if (nameInput && !nameInput.value && state.playerName) {
      nameInput.value = state.playerName;
    }
    updateAdminUiVisibility();
    updateLobbyBalance();

    const grid = document.getElementById('lobbyGamesGrid');
    if (!grid) return;

    const tagClassByGame = {
      lieng: 'tag-gold',
      bacay: 'tag-red',
      maubinh: 'tag-blue',
      tienlen: '',
      tienlenbac: 'tag-red',
      samloc: 'tag-gold',
      catte: 'tag-blue'
    };

    // Step 1: Root Lobby -> 7 Game Categories
    if (state.lobbyFilter === 'all') {
      grid.innerHTML = `
        <div class="xp-cat-grid">
          ${GAME_CATALOG.map(g => {
            const tagCls = tagClassByGame[g.key] || '';
            return `
              <article class="xp-cat-card" data-open-cat="${g.key}" role="button" tabindex="0" title="Mở danh sách 4 phòng ${g.name}">
                <div class="xp-cat-top">
                  <div class="xp-tc-badge">${g.iconSvg}</div>
                  <div class="xp-tc-meta">
                    <div class="xp-tc-top">
                      <span class="xp-game-tag ${tagCls}">Tối đa ${g.max}P</span>
                      <span class="xp-tc-title">${g.name}</span>
                    </div>
                    <div class="xp-cat-desc">${g.desc}</div>
                  </div>
                </div>
                <div class="xp-cat-foot">
                  <span><span class="online-dot"></span> ${g.rooms.length} Phòng Online</span>
                  <span class="btn btn-primary btn-sm">Chọn Phòng →</span>
                </div>
              </article>
            `;
          }).join('')}
        </div>`;
      if (Net) Net.stopProbe();
      return;
    }

    // Step 2: Selected Category -> 4 Rooms of that Game
    const g = GAME_CATALOG.find(item => item.key === state.lobbyFilter) || GAME_CATALOG[0];
    const tagCls = tagClassByGame[g.key] || '';
    const headerHTML = `
      <div class="xp-cat-header">
        <div class="xp-cat-header-left">
          <button class="btn btn-ghost btn-sm" id="btnBackToCats">← Tất Cả Bộ Môn</button>
          <div class="xp-tc-badge" style="width:42px;height:42px;">${g.iconSvg}</div>
          <div>
            <div style="font-size:15px;font-weight:900;color:var(--gold);">${g.name} • ${g.rooms.length} PHÒNG ONLINE</div>
            <div style="font-size:12px;color:var(--text-secondary);">${g.desc} • Tối đa ${g.max} người • Tự bắt đầu khi tất cả Sẵn sàng</div>
          </div>
        </div>
      </div>`;

    const roomsHTML = g.rooms.map(r => `
      <article class="xp-table-card" data-enter-room="${r.key}" role="button" tabindex="0" title="Bấm để vào ${g.name} — ${r.label}">
        <div class="xp-tc-left">
          <div class="xp-tc-badge">${g.iconSvg}</div>
          <div class="xp-tc-meta">
            <div class="xp-tc-top">
              <span class="xp-game-tag ${tagCls}">${g.name}</span>
              <span class="xp-tc-title">${r.label}</span>
              <span class="xp-room-occ tabular" data-room-occ="${r.key}">👥 …/${g.max}</span>
            </div>
            <div class="xp-tc-stats">
              <span><span class="online-dot"></span> <strong>${r.stakes}</strong></span>
              <span>• Tối đa ${g.max} ghế</span>
              <span>• Sẵn sàng hết → Chơi ngay</span>
            </div>
          </div>
        </div>
        <div class="xp-tc-right">
          <button class="btn btn-ghost btn-sm" data-copy-room="${r.key}" title="Copy link mời vào ${g.name} ${r.label}">🔗</button>
          <button class="btn btn-primary btn-sm" data-enter-room="${r.key}">Vào Phòng</button>
        </div>
      </article>
    `).join('');

    grid.innerHTML = `${headerHTML}${roomsHTML}`;

    if (Net && typeof Net.probeRooms === 'function') {
      const targetCat = g.key;
      Net.probeRooms(g.rooms.map(r => r.key), (rk, info) => {
        if (state.view !== 'lobby' || state.lobbyFilter !== targetCat) return;
        const badge = document.querySelector(`[data-room-occ="${rk}"]`);
        if (!badge) return;
        const cnt = Math.min(g.max, Math.max(0, Number(info.count) || 0));
        badge.classList.toggle('has-players', cnt > 0 && cnt < g.max);
        badge.classList.toggle('full', cnt >= g.max);
        badge.textContent = cnt > 0
          ? `🟢 ${cnt}/${g.max}${info.inProgress ? ' • Đang chơi' : ''}`
          : `👥 0/${g.max}`;
      });
    }
  }

  function showLobby() {
    clearTimers();
    if (Net) Net.disconnect();
    state.view = 'lobby';
    state.roomKey = null;
    state.round = null;
    state.seats = defaultSeats();
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete('room');
      window.history.replaceState({}, '', u.toString());
    } catch (_) {}
    document.body.classList.remove('mb-full-arena');
    document.getElementById('tableShell').style.display = 'none';
    document.getElementById('lobbyScreen').style.display = 'flex';
    document.querySelectorAll('#lobbyFilterBar .xp-filter-pill').forEach(p => {
      p.classList.toggle('active', (p.dataset.filter || 'all') === state.lobbyFilter);
    });
    renderLobby();
  }

  function enterRoom(roomKey, overrideName = null) {
    if (Net && typeof Net.stopProbe === 'function') Net.stopProbe();
    const inputName = overrideName !== null
      ? overrideName
      : (document.getElementById('lobbyPlayerName')?.value || state.playerName || '');
    const cleanName = inputName.trim().slice(0, 16) || `Người chơi ${Math.floor(10 + Math.random() * 89)}`;
    state.playerName = cleanName;
    savePersisted();

    const meta = getRoomMeta(roomKey);
    clearTimers();
    state.view = 'room';
    state.roomKey = meta.room.key;
    state.game = meta.game.key;
    state.baseBet = meta.room.baseBet;
    state.round = null;
    state.handNumber = 0;
    state.seats = defaultSeats();
    state.seats[0].name = cleanName;
    state.seats[0].avatar = initials(cleanName);
    state.seats[0].chips = getLedgerChips(cleanName, 200000);
    state.seats[0].ready = false;

    try {
      const u = new URL(window.location.href);
      u.searchParams.set('room', meta.room.key);
      window.history.replaceState({}, '', u.toString());
    } catch (_) {}

    document.getElementById('lobbyScreen').style.display = 'none';
    document.getElementById('tableShell').style.display = 'flex';
    renderAll(false);

    Net.enterPublicRoom(meta.room.key, cleanName);
  }

  function openInviteModal(roomKey) {
    const meta = getRoomMeta(roomKey);
    document.getElementById('inviteModalTitle').textContent = `${meta.game.icon} ${meta.game.name} — ${meta.room.label.toUpperCase()}`;
    document.getElementById('inviteModalBody').innerHTML = `
      <div class="room-banner">
        <div>
          <div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;font-weight:700;">Bạn được mời vào bàn</div>
          <div style="font-size:18px;font-weight:900;color:var(--gold);margin-top:2px;">${meta.game.name} • ${meta.room.label}</div>
        </div>
        <span class="seat-status-tag tag-info">${meta.room.stakes} • Tối đa ${meta.game.max}P</span>
      </div>
      <div class="rules-section">
        <h3>Nhập tên của bạn để vào phòng ngay</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <input type="text" id="invitePlayerName" class="host-input" style="flex:1;min-width:170px;font-size:14px;padding:9px 12px;" value="${state.playerName || ''}" placeholder="Nhập tên của bạn..." maxlength="16" autofocus />
          <button class="btn btn-call" id="btnConfirmInviteJoin" data-room="${meta.room.key}">▶ Vào Bàn Ngay</button>
        </div>
      </div>
    `;
    document.getElementById('inviteModal').classList.add('open');
    setTimeout(() => document.getElementById('invitePlayerName')?.focus(), 50);
  }

  // =========================================================================
  // HOST CHIP MANAGER MODAL
  // =========================================================================
  function openHostModal(focusSeatId = null) {
    if (!isAdmin()) {
      showToast('Chỉ Admin mới có quyền quản lý chip và ghế!');
      return;
    }
    if (isGuest()) {
      openAdminListModal();
      return;
    }
    renderHostModal(focusSeatId);
    document.getElementById('hostModal').classList.add('open');
  }

  function renderHostModal(focusSeatId = null) {
    const maxCap = getRoomMeta(state.roomKey).game.max;
    document.getElementById('hostModalBody').innerHTML = `
      <div class="host-toolbar">
        <div class="host-field">
          <span>Cược sàn / Chi:</span>
          <select id="hostBaseBet" class="host-select">
            ${[500, 1000, 2000, 5000, 10000, 25000, 50000, 100000].map(v =>
              `<option value="${v}" ${state.baseBet === v ? 'selected' : ''}>${fmtChips(v)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="host-field">
          <span>Cấp đều cả bàn:</span>
          <button class="chip-pill-btn" data-grant-all="50000">+50K tất cả</button>
          <button class="chip-pill-btn" data-grant-all="200000">+200K tất cả</button>
          <button class="chip-pill-btn" data-set-all="500000">Đặt 500K</button>
        </div>
      </div>
      <div class="seat-mgr-list">
        ${state.seats.slice(0, maxCap).map(s => `
          <div class="seat-mgr-row ${!s.active ? 'inactive' : ''}" style="${focusSeatId === s.id ? 'border-color:var(--gold);background:rgba(229,184,92,0.08);' : ''}">
            <div class="avatar-circle" style="width:32px;height:32px;font-size:12px;background:${s.color};">${s.avatar}</div>
            <input type="text" class="host-input" data-seat-name="${s.id}" value="${s.name}" maxlength="16" />
            <select class="host-select" data-seat-role="${s.id}" ${s.isRemote ? 'disabled' : ''}>
              ${s.id === mySeatId()
                ? `<option value="human" selected>Người chơi</option>`
                : s.isRemote
                  ? `<option value="remote" selected>🟢 Online</option>`
                  : `<option value="bot" ${s.active && s.isBot ? 'selected' : ''}>AI Bot</option>
                     <option value="empty" ${!s.active ? 'selected' : ''}>Ghế Trống</option>`
              }
            </select>
            <input type="number" class="host-input tabular" data-seat-chips="${s.id}" value="${s.chips}" min="0" step="1000" />
            <div class="chip-quick-bar">
              <button class="chip-pill-btn" data-add-chip="${s.id}" data-amt="10000">+10K</button>
              <button class="chip-pill-btn" data-add-chip="${s.id}" data-amt="100000">+100K</button>
              <button class="chip-pill-btn" data-add-chip="${s.id}" data-amt="1000000">+1M</button>
              <button class="chip-pill-btn neg" data-add-chip="${s.id}" data-amt="-50000">-50K</button>
              ${s.isRemote ? `<button class="chip-pill-btn neg" data-kick-seat="${s.id}" title="Mời người chơi này rời bàn">✕ Đá</button>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--text-secondary);">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-ghost btn-sm" id="btnAddBotModal">🤖 + Thêm 1 Bot</button>
          <button class="btn btn-fold btn-sm" id="btnRemoveAllBots">Xóa hết Bot</button>
        </div>
        <button class="btn btn-primary btn-sm" id="btnCloseHostDone">Xong</button>
      </div>`;
  }

  // =========================================================================
  // ADMIN PLAYER LIST & CHIP CONTROL MODAL (v28)
  // =========================================================================
  function escHtml(str) {
    return String(str || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function fmtLastSeen(ts) {
    if (!ts) return '—';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'Vừa xong';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function findLiveSeatByKey(playerKey) {
    if (state.view !== 'room') return null;
    return state.seats.find(s => s.active && !s.isBot && normalizePlayerKey(s.name) === playerKey) || null;
  }

  function adjustPlayerChipsByAdmin(playerKey, rawDelta) {
    if (!isAdmin()) {
      showToast('Chỉ Admin mới có quyền chỉnh chip trong List!');
      return;
    }
    const delta = Math.round(Number(rawDelta) || 0);
    if (!delta) {
      showToast('Vui lòng nhập số chip > 0!');
      return;
    }
    const entry = state.playerLedger[playerKey];
    if (!entry) return;

    const liveSeat = findLiveSeatByKey(playerKey);
    const currentChips = liveSeat ? liveSeat.chips : entry.chips;
    const nextChips = Math.max(0, Math.round(currentChips + delta));
    const applied = nextChips - currentChips;

    entry.chips = nextChips;
    entry.lastSeen = Date.now();
    if (applied > 0) entry.totalAdded = (entry.totalAdded || 0) + applied;
    else if (applied < 0) entry.totalWithdrawn = (entry.totalWithdrawn || 0) + Math.abs(applied);
    savePlayerLedger();

    if (liveSeat) {
      if (isGuest()) {
        Net.sendToHost({ type: 'ADMIN_ADJUST_CHIPS', targetName: entry.name, delta });
      } else {
        liveSeat.chips = nextChips;
        if (liveSeat.chips >= state.baseBet) liveSeat.rebuyEndsAt = null;
        renderAll();
        const verb = applied >= 0 ? `cấp +${fmtChips(applied)}` : `rút ${fmtChips(Math.abs(applied))}`;
        const msg = `👑 Admin đã ${verb} chip cho ${entry.name} (còn ${fmtChips(nextChips)})`;
        Net.broadcastToast(msg);
      }
    }

    SFX.chip();
    const actionLabel = applied >= 0 ? `Thêm +${fmtChips(applied)}` : `Rút -${fmtChips(Math.abs(applied))}`;
    showToast(`👑 ${entry.name}: ${actionLabel} chip (Hiện có: ${fmtChips(nextChips)})`);
    pushLog(`👑 Admin ${actionLabel} chip cho ${entry.name} → ${fmtChips(nextChips)}`);
    updateLobbyBalance();
    renderAdminListModal();
  }

  function openAdminListModal() {
    if (!isAdmin()) {
      showToast('Chỉ Admin (Mon1712) mới mở được Danh sách người chơi!');
      return;
    }
    syncLiveSeatsToLedger();
    renderAdminListModal();
    document.getElementById('adminListModal').classList.add('open');
  }

  function renderAdminListModal() {
    const body = document.getElementById('adminListModalBody');
    if (!body) return;
    syncLiveSeatsToLedger();

    const entries = Object.entries(state.playerLedger || {}).map(([key, item]) => {
      const liveSeat = findLiveSeatByKey(key);
      return {
        key,
        name: item.name,
        chips: liveSeat ? liveSeat.chips : (item.chips || 0),
        lastSeen: item.lastSeen || 0,
        lastRoom: item.lastRoom || 'Sảnh CLB',
        handsPlayed: item.handsPlayed || 1,
        color: item.color || AVATAR_COLORS[0],
        inRoom: !!liveSeat
      };
    });

    entries.sort((a, b) => {
      if (a.inRoom !== b.inRoom) return a.inRoom ? -1 : 1;
      return (b.lastSeen || 0) - (a.lastSeen || 0);
    });

    const totalPlayers = entries.length;
    const totalChips = entries.reduce((sum, e) => sum + (e.chips || 0), 0);
    const onlineCount = entries.filter(e => e.inRoom).length;

    const q = (state.adminSearch || '').trim().toLowerCase();
    const filtered = q
      ? entries.filter(e => e.name.toLowerCase().includes(q) || e.lastRoom.toLowerCase().includes(q))
      : entries;

    const stepPresets = [10000, 50000, 100000, 500000, 1000000];
    const stepVal = state.adminStepAmount || 50000;

    body.innerHTML = `
      <div class="admin-list-summary">
        <div class="admin-stat-box">
          <div class="admin-stat-lbl">Đã Từng Chơi</div>
          <div class="admin-stat-val tabular">${totalPlayers} người</div>
        </div>
        <div class="admin-stat-box">
          <div class="admin-stat-lbl">Tổng Chip CLB</div>
          <div class="admin-stat-val tabular">${fmtChips(totalChips)}</div>
        </div>
        <div class="admin-stat-box">
          <div class="admin-stat-lbl">Đang Trong Bàn</div>
          <div class="admin-stat-val tabular" style="color:#6df5a6;">${onlineCount} người</div>
        </div>
      </div>

      <div class="admin-list-toolbar">
        <input type="text" id="adminSearchInput" class="admin-search-input" placeholder="🔍 Tìm tên người chơi..." value="${escHtml(state.adminSearch || '')}" />
        <div class="admin-step-pills">
          <span style="font-size:11px;color:var(--text-secondary);font-weight:700;margin-right:2px;">Mức nhanh:</span>
          ${stepPresets.map(v => `
            <button class="admin-step-pill ${stepVal === v ? 'active' : ''}" data-admin-step="${v}">${fmtChips(v)}</button>
          `).join('')}
        </div>
      </div>

      <div class="admin-player-list">
        ${filtered.length ? filtered.map(e => `
          <div class="admin-player-row ${e.inRoom ? 'in-room' : ''}" data-player-key="${escHtml(e.key)}">
            <div class="avatar-circle" style="width:34px;height:34px;font-size:12px;background:${e.color};">${escHtml(initials(e.name))}</div>
            <div class="admin-player-info">
              <div class="admin-player-name">
                <span>${escHtml(e.name)}</span>
                ${e.inRoom ? `<span class="admin-live-badge">● Trong bàn</span>` : ''}
              </div>
              <div class="admin-player-meta">${escHtml(e.lastRoom)} • ${e.handsPlayed} ván • ${fmtLastSeen(e.lastSeen)}</div>
            </div>
            <div class="admin-player-chips tabular ${e.chips <= 0 ? 'broke' : ''}">
              ${e.chips.toLocaleString('vi-VN')}
            </div>
            <div class="admin-player-actions">
              <input type="number" class="admin-chip-input tabular" data-admin-amt-input="${escHtml(e.key)}" value="${stepVal}" min="1000" step="1000" aria-label="Số chip thao tác cho ${escHtml(e.name)}" />
              <button class="admin-btn-add" data-admin-add="${escHtml(e.key)}" title="Thêm chip cho ${escHtml(e.name)}">＋ Thêm</button>
              <button class="admin-btn-sub" data-admin-sub="${escHtml(e.key)}" title="Rút chip của ${escHtml(e.name)}">－ Rút</button>
            </div>
          </div>
        `).join('') : `
          <div class="admin-empty-state">
            ${totalPlayers === 0
              ? 'Chưa có người chơi nào tham gia ván đấu. Chỉ những người đã từng chơi ít nhất 1 ván mới được lưu tại đây.'
              : 'Không tìm thấy người chơi phù hợp với từ khóa.'}
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // READY SYSTEM, BOTS & DISPATCH
  // =========================================================================
  function checkAutoStart() {
    if (isGuest()) return false;
    if (state.round && state.round.phase !== 'showdown') return false;
    const activeSeats = state.seats.filter(x => x.active);
    if (activeSeats.length >= 2 && activeSeats.every(x => x.ready && x.chips >= state.baseBet)) {
      const msg = '✅ Tất cả đã sẵn sàng — Tự động bắt đầu ván mới!';
      showToast(msg);
      Net.broadcastToast(msg);
      renderAll();
      schedule(() => {
        const curActive = state.seats.filter(x => x.active);
        if ((!state.round || state.round.phase === 'showdown') && curActive.length >= 2 && curActive.every(x => x.ready && x.chips >= state.baseBet)) {
          startNewHand();
        }
      }, 450);
      return true;
    }
    return false;
  }

  function toggleReady(seatId) {
    const localSeat = state.seats[seatId];
    if (localSeat && localSeat.chips < state.baseBet) {
      if (seatId === mySeatId()) {
        showToast('💸 Bạn đã hết chip — hãy bơm thêm chip để Sẵn sàng!');
        SFX.error();
      }
      return;
    }
    if (isGuest()) {
      Net.sendToHost({ type: 'TOGGLE_READY' });
      SFX.card();
      return;
    }
    const s = state.seats[seatId];
    if (!s || !s.active) return;
    s.ready = !s.ready;
    SFX.card();
    if (!checkAutoStart()) {
      renderAll();
    }
  }

  function _doAddOneBot() {
    const maxCap = getRoomMeta(state.roomKey).game.max;
    const empty = state.seats.find(s => s.id > 0 && s.id < maxCap && !s.active);
    if (!empty) {
      showToast(`Phòng đã đủ ${maxCap}/${maxCap} người! Không thể thêm Bot.`);
      SFX.error();
      return;
    }
    const def = defaultSeats()[empty.id];
    empty.active = true;
    empty.isBot = true;
    empty.isRemote = false;
    empty.ready = true; // AI bots are always ready
    empty.peerId = null;
    empty.name = def.name;
    empty.avatar = def.avatar;
    if (empty.chips < state.baseBet) empty.chips = 200000;
    SFX.chip();
    const msg = `🤖 Admin đã thêm ${empty.name} vào Ghế ${empty.id + 1}`;
    showToast(msg);
    Net.broadcastToast(msg);
    if (document.getElementById('hostModal').classList.contains('open')) renderHostModal(empty.id);
    if (!checkAutoStart()) {
      renderAll();
    }
  }

  function addOneBot() {
    if (!isAdmin()) {
      showToast('Chỉ Admin mới có quyền thêm Bot!');
      SFX.error();
      return;
    }
    if (isGuest()) {
      Net.sendToHost({ type: 'ADMIN_ADD_BOT' });
      SFX.chip();
      return;
    }
    _doAddOneBot();
  }

  function _doRemoveAllBots() {
    let removed = 0;
    state.seats.forEach(s => {
      if (s.id > 0 && s.active && s.isBot && !s.isRemote) {
        s.active = false;
        s.isBot = false;
        s.ready = false;
        removed++;
      }
    });
    if (removed > 0) {
      clearTimers();
      state.round = null;
      cancelAutoNextForLeave();
      renderAll();
      showToast(`Đã xóa ${removed} Bot khỏi bàn.`);
      if (document.getElementById('hostModal').classList.contains('open')) renderHostModal();
    } else {
      showToast('Hiện không có Bot nào trên bàn.');
    }
  }

  function removeAllBots() {
    if (!isAdmin()) {
      showToast('Chỉ Admin mới có quyền xóa Bot!');
      SFX.error();
      return;
    }
    if (isGuest()) {
      Net.sendToHost({ type: 'ADMIN_REMOVE_BOTS' });
      return;
    }
    _doRemoveAllBots();
  }

  function startNewHand() {
    if (isGuest()) return;
    stopAutoNextTimer();
    const activeSeats = state.seats.filter(s => s.active);
    if (activeSeats.length < 2) {
      showToast('Cần tối thiểu 2 người trong phòng để bắt đầu!');
      SFX.error();
      return;
    }
    if (!activeSeats.every(s => s.ready)) {
      showToast('Tất cả người chơi phải bấm "Sẵn Sàng" trước khi bắt đầu!');
      SFX.error();
      return;
    }
    state.someoneLeftSinceHand = false;
    const meta = state.roomKey ? getRoomMeta(state.roomKey) : null;
    const roomLabel = meta ? `${meta.game.name} • ${meta.room.label}` : null;
    activeSeats.forEach(s => {
      if (!s.isBot) recordPlayerPlayed(s.name, s.chips, roomLabel, true);
    });
    if (state.game === 'lieng') LiengEngine.startHand();
    else if (state.game === 'bacay') BaCayEngine.startBetting();
    else if (state.game === 'maubinh') MauBinhEngine.startHand();
    else if (state.game === 'catte') CatTeEngine.startHand();
    else if (isClimbingGame(state.game)) TienLenEngine.startHand();
  }

  function setupNetwork() {
    if (!Net) return;
    Net.init({
      onStatusChange() {
        if (state.view === 'room') renderHudRoomHeader();
      },
      onError(msg) {
        showToast(msg);
        SFX.error();
      },
      onForceLobby() {
        showLobby();
      },
      onToast(text) { showToast(text); },
      getRoomProbeInfo() {
        return {
          count: state.seats.filter(s => s.active).length,
          inProgress: !!(state.round && state.round.phase !== 'showdown')
        };
      },
      getLocalChips() {
        const s = state.seats[mySeatId()];
        return s && typeof s.chips === 'number' ? s.chips : null;
      },
      getHandoverSnapshot() {
        try {
          const leavingId = mySeatId();
          const leavingSeat = state.seats[leavingId];
          const leavingName = leavingSeat ? leavingSeat.name : 'Một người chơi';
          return JSON.parse(JSON.stringify({
            game: state.game,
            theme: state.theme,
            baseBet: state.baseBet,
            dealerIdx: state.dealerIdx,
            chuongIdx: state.chuongIdx,
            handNumber: state.handNumber,
            seats: state.seats,
            round: state.round,
            leavingId,
            leavingName
          }));
        } catch (_) {
          return null;
        }
      },
      onHostReady(roomKey, hostName, isOnline, isMigrating = false, carryChips = null, handover = null, assignedSeatId = 0) {
        const meta = getRoomMeta(roomKey);
        if (isMigrating && handover && Array.isArray(handover.seats)) {
          clearTimers();
          state.game = handover.game || meta.game.key;
          state.theme = handover.theme || state.theme;
          state.baseBet = handover.baseBet || meta.room.baseBet;
          state.dealerIdx = handover.dealerIdx || 0;
          state.chuongIdx = handover.chuongIdx || 0;
          state.handNumber = handover.handNumber || 0;
          state.seats = handover.seats;
          state.round = handover.round || null;

          // Keep our own exact seat & mark it local
          const myS = state.seats[assignedSeatId];
          if (myS) {
            myS.active = true;
            myS.isRemote = false;
            myS.isBot = false;
            myS.peerId = null;
          }
          // Handle the leaving player identically to any other player leaving
          const lid = handover.leavingId;
          const lName = handover.leavingName || 'Một người chơi';
          const ls = state.seats[lid];
          if (ls) {
            if (ls.name && !ls.isBot && state.playerLedger[normalizePlayerKey(ls.name)]) {
              recordPlayerPlayed(ls.name, ls.chips, `${meta.game.name} • ${meta.room.label}`, false);
            }
            ls.active = false; ls.isRemote = false; ls.ready = false; ls.peerId = null; ls.isBot = false;
          }
          cancelAutoNextForLeave();
          showToast(`⚠️ ${lName} đã rời phòng`);
          if (state.round && state.round.players && state.round.players[lid]) {
            if (state.game === 'lieng' && state.round.turnIdx === lid) LiengEngine.act(lid, 'fold');
            else if (isClimbingGame(state.game) && state.round.turnIdx === lid) TienLenEngine.passTurn(lid);
            else if (state.game === 'catte' && state.round.phase === 'playing' && state.round.turnIdx === lid) {
              const c0 = state.round.players[lid].cards?.[0];
              if (c0) CatTeEngine.executePlay(lid, c0.id, !!state.round.highestCard);
            } else if (state.game === 'maubinh' && state.round.phase === 'arranging' && !state.round.players[lid].ready) {
              const p = state.round.players[lid];
              if (!MauBinhEngine.isArrangementValid(p).ok) {
                const arr = R.MauBinhRules.autoArrange(p.all);
                p.chi1 = arr.chi1; p.chi2 = arr.chi2; p.chi3 = arr.chi3;
              }
              p.ready = true;
              p.tag = 'Tự chốt (rời bàn)';
              if (state.round.order.every(id => state.round.players[id].ready)) {
                MauBinhEngine.finishAndScore();
                return;
              }
            }
          }
          renderAll();
          return;
        }

        if (isMigrating) {
          // Fallback if previous peer closed abruptly without snapshot: keep our seat & chips untouched
          clearTimers();
          state.round = null;
          cancelAutoNextForLeave();
          state.seats = defaultSeats();
          const myS = state.seats[assignedSeatId] || state.seats[0];
          state.seats.forEach(s => { s.active = false; s.isRemote = false; s.isBot = false; s.ready = false; });
          myS.active = true;
          myS.name = hostName;
          myS.avatar = initials(hostName);
          myS.chips = typeof carryChips === 'number' ? carryChips : getLedgerChips(hostName, 200000);
          myS.ready = false;
          renderAll();
          return;
        }

        clearTimers();
        state.round = null;
        state.someoneLeftSinceHand = false;
        state.seats = defaultSeats();
        state.seats[0].name = hostName;
        state.seats[0].avatar = initials(hostName);
        state.seats[0].chips = typeof carryChips === 'number' ? carryChips : getLedgerChips(hostName, 200000);
        state.seats[0].ready = false;
        showToast(isOnline
          ? `🟢 Đã vào bàn ${meta.game.name} • ${meta.room.label}!`
          : `Đã mở ${meta.game.name} • ${meta.room.label} (Offline)`);
        renderAll();
      },
      onHostAssignSeat(peerId, guestName, carryChips = null, preferredSeatId = null) {
        const meta = getRoomMeta(state.roomKey);
        const maxCap = meta.game.max;
        const me = mySeatId();

        // Seamless reconnect during handover: reattach player to their exact preserved seat silently
        if (preferredSeatId !== null && preferredSeatId >= 0 && preferredSeatId < maxCap && preferredSeatId !== me) {
          const existingSeat = state.seats[preferredSeatId];
          if (existingSeat && existingSeat.active && !existingSeat.isBot && normalizePlayerKey(existingSeat.name) === normalizePlayerKey(guestName)) {
            existingSeat.isRemote = true;
            existingSeat.peerId = peerId;
            renderAll();
            return existingSeat.id;
          }
        }

        let target = state.seats.find(s => s.id !== me && s.id < maxCap && !s.active && !s.isRemote);
        if (!target) target = state.seats.find(s => s.id !== me && s.id < maxCap && !s.isRemote);
        if (!target) return null;
        target.active = true;
        target.isBot = false;
        target.isRemote = true;
        target.ready = false;
        target.peerId = peerId;
        target.name = guestName || `Khách ${target.id + 1}`;
        target.avatar = initials(target.name);
        target.chips = typeof carryChips === 'number' ? Math.max(0, Math.round(carryChips)) : getLedgerChips(target.name, 200000);
        const msg = `🟢 ${target.name} đã vào Ghế ${target.id + 1}!`;
        showToast(msg);
        Net.broadcastToast(msg);
        renderAll();
        return target.id;
      },
      onHostBroadcastNeeded() {
        syncOnline();
      },
      onHostGuestLeft(seatId, guestName) {
        const s = state.seats[seatId];
        if (s) {
          if (s.name && !s.isBot && state.playerLedger[normalizePlayerKey(s.name)]) {
            const meta = state.roomKey ? getRoomMeta(state.roomKey) : null;
            recordPlayerPlayed(s.name, s.chips, meta ? `${meta.game.name} • ${meta.room.label}` : null, false);
          }
          s.active = false;
          s.isRemote = false;
          s.ready = false;
          s.peerId = null;
          s.isBot = false;
        }
        cancelAutoNextForLeave();
        const leaveMsg = `⚠️ ${guestName} đã rời phòng`;
        showToast(leaveMsg);
        Net.broadcastToast(leaveMsg);
        if (state.round && state.round.players && state.round.players[seatId]) {
          if (state.game === 'lieng' && state.round.turnIdx === seatId) LiengEngine.act(seatId, 'fold');
          else if (isClimbingGame(state.game) && state.round.turnIdx === seatId) TienLenEngine.passTurn(seatId);
          else if (state.game === 'catte' && state.round.phase === 'playing' && state.round.turnIdx === seatId) {
            const c0 = state.round.players[seatId].cards?.[0];
            if (c0) CatTeEngine.executePlay(seatId, c0.id, !!state.round.highestCard);
          }
          else if (state.game === 'maubinh' && state.round.phase === 'arranging' && !state.round.players[seatId].ready) {
            const p = state.round.players[seatId];
            if (!MauBinhEngine.isArrangementValid(p).ok) {
              const arr = R.MauBinhRules.autoArrange(p.all);
              p.chi1 = arr.chi1; p.chi2 = arr.chi2; p.chi3 = arr.chi3;
            }
            p.ready = true;
            p.tag = 'Tự chốt (rời bàn)';
            if (state.round.order.every(id => state.round.players[id].ready)) {
              MauBinhEngine.finishAndScore();
              return;
            }
          }
        }
        renderAll();
      },
      onHostGuestAction(seatId, msg) {
        if (!msg || !msg.type) return;
        const senderIsAdmin = ADMIN_NAMES.has(normalizePlayerKey(state.seats[seatId]?.name));
        if (msg.type === 'TOGGLE_READY') toggleReady(seatId);
        else if (msg.type === 'LIENG_ACT') LiengEngine.act(seatId, msg.action, msg.amount);
        else if (msg.type === 'LIENG_SHOW') LiengEngine.showCards(seatId);
        else if (msg.type === 'BACAY_BET') BaCayEngine.setBet(seatId, msg.mult);
        else if (msg.type === 'BACAY_DEAL') BaCayEngine.dealCards();
        else if (msg.type === 'BACAY_REVEAL') BaCayEngine.showdown();
        else if (msg.type === 'MB_SWAP') MauBinhEngine.swapCards(seatId, msg.from, msg.to);
        else if (msg.type === 'MB_SET_LAYOUT') MauBinhEngine.applyLayoutByIds(seatId, msg.layout);
        else if (msg.type === 'MB_AUTO') MauBinhEngine.autoSort(seatId);
        else if (msg.type === 'MB_SWAP_23') MauBinhEngine.swapMidBot(seatId);
        else if (msg.type === 'MB_READY') MauBinhEngine.lockHand(seatId);
        else if (msg.type === 'TL_PLAY') TienLenEngine.handleRemotePlay(seatId, msg.cardIds);
        else if (msg.type === 'TL_PASS') TienLenEngine.passTurn(seatId);
        else if (msg.type === 'SAM_BAO') TienLenEngine.declareBaoSam(seatId);
        else if (msg.type === 'CATTE_PLAY') CatTeEngine.executePlay(seatId, msg.cardId, !!msg.forceFold);
        else if (msg.type === 'ADMIN_ADD_BOT' && senderIsAdmin) _doAddOneBot();
        else if (msg.type === 'ADMIN_REMOVE_BOTS' && senderIsAdmin) _doRemoveAllBots();
        else if (msg.type === 'ADMIN_ADJUST_CHIPS' && senderIsAdmin) {
          const tKey = normalizePlayerKey(msg.targetName);
          const delta = Math.round(Number(msg.delta) || 0);
          const targetSeat = state.seats.find(x => x.active && !x.isBot && normalizePlayerKey(x.name) === tKey);
          if (targetSeat && delta) {
            targetSeat.chips = Math.max(0, Math.round(targetSeat.chips + delta));
            if (targetSeat.chips >= state.baseBet) targetSeat.rebuyEndsAt = null;
            renderAll();
            const verb = delta > 0 ? `cấp +${fmtChips(delta)}` : `rút ${fmtChips(Math.abs(delta))}`;
            const m = `👑 Admin đã ${verb} chip cho ${targetSeat.name} (còn ${fmtChips(targetSeat.chips)})`;
            showToast(m); Net.broadcastToast(m);
          }
        }
        else if (msg.type === 'EMOJI' && msg.emoji) {
          FX.popEmoji(seatId, String(msg.emoji).slice(0, 4));
          Net.broadcastEmoji(seatId, String(msg.emoji).slice(0, 4));
        }
      },
      onGuestJoined(seatId, roomKey, isMigrating = false) {
        if (isMigrating) return;
        const meta = getRoomMeta(roomKey);
        showToast(`🟢 Đã vào ${meta.game.name} • ${meta.room.label} (Ghế ${seatId + 1})!`);
        SFX.win();
      },
      onGuestState(payload) {
        applyGuestState(payload);
      },
      onEmoji(seatId, emoji) {
        if (seatId !== mySeatId()) {
          FX.popEmoji(seatId, emoji);
        }
      }
    });
  }

  function sendEmoji(emoji) {
    const clean = String(emoji || '').slice(0, 4);
    if (!clean) return;
    const me = mySeatId();
    FX.popEmoji(me, clean);
    if (isGuest()) {
      Net.sendToHost({ type: 'EMOJI', emoji: clean });
    } else {
      Net.broadcastEmoji(me, clean);
    }
  }

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  function bindEvents() {
    // Lobby interactions
    const lobbyNameEl = document.getElementById('lobbyPlayerName');
    lobbyNameEl.addEventListener('input', (e) => {
      state.playerName = e.target.value.trim().slice(0, 16);
      updateAdminUiVisibility();
      updateLobbyBalance();
    });
    lobbyNameEl.addEventListener('change', (e) => {
      state.playerName = e.target.value.trim().slice(0, 16);
      savePersisted();
      updateAdminUiVisibility();
      updateLobbyBalance();
    });
    document.getElementById('btnAdminList')?.addEventListener('click', () => openAdminListModal());
    document.getElementById('btnTableAdminList')?.addEventListener('click', () => openAdminListModal());
    document.getElementById('adminListModalBody')?.addEventListener('input', (e) => {
      if (e.target.id === 'adminSearchInput') {
        const pos = e.target.selectionStart || 0;
        state.adminSearch = e.target.value;
        renderAdminListModal();
        const inp = document.getElementById('adminSearchInput');
        if (inp) {
          inp.focus();
          try { inp.setSelectionRange(pos, pos); } catch (_) {}
        }
      }
    });
    document.getElementById('adminListModalBody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.adminStep) {
        state.adminStepAmount = Number(btn.dataset.adminStep) || 50000;
        SFX.chip();
        renderAdminListModal();
        return;
      }
      if (btn.dataset.adminAdd || btn.dataset.adminSub) {
        const isAdd = !!btn.dataset.adminAdd;
        const key = isAdd ? btn.dataset.adminAdd : btn.dataset.adminSub;
        const row = btn.closest('.admin-player-row');
        const inp = row ? row.querySelector('.admin-chip-input') : null;
        const amt = Math.max(0, Math.round(Number(inp ? inp.value : state.adminStepAmount) || 0));
        adjustPlayerChipsByAdmin(key, isAdd ? amt : -amt);
      }
    });
    document.getElementById('btnLobbyRules').addEventListener('click', () => {
      document.getElementById('rulesModal').classList.add('open');
    });
    document.getElementById('lobbyFilterBar')?.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-filter]');
      if (!pill) return;
      state.lobbyFilter = pill.dataset.filter || 'all';
      document.querySelectorAll('#lobbyFilterBar .xp-filter-pill').forEach(p => {
        p.classList.toggle('active', p === pill);
      });
      renderLobby();
    });

    document.getElementById('lobbyGamesGrid').addEventListener('click', (e) => {
      if (e.target.closest('#btnBackToCats')) {
        state.lobbyFilter = 'all';
        document.querySelectorAll('#lobbyFilterBar .xp-filter-pill').forEach(p => {
          p.classList.toggle('active', p.dataset.filter === 'all');
        });
        renderLobby();
        return;
      }
      const catCard = e.target.closest('[data-open-cat]');
      if (catCard) {
        const cat = catCard.dataset.openCat;
        state.lobbyFilter = cat;
        document.querySelectorAll('#lobbyFilterBar .xp-filter-pill').forEach(p => {
          p.classList.toggle('active', p.dataset.filter === cat);
        });
        SFX.card();
        renderLobby();
        return;
      }
      const copyBtn = e.target.closest('[data-copy-room]');
      if (copyBtn) {
        e.stopPropagation();
        const u = new URL(window.location.href);
        u.searchParams.set('room', copyBtn.dataset.copyRoom);
        navigator.clipboard?.writeText(u.toString())
          .then(() => showToast('Đã copy link mời phòng — gửi cho bạn bè!'))
          .catch(() => showToast(u.toString()));
        return;
      }
      const enterBtn = e.target.closest('[data-enter-room]');
      if (enterBtn) {
        enterRoom(enterBtn.dataset.enterRoom);
      }
    });
    document.getElementById('lobbyGamesGrid').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('[data-open-cat], [data-enter-room]');
      if (!card || e.target.closest('button')) return;
      e.preventDefault();
      card.click();
    });

    // Floating X-Poker Emoji Reaction Bar
    const reactToggle = document.getElementById('btnReactToggle');
    const reactTray = document.getElementById('xpReactTray');
    if (reactToggle && reactTray) {
      reactToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        reactTray.classList.toggle('open');
      });
      reactTray.addEventListener('click', (e) => {
        const item = e.target.closest('[data-emoji]');
        if (!item) return;
        e.stopPropagation();
        sendEmoji(item.dataset.emoji);
        reactTray.classList.remove('open');
      });
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#xpReactWrap')) reactTray.classList.remove('open');
      });
    }

    // Direct Invite Modal
    document.getElementById('inviteModalBody').addEventListener('click', (e) => {
      const btn = e.target.closest('#btnConfirmInviteJoin');
      if (!btn) return;
      const name = (document.getElementById('invitePlayerName')?.value || '').trim();
      document.getElementById('inviteModal').classList.remove('open');
      enterRoom(btn.dataset.room, name);
    });
    document.getElementById('inviteModalBody').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'invitePlayerName') {
        document.getElementById('btnConfirmInviteJoin')?.click();
      }
    });

    // Table HUD Buttons
    document.getElementById('btnLeaveToLobby').addEventListener('click', () => {
      const me = mySeatId();
      if (state.game === 'maubinh' && state.round && state.round.phase !== 'showdown' && state.round.players && state.round.players[me]) {
        state.leaveAfterHand = !state.leaveAfterHand;
        showToast(state.leaveAfterHand ? '🚪 Bạn sẽ rời bàn sau khi ván này kết thúc.' : '✓ Đã hủy yêu cầu rời sau ván.');
        renderHeroTray();
        return;
      }
      showLobby();
    });
    document.getElementById('btnLastMbResult')?.addEventListener('click', () => MauBinhEngine.openResultModal());
    document.getElementById('btnCopyRoomLink').addEventListener('click', () => {
      const url = Net.getInviteUrl();
      navigator.clipboard?.writeText(url)
        .then(() => showToast('🔗 Đã copy link phòng — gửi cho bạn bè để vào chung bàn!'))
        .catch(() => showToast(url));
    });
    document.getElementById('btnAddBot').addEventListener('click', () => addOneBot());
    document.getElementById('btnHostModal').addEventListener('click', () => openHostModal(null));
    document.getElementById('btnRulesModal').addEventListener('click', () => document.getElementById('rulesModal').classList.add('open'));
    document.getElementById('btnDeckToggle').addEventListener('click', () => {
      state.deck4Color = !state.deck4Color;
      savePersisted();
      renderAll(false);
      showToast(state.deck4Color ? '🃏 Bộ bài 4 màu (X-Poker: ♥ Đỏ • ♦ Xanh dương • ♣ Xanh lá • ♠ Đen)' : '🃏 Bộ bài 2 màu cổ điển');
    });
    document.getElementById('btnThemeCycle').addEventListener('click', () => {
      const order = ['emerald', 'crimson', 'navy'];
      state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
      savePersisted(); renderAll();
      showToast(`Đã đổi mặt bàn: ${{ emerald: 'WPT Emerald', crimson: 'N8 Crimson', navy: 'Royal Midnight' }[state.theme]}`);
    });
    document.getElementById('btnSfxToggle').addEventListener('click', (e) => {
      SFX.enabled = !SFX.enabled;
      e.currentTarget.textContent = SFX.enabled ? '🔊' : '🔇';
      if (!SFX.enabled && typeof window.speechSynthesis !== 'undefined') {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      showToast(SFX.enabled ? 'Đã bật âm thanh & giọng đọc' : 'Đã tắt âm thanh');
    });
    window.addEventListener('pointerdown', () => SFX.init(), { once: true });

    document.querySelectorAll('.modal-backdrop').forEach(bg => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg || e.target.closest('[data-close-modal]')) bg.classList.remove('open');
      });
    });

    document.getElementById('seatsLayer').addEventListener('click', (e) => {
      const plate = e.target.closest('[data-open-host]');
      if (plate && isAdmin()) openHostModal(Number(plate.dataset.openHost));
    });

    // Mậu Binh smooth Pointer Drag & Slide (Mouse + Mobile Touch) + Click fallback
    let mbDrag = null;
    let mbSuppressClick = false;
    const heroTray = document.getElementById('heroTray');

    function cleanupMbDrag() {
      if (!mbDrag) return;
      if (mbDrag.ghost) mbDrag.ghost.remove();
      if (mbDrag.srcEl) mbDrag.srcEl.classList.remove('mb-dragging');
      if (mbDrag.hoverEl) mbDrag.hoverEl.classList.remove('mb-drop-target');
      mbDrag = null;
    }

    heroTray.addEventListener('pointerdown', (e) => {
      const cardEl = e.target.closest('[data-mb-chi]');
      if (!cardEl || state.game !== 'maubinh' || !state.round || state.round.phase !== 'arranging') return;
      const myP = state.round.players && state.round.players[mySeatId()];
      if (!myP || myP.ready || state.mbSubmitting) return;
      mbDrag = {
        pointerId: e.pointerId,
        from: { chi: cardEl.dataset.mbChi, idx: Number(cardEl.dataset.mbIdx) },
        srcEl: cardEl,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        ghost: null,
        hoverEl: null
      };
    });

    window.addEventListener('pointermove', (e) => {
      if (!mbDrag || e.pointerId !== mbDrag.pointerId) return;
      const dist = Math.hypot(e.clientX - mbDrag.startX, e.clientY - mbDrag.startY);
      if (!mbDrag.active && dist > 7) {
        mbDrag.active = true;
        mbDrag.srcEl.classList.add('mb-dragging');
        const ghost = mbDrag.srcEl.cloneNode(true);
        ghost.classList.remove('mb-dragging', 'selected');
        ghost.classList.add('mb-drag-ghost');
        document.body.appendChild(ghost);
        mbDrag.ghost = ghost;
        SFX.card();
      }
      if (!mbDrag.active) return;
      mbDrag.ghost.style.left = `${e.clientX}px`;
      mbDrag.ghost.style.top = `${e.clientY}px`;

      const under = document.elementFromPoint(e.clientX, e.clientY);
      const targetCard = under ? under.closest('[data-mb-chi]') : null;
      if (mbDrag.hoverEl && mbDrag.hoverEl !== targetCard) {
        mbDrag.hoverEl.classList.remove('mb-drop-target');
      }
      if (targetCard && targetCard !== mbDrag.srcEl) {
        targetCard.classList.add('mb-drop-target');
        mbDrag.hoverEl = targetCard;
      } else {
        mbDrag.hoverEl = null;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!mbDrag || e.pointerId !== mbDrag.pointerId) return;
      if (mbDrag.active) {
        mbSuppressClick = true;
        setTimeout(() => { mbSuppressClick = false; }, 120);
        const target = mbDrag.hoverEl;
        const from = mbDrag.from;
        cleanupMbDrag();
        if (target) {
          const to = { chi: target.dataset.mbChi, idx: Number(target.dataset.mbIdx) };
          if (from.chi !== to.chi || from.idx !== to.idx) {
            state.localSelectedMb = null;
            MauBinhEngine.swapCards(mySeatId(), from, to);
          }
        }
      } else {
        cleanupMbDrag();
      }
    });

    window.addEventListener('pointercancel', () => cleanupMbDrag());

    heroTray.addEventListener('click', (e) => {
      if (e.target.closest('#btnMbApplySuggest')) { MauBinhEngine.applySuggestion(mySeatId()); return; }
      if (e.target.closest('#btnMbDismissSuggest')) { MauBinhEngine.dismissSuggestPreview(); return; }
      if (e.target.closest('#btnCancelLeaveAfter')) {
        state.leaveAfterHand = false;
        showToast('✓ Đã hủy yêu cầu rời sau ván.');
        renderHeroTray();
        return;
      }
      const ct = e.target.closest('[data-ct-card]');
      if (ct) { CatTeEngine.toggleSelectCard(ct.dataset.ctCard); return; }
      const tl = e.target.closest('[data-tl-card]');
      if (tl) { TienLenEngine.toggleSelectCard(tl.dataset.tlCard); return; }
      if (mbSuppressClick) return;
      const mb = e.target.closest('[data-mb-chi]');
      if (mb) MauBinhEngine.clickCard(mb.dataset.mbChi, Number(mb.dataset.mbIdx));
    });

    document.getElementById('dockControls').addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      const me = mySeatId();
      if (t.id === 'btnNewHand') startNewHand();
      else if (t.id === 'btnToggleReady') toggleReady(me);
      else if (t.id === 'btnAddBotDock') addOneBot();
      else if (t.id === 'btnOpenHostDock') openHostModal(null);
      else if (t.id === 'btnMbShowResult') MauBinhEngine.openResultModal();
      else if (t.id === 'btnLiengShow') LiengEngine.showCards(me);
      else if (t.id === 'btnLiengFold') LiengEngine.act(me, 'fold');
      else if (t.id === 'btnLiengCall') {
        const toCall = Math.max(0, state.round.currentBet - state.round.players[me].bet);
        LiengEngine.act(me, toCall === 0 ? 'check' : 'call');
      } else if (t.id === 'btnLiengRaise') {
        const inp = document.getElementById('liengRaiseInput');
        const rd = state.round, p = rd.players[me], maxBet = state.seats[me].chips + p.bet;
        let raw = inp ? Number(inp.value) : state.localRaiseAmount;
        if (!Number.isFinite(raw)) raw = state.localRaiseAmount;
        const snapped = raw >= maxBet ? maxBet : Math.max(1000, Math.round(raw / 1000) * 1000);
        LiengEngine.act(me, 'raise', snapped);
      } else if (t.id === 'btnRaiseMinus' || t.id === 'btnRaisePlus') {
        const rd = state.round, p = rd.players[me], maxBet = state.seats[me].chips + p.bet;
        const minR = Math.min(maxBet, Math.ceil((rd.currentBet + rd.minRaise) / 1000) * 1000);
        const inp = document.getElementById('liengRaiseInput');
        const cur = inp ? Number(inp.value) || minR : state.localRaiseAmount;
        const delta = t.id === 'btnRaisePlus' ? 1000 : -1000;
        const next = Math.max(minR, Math.min(maxBet, Math.round((cur + delta) / 1000) * 1000));
        state.localRaiseAmount = next;
        if (inp) inp.value = next;
        const lbl = document.getElementById('raiseValText'); if (lbl) lbl.textContent = fmtChips(next);
        SFX.chip();
      } else if (t.dataset.qb) {
        const rd = state.round, p = rd.players[me], maxBet = state.seats[me].chips + p.bet;
        const minR = Math.min(maxBet, Math.ceil((rd.currentBet + rd.minRaise) / 1000) * 1000);
        let val = minR;
        if (t.dataset.qb === 'half') val = Math.max(minR, Math.min(maxBet, Math.round((rd.currentBet + rd.pot / 2) / 1000) * 1000));
        else if (t.dataset.qb === 'pot') val = Math.max(minR, Math.min(maxBet, Math.round((rd.currentBet + rd.pot) / 1000) * 1000));
        else if (t.dataset.qb === 'allin') val = maxBet;
        state.localRaiseAmount = val;
        const inp = document.getElementById('liengRaiseInput'); if (inp) inp.value = val;
        const lbl = document.getElementById('raiseValText'); if (lbl) lbl.textContent = fmtChips(val);
        SFX.chip();
      } else if (t.dataset.bcMult) BaCayEngine.setBet(me, Number(t.dataset.bcMult));
      else if (t.id === 'btnBaCayDeal') BaCayEngine.dealCards();
      else if (t.id === 'btnBaCayReveal') BaCayEngine.showdown();
      else if (t.id === 'btnMbUndo') MauBinhEngine.undoLocal();
      else if (t.id === 'btnMbSuggest') MauBinhEngine.openSuggestPreview();
      else if (t.id === 'btnMbAuto') MauBinhEngine.autoSort(me);
      else if (t.id === 'btnMbSwap') MauBinhEngine.swapMidBot(me);
      else if (t.id === 'btnMbLock' || t.id === 'btnMbReady') MauBinhEngine.lockHand(me);
      else if (t.id === 'btnMbForceScore') MauBinhEngine.finishAndScore();
      else if (t.id === 'btnBaoSam') TienLenEngine.declareBaoSam(me);
      else if (t.id === 'btnSkipBaoSam') {
        if (state.round && state.round.game === 'samloc') {
          state.round.canBaoSam = false;
          pushLog(`${state.seats[me]?.name || 'Bạn'} bỏ qua Báo Sâm`);
          renderAll(!isGuest());
        }
      }
      else if (t.id === 'btnTlSort') {
        state.tlSortByGroup = !state.tlSortByGroup;
        SFX.card();
        renderAll(false);
      }
      else if (t.id === 'btnTlClear') {
        state.localSelectedTl.clear();
        SFX.card();
        renderAll(false);
      }
      else if (t.id === 'btnTlHint') TienLenEngine.hintLocal();
      else if (t.id === 'btnTlPass') TienLenEngine.passTurn(me);
      else if (t.id === 'btnTlPlay') TienLenEngine.playSelectedLocal();
      else if (t.id === 'btnCatTePlay') CatTeEngine.playSelectedLocal(false);
      else if (t.id === 'btnCatTeFold') CatTeEngine.playSelectedLocal(true);
    });

    // WPT-02 / N8-04: Game Log & Hand History
    document.getElementById('btnGameLog')?.addEventListener('click', () => openGameLogModal());
    document.getElementById('gameLogModalBody')?.addEventListener('click', (e) => {
      if (e.target.closest('#btnLogOpenMbResult')) {
        document.getElementById('gameLogModal').classList.remove('open');
        MauBinhEngine.openResultModal();
      }
    });

    // MBV12: Mobile Mậu Binh Opponent Switcher Tabs
    document.getElementById('centerCardsZone')?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-mb-opp-tab]');
      if (!tab) return;
      state.mbMobileOppId = Number(tab.dataset.mbOppTab);
      SFX.card();
      renderTableCenter();
    });

    // R10: Esc closes any open modal cleanly
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
        document.getElementById('xpReactTray')?.classList.remove('open');
      }
    });

    document.getElementById('dockControls').addEventListener('input', (e) => {
      if (e.target.id === 'liengRaiseInput') {
        const val = Number(e.target.value) || 0;
        state.localRaiseAmount = val;
        const lbl = document.getElementById('raiseValText');
        if (lbl) lbl.textContent = fmtChips(val);
      }
    });
    document.getElementById('dockControls').addEventListener('change', (e) => {
      if (e.target.id === 'liengRaiseInput') {
        const minV = Number(e.target.min) || 1000;
        const maxV = Number(e.target.max) || minV;
        let val = Number(e.target.value) || minV;
        if (val < maxV) val = Math.max(minV, Math.round(val / 1000) * 1000);
        else val = maxV;
        e.target.value = val;
        state.localRaiseAmount = val;
        const lbl = document.getElementById('raiseValText');
        if (lbl) lbl.textContent = fmtChips(val);
      }
    });

    // Host Modal Events
    document.getElementById('hostModalBody').addEventListener('click', (e) => {
      const btn = e.target.closest('button'); if (!btn) return;
      if (btn.id === 'btnCloseHostDone') { document.getElementById('hostModal').classList.remove('open'); return; }
      if (btn.id === 'btnAddBotModal') { addOneBot(); return; }
      if (btn.id === 'btnRemoveAllBots') { removeAllBots(); return; }
      if (btn.dataset.kickSeat !== undefined) {
        Net.kickSeat(Number(btn.dataset.kickSeat));
        renderHostModal();
        return;
      }
      if (btn.dataset.addChip !== undefined) {
        const id = Number(btn.dataset.addChip);
        state.seats[id].chips = Math.max(0, state.seats[id].chips + Number(btn.dataset.amt));
        SFX.chip(); renderHostModal(id); renderAll();
      } else if (btn.dataset.grantAll) {
        const amt = Number(btn.dataset.grantAll);
        state.seats.forEach(s => { if (s.active) s.chips += amt; });
        SFX.chip(); renderHostModal(); renderAll();
        const msg = `👑 Admin đã cấp +${fmtChips(amt)} chip cho cả bàn!`;
        showToast(msg); Net.broadcastToast(msg);
      } else if (btn.dataset.setAll) {
        const amt = Number(btn.dataset.setAll);
        state.seats.forEach(s => { if (s.active) s.chips = amt; });
        SFX.chip(); renderHostModal(); renderAll();
        const msg = `👑 Admin đặt lại ${fmtChips(amt)} chip cho cả bàn!`;
        showToast(msg); Net.broadcastToast(msg);
      }
    });

    document.getElementById('hostModalBody').addEventListener('change', (e) => {
      const el = e.target;
      if (el.id === 'hostBaseBet') { state.baseBet = Number(el.value); renderAll(); }
      else if (el.dataset.seatName !== undefined) {
        const id = Number(el.dataset.seatName), val = el.value.trim() || `Người ${id + 1}`;
        state.seats[id].name = val; state.seats[id].avatar = initials(val);
        renderAll();
      } else if (el.dataset.seatRole !== undefined) {
        const id = Number(el.dataset.seatRole);
        if (el.value === 'empty') { state.seats[id].active = false; state.seats[id].isBot = false; state.seats[id].ready = false; }
        else { state.seats[id].active = true; state.seats[id].isBot = el.value === 'bot'; state.seats[id].ready = el.value === 'bot'; }
        renderHostModal(id); renderAll();
      } else if (el.dataset.seatChips !== undefined) {
        state.seats[Number(el.dataset.seatChips)].chips = Math.max(0, Math.round(Number(el.value) || 0));
        SFX.chip(); renderAll();
      }
    });
  }

  // Boot
  window.addEventListener('DOMContentLoaded', () => {
    loadPersisted();
    setupNetwork();
    bindEvents();
    renderLobby();

    const urlRoom = Net ? Net.getRoomKeyFromUrl() : null;
    if (urlRoom) {
      openInviteModal(urlRoom);
    }
  });
})();
