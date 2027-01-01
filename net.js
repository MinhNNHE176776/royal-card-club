/**
 * ROYAL CLUB — PeerJS WebRTC P2P Public Room Manager (Auto Host-or-Guest)
 * Fixed public rooms per game: lieng-1, lieng-2, bacay-1, bacay-2, maubinh-1, maubinh-2, tienlen-1, tienlen-2.
 * First player to enter a room becomes Host; subsequent players automatically connect as Guests!
 */
(function (root) {
  'use strict';

  const PEER_PREFIX = 'royalclub-pub-v1-';
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  const Net = {
    mode: 'offline', // 'offline' | 'host' | 'guest'
    roomKey: null,   // e.g. 'maubinh-1'
    mySeatId: 0,
    peer: null,
    hostConn: null,
    guestConns: new Map(), // peerId -> { conn, seatId, name }
    statusText: 'Sảnh Chờ',
    callbacks: {},

    isAvailable() {
      return typeof window.Peer === 'function';
    },

    init(cbs) {
      this.callbacks = cbs || {};
    },

    getInviteUrl() {
      if (!this.roomKey) return window.location.href;
      const u = new URL(window.location.href);
      u.searchParams.set('room', this.roomKey);
      return u.toString();
    },

    getRoomKeyFromUrl() {
      try {
        const u = new URL(window.location.href);
        const r = u.searchParams.get('room');
        if (!r) return null;
        const clean = r.trim().toLowerCase();
        if (/^(lieng|bacay|maubinh|tienlen|tienlenbac|samloc)-[12]$/.test(clean)) return clean;
        return null;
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
      this.roomKey = null;
      this.mySeatId = 0;
      this.statusText = 'Sảnh Chờ';
      if (!silent && this.callbacks.onStatusChange) this.callbacks.onStatusChange();
    },

    /**
     * Enter a fixed public room (e.g. 'maubinh-1'):
     * 1. Try claiming the deterministic Peer ID (PEER_PREFIX + roomKey).
     * 2. If open -> we are the Host of this room!
     * 3. If 'unavailable-id' -> a Host already exists -> seamlessly join as Guest!
     */
    enterPublicRoom(roomKey, playerName) {
      const cleanName = (playerName || 'Người chơi').trim().slice(0, 16) || 'Người chơi';
      this.disconnect(true);
      this.roomKey = roomKey;

      if (!this.isAvailable()) {
        // Offline / CSP fallback: run locally as Host
        this.mode = 'offline';
        this.mySeatId = 0;
        this.statusText = `Phòng ${roomKey} (Offline)`;
        if (this.callbacks.onHostReady) this.callbacks.onHostReady(roomKey, cleanName, false);
        if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
        return;
      }

      this.statusText = `Đang vào phòng...`;
      if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();

      const targetPeerId = PEER_PREFIX + roomKey;
      const peer = new window.Peer(targetPeerId, {
        debug: 1,
        config: { iceServers: ICE_SERVERS }
      });
      this.peer = peer;
      let fellBackToGuest = false;

      peer.on('open', () => {
        this.mode = 'host';
        this.mySeatId = 0;
        this.statusText = `Host • ${roomKey}`;
        if (this.callbacks.onHostReady) this.callbacks.onHostReady(roomKey, cleanName, true);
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
        if (err && err.type === 'unavailable-id' && !fellBackToGuest) {
          // Room already has a Host -> join as Guest!
          fellBackToGuest = true;
          try { peer.destroy(); } catch (_) {}
          this.peer = null;
          this._joinAsGuest(roomKey, cleanName);
          return;
        }
        if (this.callbacks.onError) {
          this.callbacks.onError(`Lỗi kết nối phòng (${err ? err.type || err.message : 'mạng'}).`);
        }
        this.disconnect();
      });
    },

    _joinAsGuest(roomKey, playerName) {
      this.mode = 'guest';
      this.roomKey = roomKey;
      this.statusText = `Đang kết nối vào phòng...`;
      if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();

      const peer = new window.Peer(undefined, {
        debug: 1,
        config: { iceServers: ICE_SERVERS }
      });
      this.peer = peer;

      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + roomKey, { reliable: true });
        this.hostConn = conn;

        const timeout = setTimeout(() => {
          if (!conn.open) {
            if (this.callbacks.onError) this.callbacks.onError('Không kết nối được tới chủ phòng. Hãy thử vào lại!');
            this.disconnect();
            if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
          }
        }, 10000);

        conn.on('open', () => {
          clearTimeout(timeout);
          conn.send({ type: 'JOIN', name: playerName });
        });

        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'REJECT') {
            if (this.callbacks.onError) this.callbacks.onError(msg.reason || 'Phòng đã đầy!');
            this.disconnect();
            if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
            return;
          }
          if (msg.type === 'WELCOME') {
            this.mySeatId = msg.seatId;
            this.statusText = `Ghế ${msg.seatId + 1} • ${roomKey}`;
            if (this.callbacks.onGuestJoined) this.callbacks.onGuestJoined(msg.seatId, roomKey);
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
            if (this.callbacks.onError) this.callbacks.onError('Chủ phòng đã rời bàn. Bạn đã quay về Sảnh Chờ.');
            this.disconnect();
            if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
          }
        });

        conn.on('error', () => {
          if (this.mode === 'guest') {
            if (this.callbacks.onError) this.callbacks.onError('Mất kết nối tới chủ phòng.');
            this.disconnect();
            if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
          }
        });
      });

      peer.on('error', (err) => {
        if (this.callbacks.onError) this.callbacks.onError(`Lỗi vào phòng: ${err ? err.type || err.message : ''}`);
        this.disconnect();
        if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
      });
    },

    _handleHostReceive(conn, msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'JOIN') {
        if (!this.callbacks.onHostAssignSeat) return;
        const seatId = this.callbacks.onHostAssignSeat(conn.peer, msg.name);
        if (seatId === null || seatId === undefined) {
          conn.send({ type: 'REJECT', reason: 'Phòng này đã đủ người chơi!' });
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
