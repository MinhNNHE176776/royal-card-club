const assert = require('assert');
const R = require('./rules.js');
const c = (r, s) => R.makeCard(r, s);

// --- 1. LIÊNG TESTS ---
{
  const { LiengRules: L } = R;
  const sapA = [c(14,'S'), c(14,'H'), c(14,'D')];
  const sap2 = [c(2,'S'), c(2,'H'), c(2,'D')];
  const liengQKA = [c(12,'S'), c(13,'H'), c(14,'D')];
  const liengA23 = [c(14,'S'), c(2,'H'), c(3,'D')];
  const anh = [c(11,'S'), c(11,'H'), c(13,'D')];
  const pts9 = [c(9,'D'), c(10,'S'), c(13,'C')];
  const pts9low = [c(9,'S'), c(10,'C'), c(12,'S')];
  const bu0 = [c(10,'S'), c(10,'C'), c(10,'D')]; // Wait: 10-10-10 is Sáp 10!
  const realBu0 = [c(10,'S'), c(11,'C'), c(12,'D')]; // 10-J-Q is Liêng!
  const trueBu = [c(10,'S'), c(11,'C'), c(13,'D')]; // 10+J+K = 0 điểm

  assert(L.compareHands(sapA, sap2) > 0, 'Sáp A > Sáp 2');
  assert(L.compareHands(sap2, liengQKA) > 0, 'Sáp > Liêng');
  assert(L.compareHands(liengQKA, liengA23) > 0, 'Liêng QKA > Liêng A23');
  assert(L.compareHands(liengA23, anh) > 0, 'Liêng > Ảnh');
  assert(L.compareHands(anh, pts9) > 0, 'Ảnh > 9 điểm');
  assert(L.compareHands(pts9, pts9low) > 0, '9đ K > 9đ J');
  assert.strictEqual(L.evaluateHand(bu0).category, 3, '10-10-10 is Sáp 10');
  assert.strictEqual(L.evaluateHand(realBu0).category, 2, '10-J-Q is Liêng');
  assert.strictEqual(L.evaluateHand(trueBu).points, 0, '10-J-K is 0 điểm');
  console.log('✓ Liêng rules verified');
}

// --- 2. 3 CÂY TESTS ---
{
  const { BaCayRules: B } = R;
  assert.strictEqual(R.createDeck36().length, 36, '3 Cây deck has 36 cards');
  const tenAD = [c(14,'D'), c(4,'S'), c(5,'C')]; // 1+4+5=10, has A♦
  const ten9D = [c(9,'D'), c(9,'S'), c(2,'C')];  // 20 -> 10, highest ♦ is 9♦
  const nineH = [c(9,'H'), c(5,'S'), c(5,'C')];  // 19 -> 9
  const oneS = [c(2,'S'), c(4,'S'), c(5,'S')];   // 11 -> 1

  assert.strictEqual(B.evaluateHand(tenAD).points, 10);
  assert.strictEqual(B.evaluateHand(ten9D).points, 10);
  assert(B.compareHands(tenAD, ten9D) > 0, '10đ A♦ beats 10đ 9♦');
  assert(B.compareHands(ten9D, nineH) > 0, '10đ > 9đ');
  assert(B.compareHands(nineH, oneS) > 0, '9đ > 1đ');
  console.log('✓ 3 Cây rules verified');
}

// --- 3. MẬU BINH TESTS ---
{
  const { MauBinhRules: M } = R;
  const sanhThuong = [c(10,'S'), c(11,'H'), c(12,'D'), c(13,'C'), c(14,'S')];
  const sanhNhi = [c(14,'S'), c(2,'H'), c(3,'D'), c(4,'C'), c(5,'S')];
  const sanhK = [c(9,'S'), c(10,'H'), c(11,'D'), c(12,'C'), c(13,'S')];
  assert(M.compareEval(M.evaluateFive(sanhThuong), M.evaluateFive(sanhNhi)) > 0, '10-A > A-5');
  assert(M.compareEval(M.evaluateFive(sanhNhi), M.evaluateFive(sanhK)) > 0, 'A-5 > 9-K (VN Mậu Binh)');

  // Auto arrange 10 random hands and verify none are Binh Lủng
  for (let i = 0; i < 10; i++) {
    const deck = R.shuffle(R.createDeck52());
    const h = deck.slice(0, 13);
    const arr = M.autoArrange(h);
    const val = M.validateArrangement(arr.chi1, arr.chi2, arr.chi3);
    assert(val.isValid, `Auto-arranged hand #${i} must be valid`);
  }
  console.log('✓ Mậu Binh rules & auto-arranger verified');
}

// --- 4. TIẾN LÊN MIỀN NAM TESTS ---
{
  const { TienLenRules: T } = R;
  const single2H = T.identifyCombo([c(2,'H')]);
  const single2S = T.identifyCombo([c(2,'S')]);
  const pair2 = T.identifyCombo([c(2,'S'), c(2,'H')]);
  const dt3 = T.identifyCombo([c(3,'S'),c(3,'H'),c(4,'S'),c(4,'H'),c(5,'S'),c(5,'H')]);
  const dt4 = T.identifyCombo([c(3,'S'),c(3,'H'),c(4,'S'),c(4,'H'),c(5,'S'),c(5,'H'),c(6,'S'),c(6,'H')]);
  const tuQuy = T.identifyCombo([c(7,'S'),c(7,'C'),c(7,'D'),c(7,'H')]);
  const sanhWith2 = T.identifyCombo([c(14,'S'), c(2,'H'), c(3,'D')]);

  assert.strictEqual(sanhWith2, null, '2 cannot be in a straight');
  assert(T.canBeat(single2H, single2S), '2♥ > 2♠');
  assert(T.canBeat(dt3, single2H), '3 đôi thông chặt 2♥');
  assert(!T.canBeat(dt3, pair2), '3 đôi thông cannot beat đôi 2');
  assert(T.canBeat(tuQuy, pair2), 'Tứ quý chặt đôi 2');
  assert(T.canBeat(tuQuy, dt3), 'Tứ quý chặt 3 đôi thông');
  assert(T.canBeat(dt4, tuQuy), '4 đôi thông chặt Tứ quý');
  console.log('✓ Tiến Lên Miền Nam rules verified');
}

// --- 5. TIẾN LÊN MIỀN BẮC TESTS ---
{
  const { TienLenBacRules: B } = R;
  // Single: exact suit required, except 2 beats any single
  assert(!B.canBeat(B.identifyCombo([c(5,'H')]), B.identifyCombo([c(4,'S')])), 'TLMB: 5♥ cannot beat 4♠ (different suit)');
  assert(B.canBeat(B.identifyCombo([c(5,'S')]), B.identifyCombo([c(4,'S')])), 'TLMB: 5♠ beats 4♠ (same suit)');
  assert(B.canBeat(B.identifyCombo([c(2,'S')]), B.identifyCombo([c(14,'H')])), 'TLMB: 2♠ beats A♥');
  // Pair: must be same color
  assert.strictEqual(B.identifyCombo([c(5,'H'), c(5,'S')]), null, 'TLMB: 5♥5♠ mixed color is invalid pair');
  const pair5R = B.identifyCombo([c(5,'H'), c(5,'D')]);
  const pair6B = B.identifyCombo([c(6,'S'), c(6,'C')]);
  const pair6R = B.identifyCombo([c(6,'H'), c(6,'D')]);
  assert(!B.canBeat(pair6B, pair5R), 'TLMB: Đôi 6 Đen cannot beat Đôi 5 Đỏ');
  assert(B.canBeat(pair6R, pair5R), 'TLMB: Đôi 6 Đỏ beats Đôi 5 Đỏ');
  // Straight: must be same suit (đồng chất)
  assert.strictEqual(B.identifyCombo([c(3,'S'), c(4,'H'), c(5,'S')]), null, 'TLMB: mixed-suit straight invalid');
  const stS = B.identifyCombo([c(3,'S'), c(4,'S'), c(5,'S')]);
  const stH = B.identifyCombo([c(4,'H'), c(5,'H'), c(6,'H')]);
  const stS2 = B.identifyCombo([c(4,'S'), c(5,'S'), c(6,'S')]);
  assert(!B.canBeat(stH, stS), 'TLMB: Sảnh Cơ cannot beat Sảnh Bích');
  assert(B.canBeat(stS2, stS), 'TLMB: Sảnh Bích 4-5-6 beats Sảnh Bích 3-4-5');
  console.log('✓ Tiến Lên Miền Bắc rules verified');
}

// --- 6. SÂM LỐC TESTS ---
{
  const { SamLocRules: S } = R;
  // No suit comparison: 4♥ cannot beat 4♠; 5♠ beats 4♥
  assert(!S.canBeat(S.identifyCombo([c(4,'H')]), S.identifyCombo([c(4,'S')])), 'Sâm: 4♥ cannot beat 4♠ (no suit rank)');
  assert(S.canBeat(S.identifyCombo([c(5,'S')]), S.identifyCombo([c(4,'H')])), 'Sâm: 5♠ beats 4♥');
  // Straight A-2-3 valid, K-A-2 invalid
  const sA23 = S.identifyCombo([c(14,'S'), c(2,'H'), c(3,'D')]);
  const s234 = S.identifyCombo([c(2,'S'), c(3,'H'), c(4,'D')]);
  const sKA2 = S.identifyCombo([c(13,'S'), c(14,'H'), c(2,'D')]);
  assert(sA23 && sA23.type === 'STRAIGHT', 'Sâm: A-2-3 is valid straight');
  assert(S.canBeat(s234, sA23), 'Sâm: 2-3-4 beats A-2-3');
  assert.strictEqual(sKA2, null, 'Sâm: K-A-2 is NOT valid straight');
  // Tứ quý beats 2
  const tq = S.identifyCombo([c(7,'S'), c(7,'C'), c(7,'D'), c(7,'H')]);
  assert(S.canBeat(tq, S.identifyCombo([c(2,'H')])), 'Sâm: Tứ quý chặt 2');
  console.log('✓ Sâm Lốc rules verified');
}
