/**
 * ROYAL CLUB — PeerJS WebRTC P2P Multiplayer Manager (Host-Authoritative Star Topology)
 * Zero backend required. Up to 6 players (1 Host + up to 5 Guests) via Room Code or Invite Link.
 */
(function (root) {
  'use strict';

  const PEER_PREFIX = 'royalclub-vn-';
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  const Net = {
    mode: 'offline', // 'offline' | 'host' | 'guest'
    roomCode: null,
    mySeatId: 0,
    peer: null,
    hostConn: null,
    guestConns: new Map(), // peerId -> { conn, seatId, name }
    statusText: 'Chế độ Offline (Chơi với AI)',
    callbacks: {},

    isAvailable() {
      return typeof window.Peer === 'function';
    },

    init(cbs) {
      this.callbacks = cbs || {};
    },

    getInviteUrl() {
      if (!this.roomCode) return window.location.href;
      const u = new URL(window.location.href);
      u.searchParams.set('room', this.roomCode);
      return u.toString();
    },

    getRoomCodeFromUrl() {
      try {
        const u = new URL(window.location.href);
        const r = u.searchParams.get('room');
        return r ? r.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : null;
      } catch (_) {
        return null;
      }
    },

    disconnect(silent = false) {
      try {
        this.guestConns.forEach(g => { try { g.conn.close(); } catch (_) {} });
        this.guestConns.clear();
        if (this.hostConn) { try { this.hostConn.close(); } catch (_) {} this.hostConn = null; }
        if (this.peer) { try { this.peer.destroy(); } catch (_) {} this.peer = null; }
      } catch (_) {}
      this.mode = 'offline';
      this.roomCode = null;
      this.mySeatId = 0;
      this.statusText = 'Chế độ Offline (Chơi với AI)';
      if (!silent && this.callbacks.onStatusChange) this.callbacks.onStatusChange();
    },

    createRoom(hostName) {
      if (!this.isAvailable()) {
        if (this.callbacks.onError) this.callbacks.onError('Chế độ Online cần mở trên link web thật (GitHub Pages) để tải PeerJS WebRTC.');
        return;
      }
      this.disconnect(true);
      const code = genCode();
      this.roomCode = code;
      this.mode = 'host';
      this.mySeatId = 0;
      this.statusText = `Đang tạo phòng ${code}...`;
      if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();

      const peer = new window.Peer(PEER_PREFIX + code, {
        debug: 1,
        config: { iceServers: ICE_SERVERS }
      });
      this.peer = peer;

      peer.on('open', () => {
        this.statusText = `Host Phòng #${code} (Đang mở)`;
        if (this.callbacks.onHostReady) this.callbacks.onHostReady(code, hostName);
        if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
      });

      peer.on('connection', (conn) => {
        conn.on('open', () => {
          conn.on('data', (msg) => this._handleHostReceive(conn, msg));
        });
        conn.on('close', () => this._handleGuestLeft(conn.peer));
        conn.on('error', () => this._handleGuestLeft(conn.peer));
      });

      peer.on('error', (err) => {
        const msg = err && err.type === 'unavailable-id'
          ? 'Mã phòng bị trùng, vui lòng bấm Tạo Phòng lại.'
          : `Lỗi kết nối P2P: ${err ? err.type || err.message : 'không xác định'}`;
        if (this.callbacks.onError) this.callbacks.onError(msg);
        this.disconnect();
      });
    },

    joinRoom(rawCode, playerName) {
      if (!this.isAvailable()) {
        if (this.callbacks.onError) this.callbacks.onError('Chế độ Online cần mở trên link web thật (GitHub Pages) để tải PeerJS WebRTC.');
        return;
      }
      const code = (rawCode || '').trim().toUpperCase().replace(/^RC-/, '').replace(/[^A-Z0-9]/g, '');
      if (!code || code.length < 4) {
        if (this.callbacks.onError) this.callbacks.onError('Vui lòng nhập mã phòng hợp lệ!');
        return;
      }

      this.disconnect(true);
      this.roomCode = code;
      this.mode = 'guest';
      this.statusText = `Đang kết nối phòng #${code}...`;
      if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();

      const peer = new window.Peer(undefined, {
        debug: 1,
        config: { iceServers: ICE_SERVERS }
      });
      this.peer = peer;

      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
        this.hostConn = conn;

        const timeout = setTimeout(() => {
          if (!conn.open) {
            if (this.callbacks.onError) this.callbacks.onError(`Không tìm thấy phòng #${code} hoặc Host đã đóng phòng.`);
            this.disconnect();
          }
        }, 10000);

        conn.on('open', () => {
          clearTimeout(timeout);
          this.statusText = `Đang vào phòng #${code}...`;
          conn.send({ type: 'JOIN', name: (playerName || 'Khách').trim().slice(0, 16) });
        });

        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'REJECT') {
            if (this.callbacks.onError) this.callbacks.onError(msg.reason || 'Phòng đã đầy (6/6 người).');
            this.disconnect();
            return;
          }
          if (msg.type === 'WELCOME') {
            this.mySeatId = msg.seatId;
            this.statusText = `Phòng #${code} • Ghế ${msg.seatId + 1}`;
            if (this.callbacks.onGuestJoined) this.callbacks.onGuestJoined(msg.seatId, code);
            if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
            return;
          }
          if (msg.type === 'STATE') {
            if (this.callbacks.onGuestState) this.callbacks.onGuestState(msg.payload);
            return;
          }
          if (msg.type === 'TOAST') {
            if (this.callbacks.onToast) this.callbacks.onToast(msg.text);
          }
        });

        conn.on('close', () => {
          if (this.mode === 'guest') {
            if (this.callbacks.onError) this.callbacks.onError('Host đã đóng phòng hoặc mất kết nối.');
            this.disconnect();
          }
        });

        conn.on('error', () => {
          if (this.mode === 'guest') {
            if (this.callbacks.onError) this.callbacks.onError('Mất kết nối tới Host.');
            this.disconnect();
          }
        });
      });

      peer.on('error', (err) => {
        if (this.callbacks.onError) this.callbacks.onError(`Không thể vào phòng #${code}: ${err ? err.type || err.message : ''}`);
        this.disconnect();
      });
    },

    _handleHostReceive(conn, msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'JOIN') {
        if (!this.callbacks.onHostAssignSeat) return;
        const seatId = this.callbacks.onHostAssignSeat(conn.peer, msg.name);
        if (seatId === null || seatId === undefined) {
          conn.send({ type: 'REJECT', reason: 'Phòng đã đủ 6/6 người chơi thật!' });
          setTimeout(() => { try { conn.close(); } catch (_) {} }, 300);
          return;
        }
        this.guestConns.set(conn.peer, { conn, seatId, name: msg.name });
        conn.send({ type: 'WELCOME', seatId });
        if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
        if (this.callbacks.onHostBroadcastNeeded) this.callbacks.onHostBroadcastNeeded();
        return;
      }

      const guest = this.guestConns.get(conn.peer);
      if (!guest) return;
      if (this.callbacks.onHostGuestAction) {
        this.callbacks.onHostGuestAction(guest.seatId, msg);
      }
    },

    _handleGuestLeft(peerId) {
      const guest = this.guestConns.get(peerId);
      if (!guest) return;
      this.guestConns.delete(peerId);
      if (this.callbacks.onHostGuestLeft) this.callbacks.onHostGuestLeft(guest.seatId, guest.name);
      if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
    },

    sendToHost(msg) {
      if (this.mode === 'guest' && this.hostConn && this.hostConn.open) {
        this.hostConn.send(msg);
      }
    },

    broadcastToast(text) {
      if (this.mode !== 'host') return;
      this.guestConns.forEach(({ conn }) => {
        if (conn.open) conn.send({ type: 'TOAST', text });
      });
    },

    broadcastPersonalized(buildPayloadForSeat) {
      if (this.mode !== 'host') return;
      this.guestConns.forEach(({ conn, seatId }) => {
        if (conn.open) {
          try {
            conn.send({ type: 'STATE', payload: buildPayloadForSeat(seatId) });
          } catch (_) {}
        }
      });
    }
  };

  root.CardNet = Net;
}(window));
