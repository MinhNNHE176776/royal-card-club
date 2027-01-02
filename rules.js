/**
 * ROYAL CLUB — Official Vietnamese Card Games Rules Engine
 * Covers: Liêng, 3 Cây (Ba Cây), Mậu Binh (Binh Xập Xám), Tiến Lên Miền Nam
 * Pure logic module (works in both Browser and Node.js for unit testing).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CardRules = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Suits: 'S' (Bích ♠), 'C' (Chuồn ♣), 'D' (Rô ♦), 'H' (Cơ ♥)
  const SUITS = ['S', 'C', 'D', 'H'];
  const SUIT_SYMBOL = { S: '♠', C: '♣', D: '♦', H: '♥' };
  const SUIT_NAME = { S: 'Bích', C: 'Chuồn', D: 'Rô', H: 'Cơ' };
  const SUIT_RED = { S: false, C: false, D: true, H: true };

  // Suit strength hierarchies (official):
  // Liêng & 3 Cây (Miền Bắc / chuẩn chính thống): Rô > Cơ > Chuồn > Bích
  const SUIT_RANK_LIENG_3CAY = { S: 0, C: 1, H: 2, D: 3 };
  // Tiến Lên Miền Nam & Mậu Binh: Cơ > Rô > Chuồn > Bích
  const SUIT_RANK_TL_MB = { S: 0, C: 1, D: 2, H: 3 };

  // Ranks: 2..14 (11=J, 12=Q, 13=K, 14=A)
  const RANK_LABEL = {
    2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8',
    9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A'
  };

  function makeCard(rank, suit) {
    return { rank, suit, id: `${rank}${suit}` };
  }

  function createDeck52() {
    const deck = [];
    for (const s of SUITS) {
      for (let r = 2; r <= 14; r++) {
        deck.push(makeCard(r, s));
      }
    }
    return deck;
  }

  function createDeck36() {
    // 3 Cây official deck: A (14) and 2..9 across all 4 suits (36 cards)
    const deck = [];
    const ranks = [14, 2, 3, 4, 5, 6, 7, 8, 9];
    for (const s of SUITS) {
      for (const r of ranks) {
        deck.push(makeCard(r, s));
      }
    }
    return deck;
  }

  function shuffle(deck) {
    const a = deck.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function cardLabel(card) {
    return `${RANK_LABEL[card.rank]}${SUIT_SYMBOL[card.suit]}`;
  }

  // =========================================================================
  // 1. LIÊNG (3-Card Poker - Official Vietnamese Rules)
  // Ranking: Sáp (3) > Liêng (2) > Ảnh/Đĩ (1) > Điểm (0)
  // Suit tie-breaker: Rô ♦ > Cơ ♥ > Chuồn ♣ > Bích ♠
  // =========================================================================
  const LiengRules = {
    cardPoint(rank) {
      if (rank === 14) return 1;
      if (rank >= 10) return 0;
      return rank;
    },

    cardStrength(card) {
      // A=14 highest, down to 2; suit Rô > Cơ > Chuồn > Bích
      return card.rank * 10 + SUIT_RANK_LIENG_3CAY[card.suit];
    },

    evaluateHand(cards) {
      if (!cards || cards.length !== 3) {
        return { category: -1, rankVal: 0, suitVal: 0, label: 'Không hợp lệ', tieBreak: [0] };
      }
      const sorted = cards.slice().sort((a, b) => this.cardStrength(b) - this.cardStrength(a));
      const ranks = sorted.map(c => c.rank).sort((a, b) => a - b); // ascending

      // 1. Sáp (Three of a kind): AAA > KKK > ... > 222
      if (ranks[0] === ranks[1] && ranks[1] === ranks[2]) {
        return {
          category: 3,
          label: `Sáp ${RANK_LABEL[ranks[0]]}`,
          tieBreak: [ranks[0]]
        };
      }

      // 2. Liêng (3-card straight: A-2-3 lowest up to Q-K-A highest; K-A-2 is NOT Liêng)
      const isA23 = ranks[0] === 2 && ranks[1] === 3 && ranks[2] === 14;
      const isNormalStraight = (ranks[1] === ranks[0] + 1) && (ranks[2] === ranks[1] + 1);
      if (isA23 || isNormalStraight) {
        const highRank = isA23 ? 3 : ranks[2];
        // Tie-break: highest card in the straight's suit (for A-2-3, the 3 or A? Standard: highest card in sequence, i.e. Q-K-A -> A, A-2-3 -> 3)
        const keyCard = sorted.find(c => c.rank === (isA23 ? 3 : ranks[2])) || sorted[0];
        return {
          category: 2,
          label: isA23 ? 'Liêng A-2-3' : `Liêng ${RANK_LABEL[ranks[0]]}-${RANK_LABEL[ranks[1]]}-${RANK_LABEL[ranks[2]]}`,
          tieBreak: [highRank, SUIT_RANK_LIENG_3CAY[keyCard.suit]]
        };
      }

      // 3. Ảnh (Đĩ / Ba Tây): all 3 cards are J, Q, K (11, 12, 13)
      if (ranks[0] >= 11 && ranks[2] <= 13) {
        return {
          category: 1,
          label: 'Ảnh (Ba Tây)',
          tieBreak: sorted.map(c => this.cardStrength(c))
        };
      }

      // 4. Điểm (0..9)
      const pts = (this.cardPoint(cards[0].rank) + this.cardPoint(cards[1].rank) + this.cardPoint(cards[2].rank)) % 10;
      return {
        category: 0,
        points: pts,
        label: pts === 0 ? 'Bù (0 điểm)' : `${pts} điểm`,
        // Official tie-breaker for same điểm: highest card rank then suit (Rô > Cơ > Chuồn > Bích)
        tieBreak: [pts, ...sorted.map(c => this.cardStrength(c))]
      };
    },

    compareHands(cardsA, cardsB) {
      const a = this.evaluateHand(cardsA);
      const b = this.evaluateHand(cardsB);
      if (a.category !== b.category) return a.category - b.category;
      const len = Math.max(a.tieBreak.length, b.tieBreak.length);
      for (let i = 0; i < len; i++) {
        const va = a.tieBreak[i] || 0;
        const vb = b.tieBreak[i] || 0;
        if (va !== vb) return va - vb;
      }
      return 0;
    }
  };

  // =========================================================================
  // 2. 3 CÂY (BA CÂY - Official 36-Card Vietnamese Rules)
  // Deck: A, 2..9 (36 cards). Score: sum % 10 (0 => 10 điểm, highest!).
  // Tie-breaker: Highest suit (Rô ♦ > Cơ ♥ > Chuồn ♣ > Bích ♠),
  //              then highest rank in that suit (A > 9 > 8 > ... > 2).
  //              A♦ is the absolute highest card in 3 Cây.
  // =========================================================================
  const BaCayRules = {
    cardPoint(rank) {
      return rank === 14 ? 1 : rank;
    },

    // Official 3 Cây card priority: Suit first (Rô > Cơ > Chuồn > Bích), then Rank (A=14 > 9 > 8 > ... > 2)
    cardPriority(card) {
      const suitScore = SUIT_RANK_LIENG_3CAY[card.suit]; // D:3, H:2, C:1, S:0
      const rankScore = card.rank === 14 ? 14 : card.rank; // A=14 > 9..2
      return suitScore * 100 + rankScore;
    },

    evaluateHand(cards) {
      if (!cards || cards.length !== 3) {
        return { points: 0, label: 'Không hợp lệ', bestCard: null, priority: 0, multiplier: 1 };
      }
      const sum = cards.reduce((acc, c) => acc + this.cardPoint(c.rank), 0);
      const rem = sum % 10;
      const points = rem === 0 ? 10 : rem;

      const sorted = cards.slice().sort((a, b) => this.cardPriority(b) - this.cardPriority(a));
      const bestCard = sorted[0];

      // Check Sáp (rare 3 of a kind) or 10 điểm A♦ for display highlight
      const isSap = cards[0].rank === cards[1].rank && cards[1].rank === cards[2].rank;
      const hasAceDiamond = cards.some(c => c.rank === 14 && c.suit === 'D');

      let label = points === 10 ? '10 điểm (Mười)' : `${points} điểm`;
      if (points === 10 && hasAceDiamond) label = '10 điểm (A♦)';
      else if (isSap) label = `${points} điểm (Sáp ${RANK_LABEL[cards[0].rank]})`;

      return {
        points,
        bestCard,
        priority: this.cardPriority(bestCard),
        tieBreak: sorted.map(c => this.cardPriority(c)),
        isTen: points === 10,
        isSap,
        hasAceDiamond,
        label
      };
    },

    compareHands(cardsA, cardsB) {
      const a = this.evaluateHand(cardsA);
      const b = this.evaluateHand(cardsB);
      if (a.points !== b.points) return a.points - b.points;
      for (let i = 0; i < 3; i++) {
        if (a.tieBreak[i] !== b.tieBreak[i]) return a.tieBreak[i] - b.tieBreak[i];
      }
      return 0;
    }
  };

  // =========================================================================
  // 3. MẬU BINH (BINH XẬP XÁM - Official 13-Card Rules)
  // Chi Đầu (3 cards) <= Chi Giữa (5 cards) <= Chi Cuối (5 cards)
  // Categories (5-card):
  //   8: Thùng Phá Sảnh, 7: Tứ Quý, 6: Cù Lũ, 5: Thùng,
  //   4: Sảnh, 3: Sám Cô, 2: Thú (2 Đôi), 1: Đôi, 0: Mậu Thầu
  // Categories (3-card):
  //   3: Sám Cô, 1: Đôi, 0: Mậu Thầu
  // =========================================================================
  const MB_CAT_NAMES = {
    8: 'Thùng Phá Sảnh',
    7: 'Tứ Quý',
    6: 'Cù Lũ',
    5: 'Thùng',
    4: 'Sảnh',
    3: 'Sám Cô',
    2: 'Thú',
    1: 'Đôi',
    0: 'Mậu Thầu'
  };

  const MauBinhRules = {
    CAT_NAMES: MB_CAT_NAMES,

    evaluateFive(cards) {
      if (!cards || cards.length !== 5) return { category: -1, tieBreak: [], label: 'Thiếu bài' };
      const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
      const isFlush = cards.every(c => c.suit === cards[0].suit);

      // Count frequencies
      const counts = {};
      for (const r of ranks) counts[r] = (counts[r] || 0) + 1;
      const groups = Object.entries(counts)
        .map(([r, cnt]) => ({ rank: Number(r), cnt }))
        .sort((a, b) => (b.cnt - a.cnt) || (b.rank - a.rank));

      // Straight check (10-J-Q-K-A is highest [14], A-2-3-4-5 is Sảnh Thượng [13.5 or 5; in official VN Mậu Binh, A-2-3-4-5 is 2nd highest straight right below 10-J-Q-K-A!])
      let isStraight = false;
      let straightHigh = 0;
      if (groups.length === 5) {
        if (ranks[0] - ranks[4] === 4) {
          isStraight = true;
          straightHigh = ranks[0]; // 14 for A-K-Q-J-10, 13 for K-Q-J-10-9, ..., 6 for 6-5-4-3-2
        } else if (ranks[0] === 14 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2) {
          isStraight = true;
          // Official VN Mậu Binh: Sảnh A-2-3-4-5 (Sảnh nhì) ranks second only to 10-J-Q-K-A (above 9-10-J-Q-K)
          straightHigh = 13.5;
        }
      }

      if (isFlush && isStraight) {
        return { category: 8, tieBreak: [straightHigh], label: 'Thùng Phá Sảnh' };
      }
      if (groups[0].cnt === 4) {
        return { category: 7, tieBreak: [groups[0].rank, groups[1].rank], label: `Tứ Quý ${RANK_LABEL[groups[0].rank]}` };
      }
      if (groups[0].cnt === 3 && groups[1].cnt === 2) {
        return { category: 6, tieBreak: [groups[0].rank, groups[1].rank], label: `Cù Lũ ${RANK_LABEL[groups[0].rank]}` };
      }
      if (isFlush) {
        return { category: 5, tieBreak: ranks, label: 'Thùng' };
      }
      if (isStraight) {
        return { category: 4, tieBreak: [straightHigh], label: straightHigh === 14 ? 'Sảnh Thượng' : 'Sảnh' };
      }
      if (groups[0].cnt === 3) {
        return { category: 3, tieBreak: [groups[0].rank, groups[1].rank, groups[2].rank], label: `Sám Cô ${RANK_LABEL[groups[0].rank]}` };
      }
      if (groups[0].cnt === 2 && groups[1].cnt === 2) {
        return { category: 2, tieBreak: [groups[0].rank, groups[1].rank, groups[2].rank], label: `Thú ${RANK_LABEL[groups[0].rank]}-${RANK_LABEL[groups[1].rank]}` };
      }
      if (groups[0].cnt === 2) {
        return { category: 1, tieBreak: [groups[0].rank, groups[1].rank, groups[2].rank, groups[3].rank], label: `Đôi ${RANK_LABEL[groups[0].rank]}` };
      }
      return { category: 0, tieBreak: ranks, label: `Mậu Thầu ${RANK_LABEL[ranks[0]]}` };
    },

    evaluateThree(cards) {
      if (!cards || cards.length !== 3) return { category: -1, tieBreak: [], label: 'Thiếu bài' };
      const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
      const counts = {};
      for (const r of ranks) counts[r] = (counts[r] || 0) + 1;
      const groups = Object.entries(counts)
        .map(([r, cnt]) => ({ rank: Number(r), cnt }))
        .sort((a, b) => (b.cnt - a.cnt) || (b.rank - a.rank));

      if (groups[0].cnt === 3) {
        return { category: 3, tieBreak: [groups[0].rank], label: `Sám Cô ${RANK_LABEL[groups[0].rank]}` };
      }
      if (groups[0].cnt === 2) {
        return { category: 1, tieBreak: [groups[0].rank, groups[1].rank], label: `Đôi ${RANK_LABEL[groups[0].rank]}` };
      }
      return { category: 0, tieBreak: ranks, label: `Mậu Thầu ${RANK_LABEL[ranks[0]]}` };
    },

    compareEval(a, b) {
      if (a.category !== b.category) return a.category - b.category;
      const len = Math.min(a.tieBreak.length, b.tieBreak.length);
      for (let i = 0; i < len; i++) {
        if (a.tieBreak[i] !== b.tieBreak[i]) return a.tieBreak[i] - b.tieBreak[i];
      }
      return 0;
    },

    validateArrangement(chi1, chi2, chi3) {
      // chi1: 3 cards (Top), chi2: 5 cards (Middle), chi3: 5 cards (Bottom)
      const e1 = this.evaluateThree(chi1);
      const e2 = this.evaluateFive(chi2);
      const e3 = this.evaluateFive(chi3);
      const midVsTop = this.compareEval(e2, e1);
      const botVsMid = this.compareEval(e3, e2);
      const isValid = (e1.category >= 0 && e2.category >= 0 && e3.category >= 0) && (midVsTop >= 0) && (botVsMid >= 0);
      return {
        isValid,
        isLung: !isValid,
        e1, e2, e3
      };
    },

    // Check Mậu Binh Ăn Trắng (Instant Win) on 13 cards
    checkSpecial(cards13, chi1, chi2, chi3) {
      if (!cards13 || cards13.length !== 13) return null;
      const ranks = cards13.map(c => c.rank).sort((a, b) => a - b);
      const uniqueRanks = new Set(ranks);

      // 1. Sảnh Rồng (2..A, 13 distinct ranks)
      if (uniqueRanks.size === 13) {
        const allRed = cards13.every(c => SUIT_RED[c.suit]);
        const allBlack = cards13.every(c => !SUIT_RED[c.suit]);
        if (allRed || allBlack) {
          return { type: 'SANH_RONG_DONG_HOA', label: 'Sảnh Rồng Đồng Hoa', chiBonus: 24, rank: 6 };
        }
        return { type: 'SANH_RONG', label: 'Sảnh Rồng', chiBonus: 12, rank: 5 };
      }

      const counts = {};
      for (const r of ranks) counts[r] = (counts[r] || 0) + 1;
      const freq = Object.values(counts).sort((a, b) => b - a);

      // 2. Năm Đôi 1 Sám (3, 2, 2, 2, 2, 2)
      if (freq.length === 6 && freq[0] === 3 && freq.slice(1).every(v => v === 2)) {
        return { type: 'NAM_DOI_MOT_SAM', label: 'Năm Đôi 1 Sám', chiBonus: 6, rank: 4 };
      }

      // 3. Lục Phé Bôn (6 pairs + 1 odd, including 4-of-a-kind counted as 2 pairs)
      const pairCount = Object.values(counts).reduce((acc, c) => acc + Math.floor(c / 2), 0);
      if (pairCount === 6) {
        return { type: 'LUC_PHE_BON', label: 'Lục Phé Bôn (6 Đôi)', chiBonus: 6, rank: 3 };
      }

      // 4. Ba Thùng (check current arrangement if valid)
      if (chi1 && chi2 && chi3 && chi1.length === 3 && chi2.length === 5 && chi3.length === 5) {
        const f1 = chi1.every(c => c.suit === chi1[0].suit);
        const f2 = chi2.every(c => c.suit === chi2[0].suit);
        const f3 = chi3.every(c => c.suit === chi3[0].suit);
        if (f1 && f2 && f3) {
          return { type: 'BA_THUNG', label: 'Ba Thùng', chiBonus: 6, rank: 2 };
        }
        // 5. Ba Sảnh
        const is3Straight = (arr) => {
          const rs = arr.map(c => c.rank).sort((a, b) => a - b);
          if (new Set(rs).size !== 3) return false;
          return (rs[1] === rs[0] + 1 && rs[2] === rs[1] + 1) || (rs[0] === 2 && rs[1] === 3 && rs[2] === 14);
        };
        const e2 = this.evaluateFive(chi2);
        const e3 = this.evaluateFive(chi3);
        if (is3Straight(chi1) && (e2.category === 4 || e2.category === 8) && (e3.category === 4 || e3.category === 8)) {
          return { type: 'BA_SANH', label: 'Ba Sảnh', chiBonus: 6, rank: 1 };
        }
      }

      return null;
    },

    // Bonus chi for Hàng Đặc Biệt when winning a chi
    chiWinPoints(chiIndex, evalObj) {
      // chiIndex: 1 (Top/3), 2 (Middle/5), 3 (Bottom/5)
      if (chiIndex === 1 && evalObj.category === 3) return 3; // Sám cô chi đầu: +3 chi
      if (chiIndex === 2 && evalObj.category === 6) return 2; // Cù lũ chi giữa: +2 chi
      if (chiIndex === 2 && evalObj.category === 7) return 8; // Tứ quý chi giữa: +8 chi
      if (chiIndex === 2 && evalObj.category === 8) return 10; // Thùng phá sảnh chi giữa: +10 chi
      if (chiIndex === 3 && evalObj.category === 7) return 4; // Tứ quý chi cuối: +4 chi
      if (chiIndex === 3 && evalObj.category === 8) return 5; // Thùng phá sảnh chi cuối: +5 chi
      return 1;
    },

    // Score pairwise matchup between player A and player B (returns net chi for A)
    scoreMatchup(handA, handB) {
      const spA = this.checkSpecial(handA.all, handA.chi1, handA.chi2, handA.chi3);
      const spB = this.checkSpecial(handB.all, handB.chi1, handB.chi2, handB.chi3);

      if (spA && !spB) {
        return { total: spA.chiBonus, chiResults: [0, 0, 0], note: `Mậu Binh: ${spA.label}` };
      }
      if (!spA && spB) {
        return { total: -spB.chiBonus, chiResults: [0, 0, 0], note: `Thua Mậu Binh: ${spB.label}` };
      }
      if (spA && spB) {
        if (spA.rank > spB.rank) return { total: spA.chiBonus, chiResults: [0, 0, 0], note: `Thắng Mậu Binh (${spA.label})` };
        if (spA.rank < spB.rank) return { total: -spB.chiBonus, chiResults: [0, 0, 0], note: `Thua Mậu Binh (${spB.label})` };
        return { total: 0, chiResults: [0, 0, 0], note: 'Hòa Mậu Binh' };
      }

      const vA = this.validateArrangement(handA.chi1, handA.chi2, handA.chi3);
      const vB = this.validateArrangement(handB.chi1, handB.chi2, handB.chi3);

      if (vA.isLung && vB.isLung) {
        return { total: 0, chiResults: [0, 0, 0], note: 'Cả hai Binh Lủng (Hòa)' };
      }
      if (vA.isLung) {
        const pen = 2 * (this.chiWinPoints(1, vB.e1) + this.chiWinPoints(2, vB.e2) + this.chiWinPoints(3, vB.e3));
        return { total: -pen, chiResults: [-1, -1, -1], note: 'Binh Lủng (-x2)' };
      }
      if (vB.isLung) {
        const gain = 2 * (this.chiWinPoints(1, vA.e1) + this.chiWinPoints(2, vA.e2) + this.chiWinPoints(3, vA.e3));
        return { total: gain, chiResults: [1, 1, 1], note: 'Đối thủ Binh Lủng (+x2)' };
      }

      const pairs = [
        { idx: 1, a: vA.e1, b: vB.e1 },
        { idx: 2, a: vA.e2, b: vB.e2 },
        { idx: 3, a: vA.e3, b: vB.e3 }
      ];
      let net = 0;
      let wins = 0;
      let losses = 0;
      const chiResults = [];

      for (const p of pairs) {
        const cmp = this.compareEval(p.a, p.b);
        if (cmp > 0) {
          const pts = this.chiWinPoints(p.idx, p.a);
          net += pts;
          wins++;
          chiResults.push(pts);
        } else if (cmp < 0) {
          const pts = this.chiWinPoints(p.idx, p.b);
          net -= pts;
          losses++;
          chiResults.push(-pts);
        } else {
          chiResults.push(0);
        }
      }

      let note = '';
      if (wins === 3) {
        net *= 2;
        note = 'Sập 3 Chi (x2)';
      } else if (losses === 3) {
        net *= 2;
        note = 'Bị Sập 3 Chi (x2)';
      }
      return { total: net, chiResults, note };
    },

    // Smart heuristic auto-arranger for AI and "Xếp Tự Động" button
    autoArrange(cards13) {
      const cards = cards13.slice();
      // Try finding Ba Thùng first if possible
      const bySuit = { S: [], C: [], D: [], H: [] };
      cards.forEach(c => bySuit[c.suit].push(c));
      const suitCounts = Object.values(bySuit).map(a => a.length).sort((a, b) => b - a);
      if (
        (suitCounts[0] === 5 && suitCounts[1] === 5 && suitCounts[2] === 3) ||
        (suitCounts[0] === 8 && suitCounts[1] === 5) ||
        (suitCounts[0] === 10 && suitCounts[1] === 3) ||
        suitCounts[0] === 13
      ) {
        const groups = Object.values(bySuit).filter(a => a.length > 0).sort((a, b) => b.length - a.length);
        let c1 = [], c2 = [], c3 = [];
        if (groups.length === 3) {
          c3 = groups[0].sort((a, b) => b.rank - a.rank);
          c2 = groups[1].sort((a, b) => b.rank - a.rank);
          c1 = groups[2].sort((a, b) => b.rank - a.rank);
        } else if (groups.length === 2 && groups[0].length === 8) {
          const g0 = groups[0].sort((a, b) => b.rank - a.rank);
          c3 = g0.slice(0, 5);
          c1 = g0.slice(5, 8);
          c2 = groups[1].sort((a, b) => b.rank - a.rank);
        } else if (groups.length === 2 && groups[0].length === 10) {
          const g0 = groups[0].sort((a, b) => b.rank - a.rank);
          c3 = g0.slice(0, 5);
          c2 = g0.slice(5, 10);
          c1 = groups[1].sort((a, b) => b.rank - a.rank);
        } else {
          const g0 = groups[0].sort((a, b) => b.rank - a.rank);
          c3 = g0.slice(0, 5);
          c2 = g0.slice(5, 10);
          c1 = g0.slice(10, 13);
        }
        if (this.compareEval(this.evaluateFive(c3), this.evaluateFive(c2)) < 0) [c2, c3] = [c3, c2];
        return { chi1: c1, chi2: c2, chi3: c3 };
      }

      // Generate candidate 5-card hands for Chi 3 (bottom), then Chi 2 (middle), remaining 3 -> Chi 1
      // Enumerate all C(13,5) = 1287 is fast, and inside top candidates enumerate C(8,5) = 56!
      const comb5 = (arr) => {
        const res = [];
        const n = arr.length;
        for (let a = 0; a < n - 4; a++)
          for (let b = a + 1; b < n - 3; b++)
            for (let c = b + 1; c < n - 2; c++)
              for (let d = c + 1; d < n - 1; d++)
                for (let e = d + 1; e < n; e++)
                  res.push([arr[a], arr[b], arr[c], arr[d], arr[e]]);
        return res;
      };

      const scoreEval = (ev, weight) => {
        return (ev.category * 100 + (ev.tieBreak[0] || 0) * 2 + (ev.tieBreak[1] || 0) * 0.1) * weight;
      };

      const allBottom = comb5(cards).map(c3 => ({
        c3,
        e3: this.evaluateFive(c3)
      }));
      // Sort bottom candidates by strength and take top 40 diverse candidates
      allBottom.sort((x, y) => this.compareEval(y.e3, x.e3));
      const topBottom = [];
      const seenKey = new Set();
      for (const item of allBottom) {
        const k = `${item.e3.category}:${item.e3.tieBreak.slice(0, 2).join(',')}`;
        if (!seenKey.has(k) || topBottom.length < 25) {
          seenKey.add(k);
          topBottom.push(item);
        }
        if (topBottom.length >= 45) break;
      }

      let best = null;
      let bestScore = -Infinity;

      for (const { c3, e3 } of topBottom) {
        const used3 = new Set(c3.map(c => c.id));
        const rem8 = cards.filter(c => !used3.has(c.id));
        const mids = comb5(rem8);
        for (const c2 of mids) {
          const e2 = this.evaluateFive(c2);
          if (this.compareEval(e3, e2) < 0) continue;
          const used2 = new Set(c2.map(c => c.id));
          const c1 = rem8.filter(c => !used2.has(c.id));
          const e1 = this.evaluateThree(c1);
          if (this.compareEval(e2, e1) < 0) continue;

          // Weighted heuristic favoring strong valid 3-chi balance + bonuses
          const bonus =
            (this.chiWinPoints(1, e1) - 1) * 180 +
            (this.chiWinPoints(2, e2) - 1) * 180 +
            (this.chiWinPoints(3, e3) - 1) * 150;
          const totalScore = scoreEval(e3, 1.0) + scoreEval(e2, 1.25) + scoreEval(e1, 1.45) + bonus;
          if (totalScore > bestScore) {
            bestScore = totalScore;
            best = { chi1: c1, chi2: c2, chi3: c3 };
          }
        }
      }

      if (best) return best;
      // Fallback: sorted descending
      const sorted = cards.slice().sort((a, b) => b.rank - a.rank);
      return {
        chi3: sorted.slice(0, 5),
        chi2: sorted.slice(5, 10),
        chi1: sorted.slice(10, 13)
      };
    }
  };

  // =========================================================================
  // 4. TIẾN LÊN MIỀN NAM (Official Southern Vietnamese Climbing Rules)
  // Card order: 3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2 (Heo)
  // Suit order: ♠ Bích (0) < ♣ Chuồn (1) < ♦ Rô (2) < ♥ Cơ (3)
  // =========================================================================
  const TienLenRules = {
    tlRank(rank) {
      // Map 3..14 -> 3..14, and 2 -> 15 (highest!)
      return rank === 2 ? 15 : rank;
    },

    cardValue(card) {
      return this.tlRank(card.rank) * 10 + SUIT_RANK_TL_MB[card.suit];
    },

    sortHand(cards) {
      return cards.slice().sort((a, b) => this.cardValue(a) - this.cardValue(b));
    },

    identifyCombo(cards) {
      if (!cards || cards.length === 0) return null;
      const sorted = this.sortHand(cards);
      const n = sorted.length;
      const tlRanks = sorted.map(c => this.tlRank(c.rank));
      const highCard = sorted[n - 1];
      const highVal = this.cardValue(highCard);

      // Single (Rác)
      if (n === 1) {
        return { type: 'SINGLE', len: 1, highVal, highRank: tlRanks[0], label: `Rác ${cardLabel(highCard)}`, cards: sorted };
      }

      // Pair (Đôi)
      if (n === 2 && tlRanks[0] === tlRanks[1]) {
        return { type: 'PAIR', len: 2, highVal, highRank: tlRanks[0], label: `Đôi ${RANK_LABEL[highCard.rank]}`, cards: sorted };
      }

      // Triple (Sám cô)
      if (n === 3 && tlRanks[0] === tlRanks[2]) {
        return { type: 'TRIPLE', len: 3, highVal, highRank: tlRanks[0], label: `Sám ${RANK_LABEL[highCard.rank]}`, cards: sorted };
      }

      // Four of a Kind (Tứ quý)
      if (n === 4 && tlRanks[0] === tlRanks[3]) {
        return { type: 'FOUR_KIND', len: 4, highVal, highRank: tlRanks[0], label: `Tứ Quý ${RANK_LABEL[highCard.rank]}`, cards: sorted };
      }

      // Straight (Sảnh: >=3 cards, consecutive ranks, NO 2 allowed)
      if (n >= 3 && !tlRanks.includes(15)) {
        let isStraight = true;
        for (let i = 1; i < n; i++) {
          if (tlRanks[i] !== tlRanks[i - 1] + 1) {
            isStraight = false;
            break;
          }
        }
        if (isStraight) {
          return {
            type: 'STRAIGHT',
            len: n,
            highVal,
            highRank: tlRanks[n - 1],
            label: `Sảnh ${n} lá (${RANK_LABEL[sorted[0].rank]}→${RANK_LABEL[highCard.rank]})`,
            cards: sorted
          };
        }
      }

      // Consecutive Pairs (Đôi thông: 6, 8, or 10 cards, NO 2 allowed)
      if (n >= 6 && n % 2 === 0 && !tlRanks.includes(15)) {
        const pairCount = n / 2;
        let isDoubleSeq = true;
        for (let i = 0; i < pairCount; i++) {
          if (tlRanks[i * 2] !== tlRanks[i * 2 + 1]) {
            isDoubleSeq = false;
            break;
          }
          if (i > 0 && tlRanks[i * 2] !== tlRanks[(i - 1) * 2] + 1) {
            isDoubleSeq = false;
            break;
          }
        }
        if (isDoubleSeq) {
          return {
            type: 'DOUBLE_SEQ',
            pairCount,
            len: n,
            highVal,
            highRank: tlRanks[n - 1],
            label: `${pairCount} Đôi Thông`,
            cards: sorted
          };
        }
      }

      return null;
    },

    canBeat(playCombo, tableCombo) {
      if (!playCombo) return false;
      if (!tableCombo) return true;

      // Standard same-type comparison
      if (playCombo.type === tableCombo.type) {
        if (playCombo.type === 'STRAIGHT' || playCombo.type === 'DOUBLE_SEQ') {
          if (playCombo.len !== tableCombo.len) return false;
        }
        return playCombo.highVal > tableCombo.highVal;
      }

      // Official Chặt Hàng (Cutting) Rules:
      const isSingle2 = tableCombo.type === 'SINGLE' && tableCombo.highRank === 15;
      const isPair2 = tableCombo.type === 'PAIR' && tableCombo.highRank === 15;
      const is3DoubleSeq = tableCombo.type === 'DOUBLE_SEQ' && tableCombo.pairCount === 3;
      const isFourKind = tableCombo.type === 'FOUR_KIND';

      // 3 Đôi Thông beats Single 2
      if (playCombo.type === 'DOUBLE_SEQ' && playCombo.pairCount === 3) {
        if (isSingle2) return true;
      }

      // Tứ Quý beats Single 2, Pair of 2s, or 3 Đôi Thông
      if (playCombo.type === 'FOUR_KIND') {
        if (isSingle2 || isPair2 || is3DoubleSeq) return true;
      }

      // 4 Đôi Thông beats Single 2, Pair of 2s, 3 Đôi Thông, or Tứ Quý
      if (playCombo.type === 'DOUBLE_SEQ' && playCombo.pairCount >= 4) {
        if (isSingle2 || isPair2 || is3DoubleSeq || isFourKind) return true;
      }

      return false;
    },

    // Check if a play is a "Chặt Heo / Chặt Hàng" (triggers immediate bonus payout)
    isCutPlay(playCombo, tableCombo) {
      if (!playCombo || !tableCombo) return null;
      if (!this.canBeat(playCombo, tableCombo)) return null;
      if (tableCombo.type === 'SINGLE' && tableCombo.highRank === 15) {
        const isRed2 = SUIT_RED[tableCombo.cards[0].suit];
        return { label: 'Chặt Heo!', mult: isRed2 ? 6 : 3 };
      }
      if (tableCombo.type === 'PAIR' && tableCombo.highRank === 15) {
        const redCount = tableCombo.cards.filter(c => SUIT_RED[c.suit]).length;
        return { label: 'Chặt Đôi Heo!', mult: redCount * 6 + (2 - redCount) * 3 };
      }
      if (tableCombo.type === 'DOUBLE_SEQ' && tableCombo.pairCount === 3) {
        return { label: 'Chặt 3 Đôi Thông!', mult: 6 };
      }
      if (tableCombo.type === 'FOUR_KIND') {
        return { label: 'Chặt Tứ Quý!', mult: 8 };
      }
      return null;
    },

    // Ăn Trắng (Instant Win on 13 cards)
    checkInstantWin(cards13) {
      if (!cards13 || cards13.length !== 13) return null;
      const sorted = this.sortHand(cards13);
      const ranks = sorted.map(c => this.tlRank(c.rank));
      const counts = {};
      for (const r of ranks) counts[r] = (counts[r] || 0) + 1;

      // 1. Tứ Quý 2
      if (counts[15] === 4) return { type: 'TU_QUY_2', label: 'Tứ Quý 2 (Ăn Trắng)', mult: 26 };

      // 2. Sảnh Rồng (3..A, 12 consecutive ranks)
      let hasDragon = true;
      for (let r = 3; r <= 14; r++) {
        if (!counts[r]) { hasDragon = false; break; }
      }
      if (hasDragon) return { type: 'SANH_RONG', label: 'Sảnh Rồng (Ăn Trắng)', mult: 26 };

      // 3. 5 Đôi Thông
      const pairRanks = Object.keys(counts).map(Number).filter(r => r < 15 && counts[r] >= 2).sort((a, b) => a - b);
      let streak = 1, maxStreak = 1;
      for (let i = 1; i < pairRanks.length; i++) {
        if (pairRanks[i] === pairRanks[i - 1] + 1) {
          streak++;
          maxStreak = Math.max(maxStreak, streak);
        } else {
          streak = 1;
        }
      }
      if (maxStreak >= 5) return { type: 'NAM_DOI_THONG', label: '5 Đôi Thông (Ăn Trắng)', mult: 26 };

      // 4. 6 Đôi
      const totalPairs = Object.values(counts).reduce((a, c) => a + Math.floor(c / 2), 0);
      if (totalPairs >= 6) return { type: 'SAU_DOI', label: '6 Đôi (Ăn Trắng)', mult: 26 };

      return null;
    },

    // Calculate end-of-hand penalties (Thối 2, Thối Hàng, Cóng)
    calculatePenalties(hand) {
      let mult = hand.length; // 1x per remaining card
      const notes = [];
      const isCong = hand.length === 13;
      if (isCong) {
        mult *= 2;
        notes.push('Cóng (x2)');
      }

      // Thối 2
      const twos = hand.filter(c => c.rank === 2);
      for (const t of twos) {
        const p = SUIT_RED[t.suit] ? 6 : 3;
        mult += p;
        notes.push(`Thối ${cardLabel(t)} (+${p}x)`);
      }

      // Thối Tứ Quý
      const byRank = {};
      hand.forEach(c => { byRank[c.rank] = (byRank[c.rank] || 0) + 1; });
      for (const [r, cnt] of Object.entries(byRank)) {
        if (cnt === 4 && Number(r) !== 2) {
          mult += 6;
          notes.push(`Thối Tứ Quý ${RANK_LABEL[r]} (+6x)`);
        }
      }
      return { mult, isCong, notes };
    },

    // Find all valid plays for AI or Hint button
    findValidPlays(hand, tableCombo, mustInclude3S) {
      const sorted = this.sortHand(hand);
      const candidates = [];

      const byRank = {};
      for (const c of sorted) {
        const r = this.tlRank(c.rank);
        if (!byRank[r]) byRank[r] = [];
        byRank[r].push(c);
      }

      // Singles
      for (const c of sorted) {
        candidates.push(this.identifyCombo([c]));
      }
      // Pairs, Triples, Four-of-a-kind
      for (const r of Object.keys(byRank).map(Number).sort((a, b) => a - b)) {
        const grp = byRank[r];
        if (grp.length >= 2) {
          // Include lowest pair and highest pair
          candidates.push(this.identifyCombo([grp[0], grp[1]]));
          if (grp.length > 2) candidates.push(this.identifyCombo([grp[grp.length - 2], grp[grp.length - 1]]));
        }
        if (grp.length >= 3) {
          candidates.push(this.identifyCombo([grp[0], grp[1], grp[2]]));
          if (grp.length === 4) candidates.push(this.identifyCombo([grp[1], grp[2], grp[3]]));
        }
        if (grp.length === 4) {
          candidates.push(this.identifyCombo(grp.slice(0, 4)));
        }
      }
      // Straights (3..12)
      const availRanks = Object.keys(byRank).map(Number).filter(r => r < 15).sort((a, b) => a - b);
      for (let i = 0; i < availRanks.length; i++) {
        let seq = [availRanks[i]];
        for (let j = i + 1; j < availRanks.length; j++) {
          if (availRanks[j] === seq[seq.length - 1] + 1) {
            seq.push(availRanks[j]);
            if (seq.length >= 3) {
              // Build lowest-suit version & highest-top-card version
              const lowCards = seq.map(r => byRank[r][0]);
              candidates.push(this.identifyCombo(lowCards));
              const topGrp = byRank[seq[seq.length - 1]];
              if (topGrp.length > 1) {
                const hiCards = [...lowCards.slice(0, -1), topGrp[topGrp.length - 1]];
                candidates.push(this.identifyCombo(hiCards));
              }
            }
          } else break;
        }
      }
      // Consecutive Pairs (3 or 4 đôi thông)
      const pairRanks = availRanks.filter(r => byRank[r].length >= 2);
      for (let i = 0; i < pairRanks.length; i++) {
        let seq = [pairRanks[i]];
        for (let j = i + 1; j < pairRanks.length; j++) {
          if (pairRanks[j] === seq[seq.length - 1] + 1) {
            seq.push(pairRanks[j]);
            if (seq.length === 3 || seq.length === 4) {
              const cards = seq.flatMap(r => byRank[r].slice(0, 2));
              candidates.push(this.identifyCombo(cards));
            }
          } else break;
        }
      }

      // Filter by tableCombo & mustInclude3S
      const seen = new Set();
      return candidates.filter(combo => {
        if (!combo) return false;
        if (mustInclude3S && !combo.cards.some(c => c.rank === 3 && c.suit === 'S')) return false;
        if (!this.canBeat(combo, tableCombo)) return false;
        const key = combo.cards.map(c => c.id).join('-');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
  };

  // =========================================================================
  // 5. TIẾN LÊN MIỀN BẮC (Official Northern Vietnamese Rules — Đồng Chất / Đồng Màu)
  // - Single: Must match EXACT SUIT (except 2 beats any single; 2♠<2♣<2♦<2♥)
  // - Pair: Must be SAME COLOR (both Red ♥♦ or both Black ♠♣); beats same color only (except Đôi 2)
  // - Triple: Must match EXACT SAME 3 SUITS (missing same 4th suit)
  // - Straight (3+, no 2): Must be ALL SAME SUIT (Đồng chất); beats same length + same suit
  // - Tứ Quý: Beats single 2, Pair of 2s, or smaller Tứ Quý
  // =========================================================================
  const TienLenBacRules = {
    tlRank(rank) { return rank === 2 ? 15 : rank; },
    cardValue(card) { return this.tlRank(card.rank) * 10 + SUIT_RANK_TL_MB[card.suit]; },
    sortHand(cards) { return cards.slice().sort((a, b) => this.cardValue(a) - this.cardValue(b)); },

    identifyCombo(cards) {
      if (!cards || !cards.length) return null;
      const sorted = this.sortHand(cards);
      const n = sorted.length;
      const tlRanks = sorted.map(c => this.tlRank(c.rank));
      const highCard = sorted[n - 1];
      const highVal = this.cardValue(highCard);

      // Single
      if (n === 1) {
        return {
          type: 'SINGLE', len: 1, highVal, highRank: tlRanks[0],
          suit: highCard.suit,
          label: `Rác ${cardLabel(highCard)}`, cards: sorted
        };
      }

      // Pair: Official TLMB requires SAME COLOR (both Red or both Black)
      if (n === 2 && tlRanks[0] === tlRanks[1]) {
        const c0 = SUIT_RED[sorted[0].suit], c1 = SUIT_RED[sorted[1].suit];
        if (c0 !== c1) return null; // Different colors not a valid TLMB pair!
        const color = c0 ? 'RED' : 'BLACK';
        return {
          type: 'PAIR', len: 2, highVal, highRank: tlRanks[0],
          color,
          label: `Đôi ${RANK_LABEL[highCard.rank]} ${c0 ? 'Đỏ' : 'Đen'}`, cards: sorted
        };
      }

      // Triple: 3 same rank (track suit signature for exact-suit matching)
      if (n === 3 && tlRanks[0] === tlRanks[2]) {
        const suitMask = sorted.map(c => c.suit).sort().join('');
        return {
          type: 'TRIPLE', len: 3, highVal, highRank: tlRanks[0],
          suitMask,
          label: `Sám ${RANK_LABEL[highCard.rank]}`, cards: sorted
        };
      }

      // Four of a Kind (Tứ Quý)
      if (n === 4 && tlRanks[0] === tlRanks[3]) {
        return {
          type: 'FOUR_KIND', len: 4, highVal, highRank: tlRanks[0],
          label: `Tứ Quý ${RANK_LABEL[highCard.rank]}`, cards: sorted
        };
      }

      // Straight (3+, NO 2, MUST BE SAME SUIT - Đồng chất!)
      if (n >= 3 && !tlRanks.includes(15)) {
        const suit = sorted[0].suit;
        if (!sorted.every(c => c.suit === suit)) return null;
        let ok = true;
        for (let i = 1; i < n; i++) {
          if (tlRanks[i] !== tlRanks[i - 1] + 1) { ok = false; break; }
        }
        if (ok) {
          return {
            type: 'STRAIGHT', len: n, highVal, highRank: tlRanks[n - 1],
            suit,
            label: `Sảnh ${n} lá ${SUIT_SYMBOL[suit]} (${RANK_LABEL[sorted[0].rank]}→${RANK_LABEL[highCard.rank]})`,
            cards: sorted
          };
        }
      }

      return null;
    },

    canBeat(playCombo, tableCombo) {
      if (!playCombo) return false;
      if (!tableCombo) return true;

      const isSingle2 = tableCombo.type === 'SINGLE' && tableCombo.highRank === 15;
      const isPair2 = tableCombo.type === 'PAIR' && tableCombo.highRank === 15;

      // Tứ Quý cuts single 2, Pair of 2s, or smaller Tứ Quý
      if (playCombo.type === 'FOUR_KIND') {
        if (isSingle2 || isPair2) return true;
        if (tableCombo.type === 'FOUR_KIND') return playCombo.highRank > tableCombo.highRank;
        return false;
      }

      if (playCombo.type !== tableCombo.type) return false;

      if (playCombo.type === 'SINGLE') {
        // 2 beats any non-2 regardless of suit; higher 2 beats lower 2 by suit
        if (playCombo.highRank === 15) {
          return tableCombo.highRank < 15 || playCombo.highVal > tableCombo.highVal;
        }
        // Normal single MUST match exact suit and be higher rank
        return playCombo.suit === tableCombo.suit && playCombo.highRank > tableCombo.highRank;
      }

      if (playCombo.type === 'PAIR') {
        // Đôi 2 beats any non-2 pair regardless of color; Đôi 2 Đỏ > Đôi 2 Đen
        if (playCombo.highRank === 15) {
          return tableCombo.highRank < 15 || playCombo.highVal > tableCombo.highVal;
        }
        // Normal pair MUST match exact color (Đỏ vs Đỏ, Đen vs Đen)
        return playCombo.color === tableCombo.color && playCombo.highRank > tableCombo.highRank;
      }

      if (playCombo.type === 'TRIPLE') {
        return playCombo.suitMask === tableCombo.suitMask && playCombo.highRank > tableCombo.highRank;
      }

      if (playCombo.type === 'STRAIGHT') {
        return playCombo.len === tableCombo.len && playCombo.suit === tableCombo.suit && playCombo.highRank > tableCombo.highRank;
      }

      return false;
    },

    isCutPlay(playCombo, tableCombo) {
      if (!playCombo || !tableCombo || !this.canBeat(playCombo, tableCombo)) return null;
      if (playCombo.type === 'FOUR_KIND' && tableCombo.type === 'SINGLE' && tableCombo.highRank === 15) {
        return { label: 'Chặt Heo!', mult: SUIT_RED[tableCombo.cards[0].suit] ? 6 : 3 };
      }
      if (playCombo.type === 'FOUR_KIND' && tableCombo.type === 'PAIR' && tableCombo.highRank === 15) {
        return { label: 'Chặt Đôi Heo!', mult: 10 };
      }
      return null;
    },

    calculatePenalties(hand) {
      return TienLenRules.calculatePenalties(hand);
    },

    isForbiddenLastTwo(combo, hand) {
      if (!combo || !hand || !hand.length) return false;
      return combo.cards.length === hand.length && combo.cards.some(c => c.rank === 2);
    },

    findValidPlays(hand, tableCombo, mustInclude3S) {
      const sorted = this.sortHand(hand);
      const candidates = [];
      const byRank = {};
      const bySuit = { S: [], C: [], D: [], H: [] };
      for (const c of sorted) {
        const r = this.tlRank(c.rank);
        if (!byRank[r]) byRank[r] = [];
        byRank[r].push(c);
        bySuit[c.suit].push(c);
      }

      // Singles
      for (const c of sorted) candidates.push(this.identifyCombo([c]));

      // Same-color pairs, triples, four-of-a-kind
      for (const r of Object.keys(byRank).map(Number).sort((a, b) => a - b)) {
        const grp = byRank[r];
        const reds = grp.filter(c => SUIT_RED[c.suit]);
        const blacks = grp.filter(c => !SUIT_RED[c.suit]);
        if (reds.length === 2) candidates.push(this.identifyCombo(reds));
        if (blacks.length === 2) candidates.push(this.identifyCombo(blacks));
        if (grp.length === 3) candidates.push(this.identifyCombo(grp));
        if (grp.length === 4) {
          candidates.push(this.identifyCombo(grp));
          // All 4 possible 3-card triples (for exact suitMask match)
          for (let omit = 0; omit < 4; omit++) {
            candidates.push(this.identifyCombo(grp.filter((_, idx) => idx !== omit)));
          }
        }
      }

      // Same-suit straights (3..12, no 2)
      for (const s of SUITS) {
        const sCards = bySuit[s].filter(c => c.rank !== 2).sort((a, b) => this.tlRank(a.rank) - this.tlRank(b.rank));
        for (let i = 0; i < sCards.length; i++) {
          let seq = [sCards[i]];
          for (let j = i + 1; j < sCards.length; j++) {
            if (this.tlRank(sCards[j].rank) === this.tlRank(seq[seq.length - 1].rank) + 1) {
              seq.push(sCards[j]);
              if (seq.length >= 3) candidates.push(this.identifyCombo(seq.slice()));
            } else break;
          }
        }
      }

      const seen = new Set();
      return candidates.filter(combo => {
        if (!combo) return false;
        if (this.isForbiddenLastTwo(combo, hand)) return false;
        if (mustInclude3S && !combo.cards.some(c => c.rank === 3 && c.suit === 'S')) return false;
        if (!this.canBeat(combo, tableCombo)) return false;
        const key = combo.cards.map(c => c.id).join('-');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
  };

  // =========================================================================
  // 6. SÂM LỐC (Official 10-Card Northern Vietnamese Rules, 2–5 Players)
  // - NO suit comparison (strictly higher rank required!)
  // - Straight (3+): A-2-3 is lowest straight (high=3), Q-K-A is highest (high=14); K-A-2 invalid
  // - Tứ Quý beats single 2 or smaller Tứ Quý
  // - Ăn Trắng (10 cards): Sảnh Rồng 10 lá, Tứ Quý 2, Đồng Hoa (10 cùng màu), 3 Sám Cô, 5 Đôi
  // - Báo Sâm: Declare uninterrupted win (+20x per opp, or -20x * opps if blocked)
  // =========================================================================
  const SamLocRules = {
    samRank(rank) { return rank === 2 ? 15 : rank; },
    sortHand(cards) {
      return cards.slice().sort((a, b) => (this.samRank(a.rank) - this.samRank(b.rank)) || (SUIT_RANK_TL_MB[a.suit] - SUIT_RANK_TL_MB[b.suit]));
    },

    identifyCombo(cards) {
      if (!cards || !cards.length) return null;
      const sorted = this.sortHand(cards);
      const n = sorted.length;
      const sr = sorted.map(c => this.samRank(c.rank));
      const highRank = sr[n - 1];

      if (n === 1) return { type: 'SINGLE', len: 1, highRank, label: `Rác ${RANK_LABEL[sorted[0].rank]}`, cards: sorted };
      if (n === 2 && sr[0] === sr[1]) return { type: 'PAIR', len: 2, highRank, label: `Đôi ${RANK_LABEL[sorted[0].rank]}`, cards: sorted };
      if (n === 3 && sr[0] === sr[2]) return { type: 'TRIPLE', len: 3, highRank, label: `Sám ${RANK_LABEL[sorted[0].rank]}`, cards: sorted };
      if (n === 4 && sr[0] === sr[3]) return { type: 'FOUR_KIND', len: 4, highRank, label: `Tứ Quý ${RANK_LABEL[sorted[0].rank]}`, cards: sorted };

      // Straight (3..10): supports A-2-3-... (rank A=1, 2=2, 3=3...) and normal 3..A
      if (n >= 3) {
        const rawRanks = cards.map(c => c.rank);
        if (new Set(rawRanks).size !== n) return null;

        // Check normal straight without 2 (3..A)
        if (!rawRanks.includes(2)) {
          const asc = rawRanks.slice().sort((a, b) => a - b);
          let ok = true;
          for (let i = 1; i < n; i++) if (asc[i] !== asc[i - 1] + 1) { ok = false; break; }
          if (ok) {
            const ord = cards.slice().sort((a, b) => a.rank - b.rank);
            return {
              type: 'STRAIGHT', len: n, highRank: asc[n - 1],
              label: `Sảnh ${n} lá (${RANK_LABEL[ord[0].rank]}→${RANK_LABEL[ord[n - 1].rank]})`,
              cards: ord
            };
          }
        } else {
          // Straight containing 2: map A->1, 2->2, 3->3... (must start at A or 2, cannot contain K with A-2)
          const lowMap = r => (r === 14 ? 1 : r);
          const asc = rawRanks.map(lowMap).sort((a, b) => a - b);
          let ok = true;
          for (let i = 1; i < n; i++) if (asc[i] !== asc[i - 1] + 1) { ok = false; break; }
          // Official Sâm Lốc: K-A-2 is NOT valid (asc max must be < 13)
          if (ok && asc[n - 1] <= 12) {
            const ord = cards.slice().sort((a, b) => lowMap(a.rank) - lowMap(b.rank));
            return {
              type: 'STRAIGHT', len: n, highRank: asc[n - 1],
              label: `Sảnh ${n} lá (${RANK_LABEL[ord[0].rank]}→${RANK_LABEL[ord[n - 1].rank]})`,
              cards: ord
            };
          }
        }
      }
      return null;
    },

    canBeat(playCombo, tableCombo) {
      if (!playCombo) return false;
      if (!tableCombo) return true;

      // Tứ Quý beats single 2 or smaller Tứ Quý
      if (playCombo.type === 'FOUR_KIND') {
        if (tableCombo.type === 'SINGLE' && tableCombo.highRank === 15) return true;
        if (tableCombo.type === 'FOUR_KIND') return playCombo.highRank > tableCombo.highRank;
        return false;
      }

      if (playCombo.type !== tableCombo.type) return false;
      if (playCombo.type === 'STRAIGHT' && playCombo.len !== tableCombo.len) return false;
      // Sâm Lốc: strictly higher rank ONLY (no suit tie-break!)
      return playCombo.highRank > tableCombo.highRank;
    },

    isCutPlay(playCombo, tableCombo) {
      if (!playCombo || !tableCombo || !this.canBeat(playCombo, tableCombo)) return null;
      if (playCombo.type === 'FOUR_KIND' && tableCombo.type === 'SINGLE' && tableCombo.highRank === 15) {
        return { label: 'Chặt Heo Sâm!', mult: 15 };
      }
      return null;
    },

    checkInstantWin(cards10) {
      if (!cards10 || cards10.length !== 10) return null;
      const counts = {};
      cards10.forEach(c => { counts[c.rank] = (counts[c.rank] || 0) + 1; });

      // 1. Sảnh Rồng 10 lá
      if (this.identifyCombo(cards10)?.type === 'STRAIGHT') {
        return { type: 'SANH_RONG', label: 'Sảnh Rồng 10 lá (Ăn Trắng)', mult: 20 };
      }
      // 2. Tứ Quý 2
      if (counts[2] === 4) {
        return { type: 'TU_QUY_2', label: 'Tứ Quý 2 (Ăn Trắng)', mult: 20 };
      }
      // 3. Đồng Hoa (10 lá cùng màu Đỏ hoặc Đen)
      if (cards10.every(c => SUIT_RED[c.suit]) || cards10.every(c => !SUIT_RED[c.suit])) {
        return { type: 'DONG_HOA', label: 'Đồng Hoa 10 lá (Ăn Trắng)', mult: 20 };
      }
      // 4. 3 Sám Cô
      const triples = Object.values(counts).filter(v => v >= 3).length;
      if (triples >= 3) {
        return { type: 'BA_SAM_CO', label: '3 Sám Cô (Ăn Trắng)', mult: 20 };
      }
      // 5. 5 Đôi
      const pairs = Object.values(counts).reduce((a, v) => a + Math.floor(v / 2), 0);
      if (pairs >= 5) {
        return { type: 'NAM_DOI', label: '5 Đôi (Ăn Trắng)', mult: 20 };
      }
      return null;
    },

    calculatePenalties(hand) {
      let mult = hand.length;
      const notes = [];
      if (hand.length === 10) {
        mult = 15;
        notes.push('Cóng (15 lá)');
      }
      const twos = hand.filter(c => c.rank === 2).length;
      if (twos > 0) {
        mult += twos * 5;
        notes.push(`Thối ${twos} cây 2 (+${twos * 5}x)`);
      }
      const byRank = {};
      hand.forEach(c => { byRank[c.rank] = (byRank[c.rank] || 0) + 1; });
      for (const [r, cnt] of Object.entries(byRank)) {
        if (cnt === 4 && Number(r) !== 2) {
          mult += 10;
          notes.push(`Thối Tứ Quý ${RANK_LABEL[r]} (+10x)`);
        }
      }
      return { mult, notes };
    },

    findValidPlays(hand, tableCombo) {
      const sorted = this.sortHand(hand);
      const candidates = [];
      const byRank = {};
      for (const c of sorted) {
        const r = this.samRank(c.rank);
        if (!byRank[r]) byRank[r] = [];
        byRank[r].push(c);
      }

      // Singles, Pairs, Triples, Four-of-a-kind (one representative per rank since suits don't matter)
      for (const r of Object.keys(byRank).map(Number).sort((a, b) => a - b)) {
        const grp = byRank[r];
        candidates.push(this.identifyCombo([grp[0]]));
        if (grp.length >= 2) candidates.push(this.identifyCombo(grp.slice(0, 2)));
        if (grp.length >= 3) candidates.push(this.identifyCombo(grp.slice(0, 3)));
        if (grp.length === 4) candidates.push(this.identifyCombo(grp.slice(0, 4)));
      }

      // Normal straights (3..A)
      const byRaw = {};
      for (const c of sorted) if (!byRaw[c.rank]) byRaw[c.rank] = c;
      const normalRanks = Object.keys(byRaw).map(Number).filter(r => r !== 2).sort((a, b) => a - b);
      for (let i = 0; i < normalRanks.length; i++) {
        let seq = [normalRanks[i]];
        for (let j = i + 1; j < normalRanks.length; j++) {
          if (normalRanks[j] === seq[seq.length - 1] + 1) {
            seq.push(normalRanks[j]);
            if (seq.length >= 3) candidates.push(this.identifyCombo(seq.map(r => byRaw[r])));
          } else break;
        }
      }
      // Low straights containing 2 (A-2-3... or 2-3-4...)
      if (byRaw[2]) {
        const lowSeq = [14, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        for (let i = 0; i <= 1; i++) {
          let seq = [];
          for (let j = i; j < lowSeq.length; j++) {
            if (byRaw[lowSeq[j]]) {
              seq.push(byRaw[lowSeq[j]]);
              if (seq.length >= 3 && seq.some(c => c.rank === 2)) {
                candidates.push(this.identifyCombo(seq.slice()));
              }
            } else break;
          }
        }
      }

      const seen = new Set();
      return candidates.filter(combo => {
        if (!combo || !this.canBeat(combo, tableCombo)) return false;
        const key = combo.cards.map(c => c.id).join('-');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
  };

  // =========================================================================
  // 7. CÁT TÊ 6 LÁ MIỀN NAM (Official 6-Card Southern Vietnamese Rules, 2–6P)
  // - 52-card deck, 6 cards per player, rank order: 2 < 3 < ... < K < A (14)
  // - Instant Wins (Thắng Trắng): Tứ Quý, 6 lá cùng chất, 6 lá nhỏ hơn 6
  // - Rounds 1–4: Win at least 1 trick to earn Tùng; 0 Tùng = Chết Tùng (out)
  // - Round 5: Chưng bài (Round 4 winner leads Chưng; survivors beat or fold)
  // - Round 6: Final card reveal (Round 5 winner leads; highest same suit wins)
  // =========================================================================
  const CatTeRules = {
    sortHand(cards) {
      return (cards || []).slice().sort((a, b) => (SUIT_RANK_TL_MB[a.suit] - SUIT_RANK_TL_MB[b.suit]) || (a.rank - b.rank));
    },

    canBeatTrick(card, highestCard) {
      if (!card) return false;
      if (!highestCard) return true;
      return card.suit === highestCard.suit && card.rank > highestCard.rank;
    },

    findBeatCards(hand, highestCard) {
      if (!hand || !hand.length) return [];
      if (!highestCard) return this.sortHand(hand);
      return hand
        .filter(c => c && this.canBeatTrick(c, highestCard))
        .sort((a, b) => a.rank - b.rank);
    },

    checkInstantWin(cards) {
      if (!cards || cards.length !== 6) return null;
      const byRank = {};
      cards.forEach(c => { byRank[c.rank] = (byRank[c.rank] || 0) + 1; });
      if (Object.values(byRank).some(v => v >= 4)) {
        return { label: 'Tứ Quý (Thắng Trắng)', mult: 3 };
      }
      if (cards.every(c => c.suit === cards[0].suit)) {
        return { label: '6 Lá Cùng Chất (Thắng Trắng)', mult: 3 };
      }
      if (cards.every(c => c.rank < 6)) {
        return { label: '6 Lá Nhỏ Hơn 6 (Thắng Trắng)', mult: 2 };
      }
      return null;
    }
  };

  return {
    SUITS,
    SUIT_SYMBOL,
    SUIT_NAME,
    SUIT_RED,
    RANK_LABEL,
    makeCard,
    createDeck52,
    createDeck36,
    shuffle,
    cardLabel,
    LiengRules,
    BaCayRules,
    MauBinhRules,
    TienLenRules,
    TienLenBacRules,
    SamLocRules,
    CatTeRules
  };
}));
