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
  // WEB AUDIO SYNTHESIZED CASINO SFX
  // =========================================================================
  const SFX = {
    enabled: true,
    ctx: null,
    init() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    },
    tone(freq, dur, type = 'sine', gainVal = 0.08, slideTo = null) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      g.gain.setValueAtTime(gainVal, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    },
    card() { this.tone(520, 0.06, 'triangle', 0.06, 260); },
    chip() { this.tone(1480, 0.07, 'sine', 0.06, 1120); setTimeout(() => this.tone(1860, 0.05, 'sine', 0.04), 35); },
    fold() { this.tone(240, 0.11, 'sine', 0.05, 130); },
    win() {
      this.tone(523.25, 0.12, 'triangle', 0.07);
      setTimeout(() => this.tone(659.25, 0.12, 'triangle', 0.07), 90);
      setTimeout(() => this.tone(783.99, 0.22, 'triangle', 0.08), 180);
    },
    error() { this.tone(180, 0.12, 'sawtooth', 0.05, 140); }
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
      const plate = document.querySelector(`[data-open-host="${seatId}"]`);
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

    betChip(seatId, amount) {
      const from = this.seatPt(seatId);
      const to = this.centerPt();
      const chips = amount >= state.baseBet * 4 ? 4 : amount >= state.baseBet * 2 ? 3 : 2;
      for (let i = 0; i < chips; i++) {
        this.flyEl('fx-chip', { x: from.x, y: from.y - i * 4 }, { x: to.x + (i - 1.5) * 9, y: to.y - 4 + i * 3 }, {
          duration: 860,
          delay: i * 95,
          text: '★',
          scaleFrom: 0.95,
          scaleTo: 1
        });
      }
      setTimeout(() => this.pulsePot(), 760);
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

  function defaultSeats() {
    return [
      { id: 0, name: 'Bạn (Host)', chips: 200000, active: true, isBot: false, isRemote: false, peerId: null, avatar: 'B', color: AVATAR_COLORS[0] },
      { id: 1, name: 'Bot Minh Khôi', chips: 200000, active: false, isBot: false, isRemote: false, peerId: null, avatar: 'MK', color: AVATAR_COLORS[1] },
      { id: 2, name: 'Bot Hoàng Yến', chips: 200000, active: false, isBot: false, isRemote: false, peerId: null, avatar: 'HY', color: AVATAR_COLORS[2] },
      { id: 3, name: 'Bot Quốc Bảo', chips: 200000, active: false, isBot: false, isRemote: false, peerId: null, avatar: 'QB', color: AVATAR_COLORS[3] },
      { id: 4, name: 'Bot Tuấn Kiệt', chips: 200000, active: false, isBot: false, isRemote: false, peerId: null, avatar: 'TK', color: AVATAR_COLORS[4] },
      { id: 5, name: 'Bot Thảo Nhi', chips: 200000, active: false, isBot: false, isRemote: false, peerId: null, avatar: 'TN', color: AVATAR_COLORS[5] }
    ];
  }

  // =========================================================================
  // GLOBAL STATE
  // =========================================================================
  const state = {
    game: 'lieng',
    theme: 'emerald',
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
    localRaiseAmount: 4000
  };

  function mySeatId() {
    return (Net && Net.mode === 'guest') ? Net.mySeatId : 0;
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
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.seats) && saved.seats.length === 6) {
        state.seats = saved.seats.map((s, i) => ({
          ...defaultSeats()[i],
          ...s,
          id: i,
          isRemote: false,
          peerId: null,
          isBot: i === 0 ? false : (s.isBot !== false),
          chips: Math.max(0, Math.round(Number(s.chips) || 0))
        }));
      }
      if (saved.baseBet) state.baseBet = Math.max(100, Number(saved.baseBet));
      if (saved.theme) state.theme = saved.theme;
      if (saved.game && ['lieng', 'bacay', 'maubinh', 'tienlen'].includes(saved.game)) state.game = saved.game;
    } catch (_) {}
  }

  function savePersisted() {
    if (isGuest()) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        seats: state.seats.map(s => ({ id: s.id, name: s.name, chips: s.chips, active: s.active, isBot: s.isBot, avatar: s.avatar, color: s.color })),
        baseBet: state.baseBet,
        theme: state.theme,
        game: state.game
      }));
    } catch (_) {}
  }

  function clearTimers() {
    while (state.timers.length) clearTimeout(state.timers.pop());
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
          const reveal = isSelf || (isShowdown && !p.folded);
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
          const reveal = isSelf || isShowdown;
          safePlayers[sid] = {
            seatId: p.seatId,
            ready: p.ready,
            netChi: p.netChi,
            tag: p.tag,
            tagClass: p.tagClass,
            all: reveal ? p.all : [],
            chi1: reveal ? p.chi1 : [],
            chi2: reveal ? p.chi2 : [],
            chi3: reveal ? p.chi3 : []
          };
        } else if (rd.game === 'tienlen') {
          safePlayers[sid] = {
            seatId: p.seatId,
            passed: p.passed,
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
        order: rd.order,
        players: safePlayers,
        pot: rd.pot,
        currentBet: rd.currentBet,
        minRaise: rd.minRaise,
        turnIdx: rd.turnIdx,
        chuongId: rd.chuongId,
        mustInclude3S: rd.mustInclude3S,
        tableCombo: rd.tableCombo,
        tableOwnerId: rd.tableOwnerId,
        winners: rd.winners || [],
        banner: rd.banner
      };
    }

    return {
      game: state.game,
      theme: state.theme,
      baseBet: state.baseBet,
      dealerIdx: state.dealerIdx,
      chuongIdx: state.chuongIdx,
      handNumber: state.handNumber,
      seats: state.seats.map(s => ({
        id: s.id, name: s.name, chips: s.chips, active: s.active,
        isBot: s.isBot, isRemote: s.isRemote, avatar: s.avatar, color: s.color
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
    state.seats = payload.seats;
    state.round = payload.round;

    const newHand = (prevHand !== state.handNumber || prevGame !== state.game) && state.round;
    if (newHand) {
      state.localSelectedTl.clear();
      state.localSelectedMb = null;
    } else if (state.round && state.round.game === 'tienlen') {
      const myP = state.round.players && state.round.players[mySeatId()];
      if (myP && myP.cards) {
        const valid = new Set(myP.cards.filter(Boolean).map(c => c.id));
        state.localSelectedTl.forEach(id => { if (!valid.has(id)) state.localSelectedTl.delete(id); });
      }
    }
    renderAll(false);

    // Trigger visual FX for Guest
    if (newHand && state.round && state.round.order) {
      if (prevRound && prevRound.order) FX.collectCards(prevRound.order);
      const perSeat = (state.game === 'lieng' || state.game === 'bacay') ? 3 : 4;
      setTimeout(() => FX.dealCards(state.round.order, perSeat), prevRound ? 180 : 30);
    }
    if (state.round && prevRound && state.round.game === prevRound.game) {
      // Chip bets in Liêng / 3 Cây
      if (state.round.game === 'lieng' && state.round.pot > (prevRound.pot || 0)) {
        state.round.order.forEach(sid => {
          const curB = state.round.players[sid]?.bet || 0;
          const oldB = prevRound.players?.[sid]?.bet || 0;
          if (curB > oldB) { FX.betChip(sid, curB - oldB); SFX.chip(); }
        });
      }
      // Tiến Lên played cards
      if (state.round.game === 'tienlen' && state.round.tableCombo && (!prevRound.tableCombo || prevRound.tableOwnerId !== state.round.tableOwnerId || prevRound.tableCombo.highVal !== state.round.tableCombo.highVal)) {
        FX.playCards(state.round.tableOwnerId, state.round.tableCombo.cards.length);
        SFX.card();
      }
      // Showdown winners payout burst
      if (state.round.phase === 'showdown' && prevRound.phase !== 'showdown') {
        (state.round.winners || []).forEach(wid => {
          const delta = (state.seats[wid]?.chips || 0) - (prevChips[wid] || 0);
          FX.awardWin(wid, delta > 0 ? delta : 0);
        });
        SFX.win();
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
      <div class="card ${isRed ? 'red' : ''} ${mini ? 'mini' : ''} ${hero ? 'hero-card' : ''} ${selected ? 'selected' : ''} ${playable ? 'playable' : ''} ${extraClass}" ${dataAttr}>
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
          tag: `Sàn ${fmtChips(ante)}`,
          tagClass: 'tag-info'
        };
      }
      const firstIdx = (order.indexOf(state.dealerIdx) + 1) % order.length;
      state.round = {
        game: 'lieng', phase: 'betting', order, players, pot,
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
        p.acted = true; p.tag = 'XEM'; p.tagClass = 'tag-info'; SFX.card();
      } else if (action === 'call') {
        const toCall = Math.max(0, rd.currentBet - p.bet), paid = Math.min(seat.chips, toCall);
        seat.chips -= paid; p.bet += paid; p.totalPut += paid; rd.pot += paid; p.acted = true;
        if (seat.chips === 0) { p.allIn = true; p.tag = 'ALL-IN'; p.tagClass = 'tag-allin'; }
        else { p.tag = toCall === 0 ? 'XEM' : `THEO ${fmtChips(paid)}`; p.tagClass = 'tag-call'; }
        if (paid > 0) { FX.betChip(seatId, paid); FX.floatAmount(seatId, -paid); }
        SFX.chip();
      } else if (action === 'raise') {
        const targetBet = Math.max(rd.currentBet + rd.minRaise, Math.round(amount));
        const paid = Math.min(seat.chips, Math.max(0, targetBet - p.bet));
        seat.chips -= paid; p.bet += paid; p.totalPut += paid; rd.pot += paid;
        if (p.bet > rd.currentBet) {
          rd.minRaise = Math.max(state.baseBet, p.bet - rd.currentBet);
          rd.currentBet = p.bet;
          rd.order.forEach(id => { if (id !== seatId && !rd.players[id].folded && !rd.players[id].allIn) rd.players[id].acted = false; });
        }
        p.acted = true;
        if (seat.chips === 0) { p.allIn = true; p.tag = 'ALL-IN'; p.tagClass = 'tag-allin'; }
        else { p.tag = `TỐ ${fmtChips(p.bet)}`; p.tagClass = 'tag-raise'; }
        if (paid > 0) { FX.betChip(seatId, paid); FX.floatAmount(seatId, -paid); }
        SFX.chip();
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
      const rd = state.round; rd.phase = 'showdown'; rd.turnIdx = -1; rd.winners = [winnerId];
      state.seats[winnerId].chips += rd.pot;
      rd.players[winnerId].tag = `THẮNG +${fmtChips(rd.pot)}`; rd.players[winnerId].tagClass = 'tag-win';
      rd.banner = `${state.seats[winnerId].name} thắng ${fmtChips(rd.pot)} chip (đối thủ úp bài)!`;
      SFX.win(); savePersisted(); renderAll();
      FX.awardWin(winnerId, rd.pot);
    },

    showdown() {
      const rd = state.round; rd.phase = 'showdown'; rd.turnIdx = -1;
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
        const ev = R.LiengRules.evaluateHand(rd.players[id].cards);
        if (bestIds.includes(id)) { rd.players[id].tag = `${ev.label} • +${fmtChips(share)}`; rd.players[id].tagClass = 'tag-win'; }
        else { rd.players[id].tag = ev.label; rd.players[id].tagClass = 'tag-info'; }
      });
      const winNames = bestIds.map(id => state.seats[id].name).join(', ');
      rd.banner = `🏆 ${winNames} thắng ${fmtChips(rd.pot)} với ${R.LiengRules.evaluateHand(rd.players[bestIds[0]].cards).label}!`;
      SFX.win(); savePersisted(); renderAll();
      bestIds.forEach(id => FX.awardWin(id, share));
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
        banner: `${state.seats[state.chuongIdx].name} Cầm Chương • Con chọn mức cược rồi Host bấm Chia Bài`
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
      if (nextChuongCandidate !== null) { state.chuongIdx = nextChuongCandidate; rotateMsg = ` • ${state.seats[nextChuongCandidate].name} được 10 điểm → Cầm Chương ván sau!`; }
      rd.banner = `Chương (${chuongSeat.name}): ${chuongEv.label} (${chuongNet >= 0 ? '+' : ''}${fmtChips(chuongNet)})${rotateMsg}`;
      SFX.win(); savePersisted(); renderAll();
      Object.entries(payouts).forEach(([sid, delta]) => {
        if (delta > 0) FX.awardWin(Number(sid), delta);
        else if (delta < 0) FX.floatAmount(Number(sid), delta);
      });
    }
  };

  // =========================================================================
  // GAME 3: MẬU BINH ENGINE
  // =========================================================================
  const MauBinhEngine = {
    startHand() {
      if (isGuest()) return;
      clearTimers();
      const prevOrder = state.round && state.round.order ? state.round.order.slice() : null;
      const eligible = state.seats.filter(s => s.active && s.chips >= state.baseBet);
      if (eligible.length < 2) { showToast('Cần ít nhất 2 người đủ chip để chơi Mậu Binh!'); state.round = null; renderAll(); return; }
      state.handNumber++;
      const activeList = eligible.slice(0, 4), deck = R.shuffle(R.createDeck52()), players = {};
      activeList.forEach(seat => {
        const hand13 = deck.splice(0, 13), arranged = R.MauBinhRules.autoArrange(hand13);
        players[seat.id] = {
          seatId: seat.id, all: hand13, chi1: arranged.chi1, chi2: arranged.chi2, chi3: arranged.chi3,
          ready: seat.isBot, netChi: 0,
          tag: seat.isBot ? 'Đã xếp xong' : 'Đang xếp bài...', tagClass: seat.isBot ? 'tag-call' : 'tag-raise'
        };
      });
      state.localSelectedMb = null;
      state.round = {
        game: 'maubinh', phase: 'arranging', order: activeList.map(s => s.id), players, winners: [],
        banner: `Mậu Binh Ván #${state.handNumber} • Xếp 3 Chi (Chi Cuối ≥ Chi Giữa ≥ Chi Đầu) • ${fmtChips(state.baseBet)}/Chi`
      };
      renderAll();
      if (prevOrder) FX.collectCards(prevOrder);
      setTimeout(() => FX.dealCards(state.round.order, 4), prevOrder ? 180 : 30);
    },

    clickCard(chiKey, idx) {
      const rd = state.round;
      const sid = mySeatId();
      if (!rd || rd.phase !== 'arranging' || !rd.players[sid]) return;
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
      if (isGuest()) { Net.sendToHost({ type: 'MB_SWAP', from, to }); return; }
      const rd = state.round; if (!rd || rd.phase !== 'arranging' || !rd.players[seatId]) return;
      const p = rd.players[seatId];
      if (!p[from.chi] || !p[to.chi] || !p[from.chi][from.idx] || !p[to.chi][to.idx]) return;
      const tmp = p[from.chi][from.idx];
      p[from.chi][from.idx] = p[to.chi][to.idx];
      p[to.chi][to.idx] = tmp;
      p.ready = false;
      p.tag = 'Đang xếp bài...'; p.tagClass = 'tag-raise';
      SFX.card(); renderAll();
    },

    autoSort(seatId) {
      if (isGuest()) { Net.sendToHost({ type: 'MB_AUTO' }); return; }
      const rd = state.round; if (!rd || rd.phase !== 'arranging' || !rd.players[seatId]) return;
      const p = rd.players[seatId], arr = R.MauBinhRules.autoArrange(p.all);
      p.chi1 = arr.chi1; p.chi2 = arr.chi2; p.chi3 = arr.chi3;
      if (seatId === 0) { state.localSelectedMb = null; showToast('Đã tự động xếp bài mạnh nhất!'); }
      SFX.card(); renderAll();
    },

    swapMidBot(seatId) {
      if (isGuest()) { Net.sendToHost({ type: 'MB_SWAP_23' }); return; }
      const rd = state.round; if (!rd || rd.phase !== 'arranging' || !rd.players[seatId]) return;
      const p = rd.players[seatId], tmp = p.chi2; p.chi2 = p.chi3; p.chi3 = tmp;
      if (seatId === 0) state.localSelectedMb = null;
      SFX.card(); renderAll();
    },

    markReady(seatId) {
      if (isGuest()) { Net.sendToHost({ type: 'MB_READY' }); showToast('Đã khóa bài — chờ Host so chi!'); return; }
      const rd = state.round; if (!rd || rd.phase !== 'arranging' || !rd.players[seatId]) return;
      rd.players[seatId].ready = true;
      rd.players[seatId].tag = 'Đã binh xong ✓';
      rd.players[seatId].tagClass = 'tag-call';
      // If all players ready, automatically score!
      if (rd.order.every(id => rd.players[id].ready)) {
        this.finishAndScore();
      } else {
        renderAll();
      }
    },

    finishAndScore() {
      if (isGuest()) return;
      const rd = state.round; if (!rd || rd.phase !== 'arranging') return;
      rd.phase = 'showdown'; state.localSelectedMb = null;
      const netChiMap = {}, lines = [];
      rd.order.forEach(id => { netChiMap[id] = 0; });
      for (let i = 0; i < rd.order.length; i++) {
        for (let j = i + 1; j < rd.order.length; j++) {
          const idA = rd.order[i], idB = rd.order[j], res = R.MauBinhRules.scoreMatchup(rd.players[idA], rd.players[idB]);
          netChiMap[idA] += res.total; netChiMap[idB] -= res.total;
          if (idA === 0 || idB === 0) {
            const oppId = idA === 0 ? idB : idA, myDelta = idA === 0 ? res.total : -res.total;
            lines.push(`vs ${state.seats[oppId].name}: ${myDelta >= 0 ? '+' : ''}${myDelta} chi ${res.note ? `(${res.note})` : ''}`);
          }
        }
      }
      let maxChi = -Infinity;
      const deltas = {};
      rd.order.forEach(id => {
        const netChi = netChiMap[id], deltaChips = netChi * state.baseBet;
        deltas[id] = deltaChips;
        state.seats[id].chips = Math.max(0, state.seats[id].chips + deltaChips);
        if (netChi > maxChi) maxChi = netChi;
        rd.players[id].tag = `${netChi >= 0 ? '+' : ''}${netChi} chi (${deltaChips >= 0 ? '+' : ''}${fmtChips(deltaChips)})`;
        rd.players[id].tagClass = netChi > 0 ? 'tag-win' : netChi < 0 ? 'tag-fold' : 'tag-info';
      });
      rd.winners = rd.order.filter(id => netChiMap[id] === maxChi && maxChi > 0);
      rd.banner = lines.length ? lines.join(' • ') : 'Đã so 3 Chi hoàn tất!';
      SFX.win(); savePersisted(); renderAll();
      Object.entries(deltas).forEach(([sid, d]) => {
        if (d > 0) FX.awardWin(Number(sid), d);
        else if (d < 0) FX.floatAmount(Number(sid), d);
      });
    }
  };

  // =========================================================================
  // GAME 4: TIẾN LÊN MIỀN NAM ENGINE
  // =========================================================================
  const TienLenEngine = {
    lastWinnerId: null,
    startHand() {
      if (isGuest()) return;
      clearTimers();
      const prevOrder = state.round && state.round.order ? state.round.order.slice() : null;
      const eligible = state.seats.filter(s => s.active && s.chips >= state.baseBet);
      if (eligible.length < 2) { showToast('Cần ít nhất 2 người đủ chip để chơi Tiến Lên!'); state.round = null; renderAll(); return; }
      state.handNumber++;
      const activeList = eligible.slice(0, 4), deck = R.shuffle(R.createDeck52()), players = {};
      let holder3S = null;
      activeList.forEach(seat => {
        const cards = R.TienLenRules.sortHand(deck.splice(0, 13));
        if (cards.some(c => c.rank === 3 && c.suit === 'S')) holder3S = seat.id;
        players[seat.id] = { seatId: seat.id, cards, passed: false, tag: '13 lá', tagClass: 'tag-info' };
      });
      let firstId = activeList[0].id, mustInclude3S = false;
      if (this.lastWinnerId !== null && players[this.lastWinnerId]) firstId = this.lastWinnerId;
      else if (holder3S !== null) { firstId = holder3S; mustInclude3S = true; }
      state.localSelectedTl.clear();
      state.round = {
        game: 'tienlen', phase: 'playing', order: activeList.map(s => s.id), players, turnIdx: firstId, mustInclude3S,
        tableCombo: null, tableOwnerId: null, winners: [],
        banner: mustInclude3S ? `${state.seats[firstId].name} cầm 3♠ đi trước!` : `${state.seats[firstId].name} đi trước!`
      };
      for (const id of state.round.order) {
        const iw = R.TienLenRules.checkInstantWin(players[id].cards);
        if (iw) { this.finishInstantWin(id, iw); return; }
      }
      renderAll();
      if (prevOrder) FX.collectCards(prevOrder);
      setTimeout(() => FX.dealCards(state.round.order, 4), prevOrder ? 180 : 30);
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
      const myCards = (rd.players[sid]?.cards || []).filter(Boolean);
      const plays = R.TienLenRules.findValidPlays(myCards, rd.tableCombo, rd.mustInclude3S);
      if (!plays.length) { showToast('Không có bài chặn được — hãy Bỏ lượt!'); SFX.error(); return; }
      plays.sort((a, b) => a.highVal - b.highVal);
      state.localSelectedTl = new Set(plays[0].cards.map(c => c.id));
      SFX.card(); renderAll(false);
    },

    playSelectedLocal() {
      const rd = state.round, sid = mySeatId();
      if (!rd || rd.phase !== 'playing' || rd.turnIdx !== sid) return;
      const hand = (rd.players[sid]?.cards || []).filter(Boolean);
      const chosen = hand.filter(c => state.localSelectedTl.has(c.id));
      if (!chosen.length) { showToast('Chọn lá bài muốn đánh!'); SFX.error(); return; }
      const combo = R.TienLenRules.identifyCombo(chosen);
      if (!combo) { showToast('Bộ bài không hợp lệ theo luật Tiến Lên Miền Nam!'); SFX.error(); return; }
      if (rd.mustInclude3S && !chosen.some(c => c.rank === 3 && c.suit === 'S')) { showToast('Ván đầu tiên phải đánh kèm lá 3♠!'); SFX.error(); return; }
      if (!R.TienLenRules.canBeat(combo, rd.tableCombo)) { showToast('Bộ bài không đủ lớn để chặn bài trên bàn!'); SFX.error(); return; }
      state.localSelectedTl.clear();
      if (isGuest()) {
        Net.sendToHost({ type: 'TL_PLAY', cardIds: chosen.map(c => c.id) });
      } else {
        this.executePlay(sid, combo);
      }
    },

    handleRemotePlay(seatId, cardIds) {
      const rd = state.round; if (!rd || rd.phase !== 'playing' || rd.turnIdx !== seatId) return;
      const idSet = new Set(cardIds || []);
      const chosen = rd.players[seatId].cards.filter(c => idSet.has(c.id));
      const combo = R.TienLenRules.identifyCombo(chosen);
      if (!combo) return;
      if (rd.mustInclude3S && !chosen.some(c => c.rank === 3 && c.suit === 'S')) return;
      if (!R.TienLenRules.canBeat(combo, rd.tableCombo)) return;
      this.executePlay(seatId, combo);
    },

    executePlay(seatId, combo) {
      if (state.animBusy) return;
      state.animBusy = true;
      const rd = state.round, p = rd.players[seatId];
      const cut = R.TienLenRules.isCutPlay(combo, rd.tableCombo);
      if (cut && rd.tableOwnerId !== null && rd.tableOwnerId !== seatId) {
        const victim = state.seats[rd.tableOwnerId], bonus = Math.min(victim.chips, cut.mult * state.baseBet);
        victim.chips -= bonus; state.seats[seatId].chips += bonus;
        const msg = `🔥 ${state.seats[seatId].name} ${cut.label} ${victim.name} (+${fmtChips(bonus)})`;
        showToast(msg); Net.broadcastToast(msg); SFX.chip();
        FX.awardWin(seatId, bonus);
        FX.floatAmount(rd.tableOwnerId, -bonus);
      }
      const playedIds = new Set(combo.cards.map(c => c.id));
      p.cards = p.cards.filter(c => !playedIds.has(c.id));
      rd.tableCombo = combo; rd.tableOwnerId = seatId; rd.mustInclude3S = false;
      p.tag = combo.label; p.tagClass = 'tag-raise'; SFX.card();
      FX.playCards(seatId, combo.cards.length);
      renderAll();

      schedule(() => {
        state.animBusy = false;
        if (!state.round || state.round.phase !== 'playing') return;
        if (p.cards.length === 0) { this.finishNormalWin(seatId); return; }
        this.advanceTurn(seatId);
      }, 900);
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
      SFX.win(); savePersisted(); renderAll();
      FX.awardWin(winnerId, totalGain);
    },

    finishNormalWin(winnerId) {
      const rd = state.round; rd.phase = 'showdown'; rd.turnIdx = -1; rd.winners = [winnerId]; this.lastWinnerId = winnerId;
      let totalGain = 0;
      const losses = {};
      rd.order.forEach(id => {
        if (id === winnerId) return;
        const pen = R.TienLenRules.calculatePenalties(rd.players[id].cards), pay = Math.min(state.seats[id].chips, pen.mult * state.baseBet);
        state.seats[id].chips -= pay; totalGain += pay; losses[id] = pay;
        rd.players[id].tag = `Còn ${rd.players[id].cards.length} lá • -${fmtChips(pay)}${pen.notes.length ? ` (${pen.notes[0]})` : ''}`;
        rd.players[id].tagClass = 'tag-fold';
      });
      state.seats[winnerId].chips += totalGain;
      rd.players[winnerId].tag = `NHẤT • +${fmtChips(totalGain)}`; rd.players[winnerId].tagClass = 'tag-win';
      rd.banner = `🏆 ${state.seats[winnerId].name} về NHẤT (+${fmtChips(totalGain)} chip)!`;
      SFX.win(); savePersisted(); renderAll();
      FX.awardWin(winnerId, totalGain);
      Object.entries(losses).forEach(([sid, p]) => { if (p > 0) FX.floatAmount(Number(sid), -p); });
    },

    checkBotTurn() {
      if (isGuest()) return;
      const rd = state.round; if (!rd || rd.phase !== 'playing') return;
      const seat = state.seats[rd.turnIdx]; if (!seat || !seat.isBot) return;
      schedule(() => {
        if (!state.round || state.round.phase !== 'playing' || state.round.turnIdx !== seat.id) return;
        const p = rd.players[seat.id], plays = R.TienLenRules.findValidPlays(p.cards, rd.tableCombo, rd.mustInclude3S);
        if (!plays.length) { this.passTurn(seat.id); return; }
        if (!rd.tableCombo) plays.sort((a, b) => (b.len - a.len) * 25 + (a.highVal - b.highVal));
        else plays.sort((a, b) => a.highVal - b.highVal);
        const pick = plays[0];
        if (rd.tableCombo && pick.highRank === 15 && p.cards.length > 6 && Math.random() < 0.3) { this.passTurn(seat.id); return; }
        this.executePlay(seat.id, pick);
      }, 680 + Math.random() * 420);
    }
  };

  // =========================================================================
  // RENDERING (WITH 6-SEAT PERSPECTIVE ROTATION FOR GUESTS)
  // =========================================================================
  function renderSeats() {
    const container = document.getElementById('seatsLayer'); if (!container) return;
    const rd = state.round;
    const me = mySeatId();
    const maxCap = (state.game === 'lieng' || state.game === 'bacay') ? 6 : 4;
    let html = '';

    for (let seatId = 0; seatId < 6; seatId++) {
      const visualSlot = (seatId - me + 6) % 6; // Local player ALWAYS at visual seat-0 (bottom center)
      const isHero = visualSlot === 0;
      const seat = state.seats[seatId];
      const p = rd && rd.players ? rd.players[seatId] : null;
      const isTurn = rd && rd.turnIdx === seatId;
      const isWinner = rd && rd.winners && rd.winners.includes(seatId);
      const isFolded = p && p.folded;
      const isSpectating = seat.active && rd && !p;

      let badgeText = '';
      if (state.game === 'lieng' && state.dealerIdx === seatId && seat.active) badgeText = 'D';
      if (state.game === 'bacay' && state.chuongIdx === seatId && seat.active) badgeText = 'C';

      let cardsHTML = '';
      if (p && seat.active) {
        if (state.game === 'lieng') {
          const reveal = isHero || (rd.phase === 'showdown' && !p.folded);
          cardsHTML = p.cards.map(c => renderCardHTML(c, { mini: !isHero, hero: isHero, faceDown: !reveal || !c })).join('');
        } else if (state.game === 'bacay' && p.cards.length === 3) {
          const reveal = isHero || p.revealed;
          cardsHTML = p.cards.map(c => renderCardHTML(c, { mini: !isHero, hero: isHero, faceDown: !reveal || !c })).join('');
        } else if (state.game === 'tienlen' && !isHero) {
          const cnt = p.cardCount !== undefined ? p.cardCount : (p.cards ? p.cards.length : 0);
          cardsHTML = Array.from({ length: Math.min(3, cnt) }).map(() => renderCardHTML(null, { mini: true, faceDown: true })).join('') + `<span class="card-count-badge tabular">${cnt} lá</span>`;
        } else if (state.game === 'maubinh' && !isHero) {
          if (rd.phase === 'showdown' && p.chi1 && p.chi1.length === 3) {
            const v = R.MauBinhRules.validateArrangement(p.chi1, p.chi2, p.chi3);
            cardsHTML = `<span class="seat-status-tag tag-info">${v.isLung ? 'BINH LỦNG' : `${v.e3.label} / ${v.e2.label}`}</span>`;
          } else cardsHTML = renderCardHTML(null, { mini: true, faceDown: true }) + `<span class="card-count-badge">13 lá</span>`;
        }
      }

      let betHTML = '';
      if (p && state.game === 'lieng' && p.bet > 0) betHTML = `<div class="seat-bet-pill tabular"><span class="mini-chip"></span>${fmtChips(p.bet)}</div>`;
      else if (p && state.game === 'bacay' && !p.isChuong && p.bet > 0) betHTML = `<div class="seat-bet-pill tabular"><span class="mini-chip"></span>${fmtChips(p.bet)}</div>`;

      let tagHTML = '';
      if (!seat.active) tagHTML = `<div class="seat-status-tag">GHẾ TRỐNG</div>`;
      else if (isSpectating) tagHTML = `<div class="seat-status-tag">ĐANG XEM (Tối đa ${maxCap}P)</div>`;
      else if (p && p.tag) tagHTML = `<div class="seat-status-tag ${p.tagClass || ''}">${p.tag}</div>`;

      const onlineDot = seat.isRemote ? `<span class="online-dot" title="Người chơi Online"></span>` : '';

      html += `
        <div class="seat-pod seat-${visualSlot} ${!seat.active ? 'empty-seat' : ''} ${isTurn ? 'active-turn' : ''} ${isWinner ? 'winner' : ''} ${isFolded ? 'folded' : ''} ${isSpectating ? 'spectating' : ''}">
          ${!isHero && cardsHTML ? `<div class="seat-cards-row">${cardsHTML}</div>` : ''}
          ${betHTML}
          <div class="seat-card-plate" data-open-host="${seatId}" title="${isGuest() ? seat.name : `Bấm để cấp chip hoặc chỉnh sửa ghế ${seatId + 1}`}">
            <div class="avatar-wrap">
              <div class="avatar-circle" style="background:${seat.active ? seat.color : '#1e2532'}">${seat.active ? seat.avatar : '+'}</div>
              ${badgeText ? `<div class="dealer-badge">${badgeText}</div>` : ''}
            </div>
            <div class="seat-info">
              <div class="seat-name">${onlineDot}${seat.active ? seat.name : `Ghế ${seatId + 1} (Trống)`}</div>
              <div class="seat-chips tabular">
                <span class="mini-chip"></span>
                <span>${seat.active ? fmtChips(seat.chips) : (isGuest() ? 'Trống' : 'Nhấn để ngồi')}</span>
              </div>
            </div>
          </div>
          ${tagHTML}
          ${isHero && cardsHTML ? `<div class="seat-cards-row" style="margin-top:2px;">${cardsHTML}</div>` : ''}
        </div>
      `;
    }
    container.innerHTML = html;
  }

  function renderTableCenter() {
    const potEl = document.getElementById('potDisplay');
    const centerCards = document.getElementById('centerCardsZone');
    const bannerEl = document.getElementById('centerBanner');
    const titles = { lieng: 'LIÊNG • 6-MAX', bacay: '3 CÂY • CHƯƠNG', maubinh: 'MẬU BINH • 13 LÁ', tienlen: 'TIẾN LÊN MIỀN NAM' };
    document.getElementById('wmMain').textContent = titles[state.game];

    const rd = state.round;
    if (!rd) {
      potEl.style.display = 'none';
      centerCards.innerHTML = '';
      bannerEl.textContent = isGuest()
        ? `Đã kết nối phòng #${Net.roomCode} • Đang chờ Host bắt đầu ván mới...`
        : `Sẵn sàng chơi ${titles[state.game]} • Sàn ${fmtChips(state.baseBet)} • Bấm "Bắt Đầu Ván Mới"`;
      return;
    }

    if (state.game === 'lieng') {
      potEl.style.display = 'inline-flex';
      document.getElementById('potValue').textContent = fmtChips(rd.pot);
      centerCards.innerHTML = '';
    } else if (state.game === 'tienlen') {
      potEl.style.display = 'none';
      centerCards.innerHTML = rd.tableCombo
        ? rd.tableCombo.cards.map(c => renderCardHTML(c)).join('')
        : `<span style="font-size:12px;color:rgba(255,255,255,0.55);font-weight:700;">Bàn trống — Mở vòng mới</span>`;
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

    if (state.game === 'tienlen' && rd.phase === 'playing') {
      const cards = (rd.players[me].cards || []).filter(Boolean);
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

      const renderChiRow = (chiKey, title, cards, evalObj) => `
        <div class="mb-chi-row">
          <div class="mb-chi-meta"><span class="mb-chi-title">${title}</span><span class="mb-chi-rank">${evalObj.label}</span></div>
          <div class="mb-chi-cards">${cards.map((c, idx) => renderCardHTML(c, {
            extraClass: 'mb-card', selected: sel && sel.chi === chiKey && sel.idx === idx, dataAttr: `data-mb-chi="${chiKey}" data-mb-idx="${idx}"`
          })).join('')}</div>
        </div>`;

      tray.innerHTML = `
        <div class="mb-board">
          ${sp ? `<div class="seat-status-tag tag-win" style="text-align:center;">✨ MẬU BINH ĂN TRẮNG: ${sp.label} (+${sp.chiBonus} chi/người)</div>` : ''}
          ${val.isLung && !sp ? `<div class="mb-lung-warn">⚠️ BINH LỦNG! Chi Cuối phải ≥ Chi Giữa ≥ Chi Đầu (nhấn 2 lá để đổi vị trí)</div>` : ''}
          ${renderChiRow('chi1', 'Chi Đầu (3 lá)', p.chi1, val.e1)}
          ${renderChiRow('chi2', 'Chi Giữa (5 lá)', p.chi2, val.e2)}
          ${renderChiRow('chi3', 'Chi Cuối (5 lá)', p.chi3, val.e3)}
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
      const activeCount = state.seats.filter(s => s.active).length;
      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">Chip của bạn: ${fmtChips(mySeat ? mySeat.chips : 0)}</span>
          <span class="hero-hint-sub">${isGuest() ? `Phòng #${Net.roomCode} • Đang chờ Host chia ván mới` : (activeCount < 2 ? 'Đang có 1/6 người • Gửi link mời bạn bè hoặc bấm "+ Thêm Bot"' : `Bàn ${activeCount}/6 người • Sàn ${fmtChips(state.baseBet)}`)}</span>
        </div>`;
      ctrlEl.innerHTML = isGuest()
        ? `<span class="hero-hint-sub">⏳ Chờ Host bắt đầu ván tiếp theo...</span>`
        : `<button class="btn btn-ghost" id="btnAddBotDock">🤖 + Thêm Bot</button><button class="btn btn-ghost" id="btnOpenHostDock">💰 Cấp Chip</button><button class="btn btn-primary" id="btnNewHand" ${activeCount < 2 ? 'disabled' : ''}>▶ Bắt Đầu Ván Mới</button>`;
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
          <span class="hero-hint-sub">${isHeroTurn ? 'Đến lượt hành động của bạn!' : `Đang chờ ${state.seats[rd.turnIdx]?.name || '...'}`}</span>
        </div>`;

      if (!isHeroTurn) { ctrlEl.innerHTML = `<span class="hero-hint-sub">Đang chờ đối thủ quyết định...</span>`; return; }

      const curSlider = Math.max(minRaiseTo, Math.min(maxTotalBet, state.localRaiseAmount || minRaiseTo));
      state.localRaiseAmount = curSlider;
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
            <input type="range" class="bet-range" id="liengSlider" min="${minRaiseTo}" max="${maxTotalBet}" step="${Math.max(100, Math.floor(state.baseBet / 2))}" value="${curSlider}" />
          </div>
          <button class="btn btn-raise" id="btnLiengRaise">Tố <span id="raiseValText" class="tabular">${fmtChips(curSlider)}</span></button>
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
          ${isGuest() ? `<span class="hero-hint-sub">Chờ Host chia bài...</span>` : `<button class="btn btn-primary" id="btnBaCayDeal">🃏 Chia Bài</button>`}`;
      } else {
        const hasCards = heroP && heroP.cards && heroP.cards.every(Boolean);
        const ev = hasCards ? R.BaCayRules.evaluateHand(heroP.cards) : null;
        leftEl.innerHTML = `
          <div class="hero-hand-summary">
            <span class="hero-strength-label">${ev ? `Bài của bạn: ${ev.label}` : 'Đã chia bài'}</span>
            <span class="hero-hint-sub">${isGuest() ? 'Chờ Host lật bài so điểm' : 'Bấm Lật Bài để so điểm với Chương'}</span>
          </div>`;
        ctrlEl.innerHTML = isGuest()
          ? `<span class="hero-hint-sub">⏳ Chờ Host lật bài...</span>`
          : `<button class="btn btn-primary" id="btnBaCayReveal">✨ Lật Bài & So Điểm</button>`;
      }
      return;
    }

    if (state.game === 'maubinh') {
      const heroP = rd.players[me];
      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">Xếp bài Mậu Binh (13 lá)</span>
          <span class="hero-hint-sub">${heroP ? 'Bấm 2 lá bất kỳ để hoán đổi vị trí giữa các Chi' : 'Bạn đang xem ván này (tối đa 4 người/bộ bài)'}</span>
        </div>`;
      if (!heroP) {
        ctrlEl.innerHTML = isGuest() ? `<span class="hero-hint-sub">Đang xem bàn...</span>` : `<button class="btn btn-primary" id="btnMbForceScore">✓ So Chi Ngay</button>`;
        return;
      }
      ctrlEl.innerHTML = `
        <button class="btn btn-ghost" id="btnMbAuto">⚡ Xếp Tự Động</button>
        <button class="btn btn-ghost" id="btnMbSwap">⇅ Đổi Chi 2↔3</button>
        ${isGuest()
          ? `<button class="btn btn-primary" id="btnMbReady">${heroP.ready ? '✓ Đã Khóa Bài' : '✓ Binh Xong'}</button>`
          : `<button class="btn btn-primary" id="btnMbForceScore">✓ Binh Xong & So Chi</button>`}`;
      return;
    }

    if (state.game === 'tienlen') {
      const isHeroTurn = rd.turnIdx === me;
      const hand = (rd.players[me]?.cards || []).filter(Boolean);
      const chosen = hand.filter(c => state.localSelectedTl.has(c.id));
      const previewCombo = chosen.length ? R.TienLenRules.identifyCombo(chosen) : null;

      leftEl.innerHTML = `
        <div class="hero-hand-summary">
          <span class="hero-strength-label">${previewCombo ? `Đang chọn: ${previewCombo.label}` : (isHeroTurn ? 'Đến lượt bạn đánh bài!' : `Đang chờ ${state.seats[rd.turnIdx]?.name || '...'}`)}</span>
          <span class="hero-hint-sub">${rd.tableCombo ? `Bài trên bàn: ${rd.tableCombo.label}` : 'Vòng mới — Đánh bộ bất kỳ'}</span>
        </div>`;
      ctrlEl.innerHTML = `
        <button class="btn btn-ghost" id="btnTlHint" ${!isHeroTurn ? 'disabled' : ''}>💡 Gợi Ý</button>
        <button class="btn btn-fold" id="btnTlPass" ${!isHeroTurn || !rd.tableCombo ? 'disabled' : ''}>Bỏ Lượt</button>
        <button class="btn btn-primary" id="btnTlPlay" ${!isHeroTurn ? 'disabled' : ''}>Đánh Bài</button>`;
    }
  }

  function renderHudOnlineBadge() {
    const btn = document.getElementById('btnOnlineModal');
    if (!btn) return;
    if (Net.mode === 'host') {
      btn.classList.add('online-active');
      btn.innerHTML = `🟢 <span class="btn-txt">Phòng #${Net.roomCode} (${1 + Net.guestConns.size}/6)</span>`;
    } else if (Net.mode === 'guest') {
      btn.classList.add('online-active');
      btn.innerHTML = `🟢 <span class="btn-txt">Phòng #${Net.roomCode}</span>`;
    } else {
      btn.classList.remove('online-active');
      btn.innerHTML = `🌐 <span class="btn-txt">Phòng Online</span>`;
    }
    // Disable game tabs & Host chip button for Guests
    document.querySelectorAll('.game-tab').forEach(tab => {
      tab.disabled = isGuest();
      tab.style.opacity = isGuest() && !tab.classList.contains('active') ? '0.45' : '';
    });
    const hostBtn = document.getElementById('btnHostModal');
    if (hostBtn) hostBtn.style.display = isGuest() ? 'none' : 'inline-flex';
    const addBotBtn = document.getElementById('btnAddBot');
    if (addBotBtn) addBotBtn.style.display = isGuest() ? 'none' : 'inline-flex';
  }

  function renderAll(shouldBroadcast = true) {
    document.querySelectorAll('.game-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.game === state.game));
    document.body.classList.remove('theme-crimson', 'theme-navy');
    if (state.theme === 'crimson') document.body.classList.add('theme-crimson');
    if (state.theme === 'navy') document.body.classList.add('theme-navy');
    document.getElementById('stakesBadge').textContent = `Sàn ${fmtChips(state.baseBet)}`;
    renderHudOnlineBadge();
    renderSeats();
    renderTableCenter();
    renderHeroTray();
    renderActionDock();
    if (shouldBroadcast) syncOnline();
  }

  // =========================================================================
  // ONLINE P2P ROOM MODAL
  // =========================================================================
  function openOnlineModal(prefillCode = '') {
    renderOnlineModal(prefillCode);
    document.getElementById('onlineModal').classList.add('open');
  }

  function renderOnlineModal(prefillCode = '') {
    const body = document.getElementById('onlineModalBody');
    if (!body) return;
    const peerOk = Net.isAvailable();

    if (Net.mode === 'host') {
      const inviteUrl = Net.getInviteUrl();
      const connectedList = state.seats.filter(s => s.id === 0 || s.isRemote);
      body.innerHTML = `
        <div class="room-banner">
          <div>
            <div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;font-weight:700;">Mã Phòng Online (P2P WebRTC)</div>
            <div class="room-code-big tabular">${Net.roomCode}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="btnCopyRoomCode">📋 Copy Mã</button>
            <button class="btn btn-call btn-sm" id="btnCopyInviteLink">🔗 Copy Link Mời</button>
          </div>
        </div>
        <div class="rules-section">
          <h3>Người chơi thật trong phòng (${connectedList.length}/6)</h3>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
            ${connectedList.map(s => `
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:6px 10px;background:rgba(255,255,255,0.03);border-radius:8px;">
                <span><span class="online-dot"></span><strong>${s.name}</strong> (Ghế ${s.id + 1}${s.id === 0 ? ' • Host' : ''})</span>
                <span class="tabular" style="color:var(--gold);font-weight:800;">${fmtChips(s.chips)} chip</span>
              </div>
            `).join('')}
          </div>
          <p style="font-size:11.5px;color:var(--text-secondary);margin-top:8px;">
            Gửi link mời hoặc mã <strong>${Net.roomCode}</strong> cho tối đa 5 bạn bè. Bạn có thể bấm <strong>💰 Cấp Chip</strong> bất cứ lúc nào để nạp/chỉnh chip cho từng người!
          </p>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <button class="btn btn-fold btn-sm" id="btnLeaveOnline">Đóng Phòng (Về Offline)</button>
          <button class="btn btn-ghost btn-sm" data-close-modal>Tiếp tục chơi</button>
        </div>
      `;
      return;
    }

    if (Net.mode === 'guest') {
      body.innerHTML = `
        <div class="room-banner">
          <div>
            <div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;font-weight:700;">Đang trong phòng</div>
            <div class="room-code-big tabular">#${Net.roomCode}</div>
          </div>
          <span class="seat-status-tag tag-win">🟢 Đã kết nối • Ghế ${Net.mySeatId + 1}</span>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);line-height:1.5;">
          Bạn đang chơi trực tiếp cùng Host và các thành viên trong phòng qua P2P WebRTC. Cần thêm chip? Nhắn Host bấm <strong>Cấp Chip</strong> cho ghế của bạn!
        </p>
        <div style="display:flex;justify-content:space-between;">
          <button class="btn btn-fold btn-sm" id="btnLeaveOnline">Rời Phòng</button>
          <button class="btn btn-primary btn-sm" data-close-modal>Quay lại bàn</button>
        </div>
      `;
      return;
    }

    // Offline -> If opened via invite link (?room=XXXX), show ultra-clean 1-step Name Join!
    const myName = state.seats[0].name.replace(/\s*\(Host\)\s*/i, '') || '';
    if (prefillCode) {
      body.innerHTML = `
        <div class="room-banner">
          <div>
            <div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;font-weight:700;">Bạn được mời vào bàn</div>
            <div class="room-code-big tabular">#${prefillCode}</div>
          </div>
          <span class="seat-status-tag tag-info">Tối đa 6 người</span>
        </div>
        <div class="rules-section">
          <h3>Nhập tên của bạn để vào chơi ngay</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <input type="text" id="onlineGuestName" class="host-input" style="flex:1;min-width:170px;font-size:14px;padding:9px 12px;" value="${myName && myName !== 'Bạn' ? myName : ''}" placeholder="Nhập tên của bạn..." maxlength="16" autofocus />
            <input type="hidden" id="onlineJoinCode" value="${prefillCode}" />
            <button class="btn btn-call" id="btnJoinOnlineRoom" ${!peerOk ? 'disabled' : ''}>▶ Vào Bàn Ngay</button>
          </div>
        </div>
      `;
      setTimeout(() => document.getElementById('onlineGuestName')?.focus(), 50);
      return;
    }

    body.innerHTML = `
      ${!peerOk ? `<div class="mb-lung-warn">⚠️ Môi trường preview hiện tại đang chặn mạng ngoài (PeerJS). Hãy mở link GitHub Pages của bạn trên trình duyệt để chơi Online P2P!</div>` : ''}
      <div class="rules-section">
        <h3>1. Tạo Phòng Mới (Làm Host • Cấp Chip cho cả bàn)</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <input type="text" id="onlineHostName" class="host-input" style="flex:1;min-width:150px;" value="${myName || 'Host'}" placeholder="Tên của bạn..." maxlength="16" />
          <button class="btn btn-primary" id="btnCreateOnlineRoom" ${!peerOk ? 'disabled' : ''}>🚀 Tạo Phòng 6 Người</button>
        </div>
      </div>
      <div class="rules-section">
        <h3>2. Vào Phòng Bằng Mã</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <input type="text" id="onlineGuestName" class="host-input" style="flex:1;min-width:130px;" value="${myName && myName !== 'Bạn' ? myName : ''}" placeholder="Tên của bạn..." maxlength="16" />
          <input type="text" id="onlineJoinCode" class="host-input tabular" style="width:130px;text-transform:uppercase;letter-spacing:0.1em;" value="" placeholder="MÃ PHÒNG" maxlength="8" />
          <button class="btn btn-call" id="btnJoinOnlineRoom" ${!peerOk ? 'disabled' : ''}>🔗 Vào Phòng</button>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // HOST CHIP MANAGER MODAL
  // =========================================================================
  function openHostModal(focusSeatId = null) {
    if (isGuest()) {
      showToast('Chỉ Host mới có quyền cấp chip và chỉnh ghế!');
      return;
    }
    renderHostModal(focusSeatId);
    document.getElementById('hostModal').classList.add('open');
  }

  function renderHostModal(focusSeatId = null) {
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
        ${state.seats.map(s => `
          <div class="seat-mgr-row ${!s.active ? 'inactive' : ''}" style="${focusSeatId === s.id ? 'border-color:var(--gold);background:rgba(229,184,92,0.08);' : ''}">
            <div class="avatar-circle" style="width:32px;height:32px;font-size:12px;background:${s.color};">${s.avatar}</div>
            <input type="text" class="host-input" data-seat-name="${s.id}" value="${s.name}" maxlength="16" />
            <select class="host-select" data-seat-role="${s.id}" ${s.isRemote ? 'disabled' : ''}>
              ${s.id === 0
                ? `<option value="human" selected>Bạn (Host)</option>`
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
  // DISPATCH & NETWORK CALLBACKS
  // =========================================================================
  function addOneBot() {
    if (isGuest()) return;
    const empty = state.seats.find(s => s.id > 0 && !s.active);
    if (!empty) {
      showToast('Bàn đã đủ 6/6 ghế! Không thể thêm Bot.');
      SFX.error();
      return;
    }
    const def = defaultSeats()[empty.id];
    empty.active = true;
    empty.isBot = true;
    empty.isRemote = false;
    empty.peerId = null;
    empty.name = def.name;
    empty.avatar = def.avatar;
    if (empty.chips < state.baseBet) empty.chips = 200000;
    SFX.chip();
    savePersisted();
    showToast(`🤖 Đã thêm ${empty.name} vào Ghế ${empty.id + 1}`);
    renderAll();
    if (document.getElementById('hostModal').classList.contains('open')) renderHostModal(empty.id);
  }

  function removeAllBots() {
    if (isGuest()) return;
    let removed = 0;
    state.seats.forEach(s => {
      if (s.id > 0 && s.active && s.isBot && !s.isRemote) {
        s.active = false;
        s.isBot = false;
        removed++;
      }
    });
    if (removed > 0) {
      clearTimers();
      state.round = null;
      savePersisted();
      renderAll();
      showToast(`Đã xóa ${removed} Bot khỏi bàn.`);
      if (document.getElementById('hostModal').classList.contains('open')) renderHostModal();
    } else {
      showToast('Hiện không có Bot nào trên bàn.');
    }
  }

  function startNewHand() {
    if (isGuest()) return;
    if (state.game === 'lieng') LiengEngine.startHand();
    else if (state.game === 'bacay') BaCayEngine.startBetting();
    else if (state.game === 'maubinh') MauBinhEngine.startHand();
    else if (state.game === 'tienlen') TienLenEngine.startHand();
  }

  function switchGame(gameKey) {
    if (isGuest()) return;
    clearTimers();
    state.game = gameKey;
    state.round = null;
    savePersisted();
    renderAll();
    if (state.seats.filter(s => s.active).length >= 2) startNewHand();
  }

  function setupNetwork() {
    if (!Net) return;
    Net.init({
      onStatusChange() {
        renderHudOnlineBadge();
        if (document.getElementById('onlineModal').classList.contains('open')) renderOnlineModal();
      },
      onError(msg) {
        showToast(msg);
        SFX.error();
        if (document.getElementById('onlineModal').classList.contains('open')) renderOnlineModal();
      },
      onToast(text) { showToast(text); },
      onHostReady(code, hostName) {
        if (hostName) {
          state.seats[0].name = hostName;
          state.seats[0].avatar = initials(hostName);
        }
        showToast(`🟢 Đã mở phòng Online #${code}!`);
        savePersisted();
        renderAll();
        renderOnlineModal();
      },
      onHostAssignSeat(peerId, guestName) {
        // Prefer empty seat first, otherwise replace a Bot seat (1..5)
        let target = state.seats.find(s => s.id > 0 && !s.active && !s.isRemote);
        if (!target) target = state.seats.find(s => s.id > 0 && !s.isRemote);
        if (!target) return null;
        target.active = true;
        target.isBot = false;
        target.isRemote = true;
        target.peerId = peerId;
        target.name = guestName || `Khách ${target.id + 1}`;
        target.avatar = initials(target.name);
        if (target.chips < state.baseBet) target.chips = 200000;
        const msg = `🟢 ${target.name} đã vào Ghế ${target.id + 1}!`;
        showToast(msg);
        Net.broadcastToast(msg);
        renderAll();
        if (document.getElementById('onlineModal').classList.contains('open')) renderOnlineModal();
        return target.id;
      },
      onHostBroadcastNeeded() {
        syncOnline();
      },
      onHostGuestLeft(seatId, guestName) {
        const s = state.seats[seatId];
        if (s) {
          s.active = false;
          s.isRemote = false;
          s.peerId = null;
          s.isBot = false;
        }
        showToast(`⚠️ ${guestName} đã rời phòng (Ghế ${seatId + 1} trống)`);
        if (state.round && state.round.players && state.round.players[seatId]) {
          // Safely fold/pass if they left mid-hand
          if (state.game === 'lieng' && state.round.turnIdx === seatId) LiengEngine.act(seatId, 'fold');
          else if (state.game === 'tienlen' && state.round.turnIdx === seatId) TienLenEngine.passTurn(seatId);
        }
        renderAll();
      },
      onHostGuestAction(seatId, msg) {
        if (!msg || !msg.type) return;
        if (msg.type === 'LIENG_ACT') LiengEngine.act(seatId, msg.action, msg.amount);
        else if (msg.type === 'BACAY_BET') BaCayEngine.setBet(seatId, msg.mult);
        else if (msg.type === 'MB_SWAP') MauBinhEngine.swapCards(seatId, msg.from, msg.to);
        else if (msg.type === 'MB_AUTO') MauBinhEngine.autoSort(seatId);
        else if (msg.type === 'MB_SWAP_23') MauBinhEngine.swapMidBot(seatId);
        else if (msg.type === 'MB_READY') MauBinhEngine.markReady(seatId);
        else if (msg.type === 'TL_PLAY') TienLenEngine.handleRemotePlay(seatId, msg.cardIds);
        else if (msg.type === 'TL_PASS') TienLenEngine.passTurn(seatId);
      },
      onGuestJoined(seatId, code) {
        showToast(`🟢 Đã vào phòng #${code} (Ghế ${seatId + 1})!`);
        document.getElementById('onlineModal').classList.remove('open');
        SFX.win();
      },
      onGuestState(payload) {
        applyGuestState(payload);
      }
    });
  }

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  function bindEvents() {
    document.querySelectorAll('.game-tab').forEach(btn => {
      btn.addEventListener('click', () => switchGame(btn.dataset.game));
    });
    document.getElementById('btnOnlineModal').addEventListener('click', () => openOnlineModal());
    document.getElementById('btnAddBot').addEventListener('click', () => addOneBot());
    document.getElementById('btnHostModal').addEventListener('click', () => openHostModal(null));
    document.getElementById('btnRulesModal').addEventListener('click', () => document.getElementById('rulesModal').classList.add('open'));
    document.getElementById('btnThemeCycle').addEventListener('click', () => {
      const order = ['emerald', 'crimson', 'navy'];
      state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
      savePersisted(); renderAll();
      showToast(`Đã đổi mặt bàn: ${{ emerald: 'WPT Emerald', crimson: 'N8 Crimson', navy: 'Royal Midnight' }[state.theme]}`);
    });
    document.getElementById('btnSfxToggle').addEventListener('click', (e) => {
      SFX.enabled = !SFX.enabled; e.currentTarget.textContent = SFX.enabled ? '🔊' : '🔇';
      showToast(SFX.enabled ? 'Đã bật âm thanh' : 'Đã tắt âm thanh');
    });

    document.querySelectorAll('.modal-backdrop').forEach(bg => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg || e.target.closest('[data-close-modal]')) bg.classList.remove('open');
      });
    });

    document.getElementById('seatsLayer').addEventListener('click', (e) => {
      const plate = e.target.closest('[data-open-host]');
      if (plate) openHostModal(Number(plate.dataset.openHost));
    });

    document.getElementById('heroTray').addEventListener('click', (e) => {
      const tl = e.target.closest('[data-tl-card]');
      if (tl) { TienLenEngine.toggleSelectCard(tl.dataset.tlCard); return; }
      const mb = e.target.closest('[data-mb-chi]');
      if (mb) MauBinhEngine.clickCard(mb.dataset.mbChi, Number(mb.dataset.mbIdx));
    });

    document.getElementById('dockControls').addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      const me = mySeatId();
      if (t.id === 'btnNewHand') startNewHand();
      else if (t.id === 'btnAddBotDock') addOneBot();
      else if (t.id === 'btnOpenHostDock') openHostModal(null);
      else if (t.id === 'btnLiengFold') LiengEngine.act(me, 'fold');
      else if (t.id === 'btnLiengCall') {
        const toCall = Math.max(0, state.round.currentBet - state.round.players[me].bet);
        LiengEngine.act(me, toCall === 0 ? 'check' : 'call');
      } else if (t.id === 'btnLiengRaise') {
        const sl = document.getElementById('liengSlider');
        LiengEngine.act(me, 'raise', sl ? Number(sl.value) : state.localRaiseAmount);
      } else if (t.dataset.qb) {
        const rd = state.round, p = rd.players[me], maxBet = state.seats[me].chips + p.bet, minR = Math.min(maxBet, rd.currentBet + rd.minRaise);
        let val = minR;
        if (t.dataset.qb === 'half') val = Math.max(minR, Math.min(maxBet, rd.currentBet + Math.round(rd.pot / 2)));
        else if (t.dataset.qb === 'pot') val = Math.max(minR, Math.min(maxBet, rd.currentBet + rd.pot));
        else if (t.dataset.qb === 'allin') val = maxBet;
        state.localRaiseAmount = val;
        const sl = document.getElementById('liengSlider'); if (sl) sl.value = val;
        const lbl = document.getElementById('raiseValText'); if (lbl) lbl.textContent = fmtChips(val);
        SFX.chip();
      } else if (t.dataset.bcMult) BaCayEngine.setBet(me, Number(t.dataset.bcMult));
      else if (t.id === 'btnBaCayDeal') BaCayEngine.dealCards();
      else if (t.id === 'btnBaCayReveal') BaCayEngine.showdown();
      else if (t.id === 'btnMbAuto') MauBinhEngine.autoSort(me);
      else if (t.id === 'btnMbSwap') MauBinhEngine.swapMidBot(me);
      else if (t.id === 'btnMbReady') MauBinhEngine.markReady(me);
      else if (t.id === 'btnMbForceScore') MauBinhEngine.finishAndScore();
      else if (t.id === 'btnTlHint') TienLenEngine.hintLocal();
      else if (t.id === 'btnTlPass') TienLenEngine.passTurn(me);
      else if (t.id === 'btnTlPlay') TienLenEngine.playSelectedLocal();
    });

    document.getElementById('dockControls').addEventListener('input', (e) => {
      if (e.target.id === 'liengSlider') {
        state.localRaiseAmount = Number(e.target.value);
        const lbl = document.getElementById('raiseValText');
        if (lbl) lbl.textContent = fmtChips(state.localRaiseAmount);
      }
    });

    // Online Modal Events
    document.getElementById('onlineModalBody').addEventListener('click', (e) => {
      const btn = e.target.closest('button'); if (!btn) return;
      if (btn.id === 'btnCreateOnlineRoom') {
        const name = (document.getElementById('onlineHostName')?.value || 'Host').trim();
        Net.createRoom(name);
      } else if (btn.id === 'btnJoinOnlineRoom') {
        const name = (document.getElementById('onlineGuestName')?.value || 'Khách').trim();
        const code = (document.getElementById('onlineJoinCode')?.value || '').trim();
        Net.joinRoom(code, name);
      } else if (btn.id === 'btnCopyRoomCode') {
        navigator.clipboard?.writeText(Net.roomCode).then(() => showToast(`Đã copy mã phòng: ${Net.roomCode}`)).catch(() => showToast(`Mã phòng: ${Net.roomCode}`));
      } else if (btn.id === 'btnCopyInviteLink') {
        const url = Net.getInviteUrl();
        navigator.clipboard?.writeText(url).then(() => showToast('Đã copy link mời — gửi cho bạn bè để vào bàn!')).catch(() => showToast(url));
      } else if (btn.id === 'btnLeaveOnline') {
        Net.disconnect();
        state.seats.forEach(s => { if (s.isRemote) { s.isRemote = false; s.peerId = null; s.isBot = true; } });
        state.round = null;
        renderAll();
        renderOnlineModal();
        startNewHand();
      }
    });

    document.getElementById('onlineModalBody').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target.id === 'onlineGuestName' || e.target.id === 'onlineJoinCode')) {
        document.getElementById('btnJoinOnlineRoom')?.click();
      }
    });

    // Host Modal Events
    document.getElementById('hostModalBody').addEventListener('click', (e) => {
      const btn = e.target.closest('button'); if (!btn) return;
      if (btn.id === 'btnCloseHostDone') { document.getElementById('hostModal').classList.remove('open'); return; }
      if (btn.id === 'btnAddBotModal') { addOneBot(); return; }
      if (btn.id === 'btnRemoveAllBots') { removeAllBots(); return; }
      if (btn.dataset.addChip !== undefined) {
        const id = Number(btn.dataset.addChip);
        state.seats[id].chips = Math.max(0, state.seats[id].chips + Number(btn.dataset.amt));
        SFX.chip(); savePersisted(); renderHostModal(id); renderAll();
      } else if (btn.dataset.grantAll) {
        const amt = Number(btn.dataset.grantAll);
        state.seats.forEach(s => { if (s.active) s.chips += amt; });
        SFX.chip(); savePersisted(); renderHostModal(); renderAll();
        const msg = `💰 Host đã cấp +${fmtChips(amt)} chip cho cả bàn!`;
        showToast(msg); Net.broadcastToast(msg);
      } else if (btn.dataset.setAll) {
        const amt = Number(btn.dataset.setAll);
        state.seats.forEach(s => { if (s.active) s.chips = amt; });
        SFX.chip(); savePersisted(); renderHostModal(); renderAll();
        const msg = `💰 Host đặt lại ${fmtChips(amt)} chip cho cả bàn!`;
        showToast(msg); Net.broadcastToast(msg);
      }
    });

    document.getElementById('hostModalBody').addEventListener('change', (e) => {
      const el = e.target;
      if (el.id === 'hostBaseBet') { state.baseBet = Number(el.value); savePersisted(); renderAll(); }
      else if (el.dataset.seatName !== undefined) {
        const id = Number(el.dataset.seatName), val = el.value.trim() || `Người ${id + 1}`;
        state.seats[id].name = val; state.seats[id].avatar = initials(val);
        savePersisted(); renderAll();
      } else if (el.dataset.seatRole !== undefined) {
        const id = Number(el.dataset.seatRole);
        if (el.value === 'empty') state.seats[id].active = false;
        else { state.seats[id].active = true; state.seats[id].isBot = el.value === 'bot'; }
        savePersisted(); renderHostModal(id); renderAll();
      } else if (el.dataset.seatChips !== undefined) {
        state.seats[Number(el.dataset.seatChips)].chips = Math.max(0, Math.round(Number(el.value) || 0));
        SFX.chip(); savePersisted(); renderAll();
      }
    });
  }

  // Boot
  window.addEventListener('DOMContentLoaded', () => {
    loadPersisted();
    setupNetwork();
    bindEvents();
    renderAll();

    const urlRoom = Net ? Net.getRoomCodeFromUrl() : null;
    if (urlRoom) {
      openOnlineModal(urlRoom);
    } else {
      if (state.seats.filter(s => s.active).length >= 2) startNewHand();
      // Auto-create an online room immediately so Host can share the invite link in 1 click!
      if (Net && Net.isAvailable()) {
        Net.createRoom(state.seats[0].name);
      }
    }
  });
})();
