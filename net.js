/**
 * ROYAL CLUB — PeerJS WebRTC P2P Public Room Manager (Auto Host-or-Guest)
 * Includes: Explicit LEAVE signal (on leave/tab close), 2.5s Heartbeat PING/PONG
 * with 6.5s dead-peer auto-cleanup, ICE state monitoring, and Host Kick support.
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
    roomKey: null,
    mySeatId: 0,
    peer: null,
    hostConn: null,
    guestConns: new Map(), // peerId -> { conn, seatId, name, lastSeen }
    hbTimer: null,
    statusText: 'Sảnh Chờ',
    callbacks: {},

    isAvailable() {
      return typeof window.Peer === 'function';
    },

    init(cbs) {
      this.callbacks = cbs || {};
      // Notify Host immediately when closing/reloading tab
      window.addEventListener('beforeunload', () => this._sendLeaveBeacon());
      window.addEventListener('pagehide', () => this._sendLeaveBeacon());
    },

    _sendLeaveBeacon() {
      try {
        if (this.mode === 'guest' && this.hostConn && this.hostConn.open) {
          this.hostConn.send({ type: 'LEAVE' });
        }
      } catch (_) {}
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
        if (/^(lieng|bacay|maubinh|tienlen|tienlenbac|samloc|catte)-[1-4]$/.test(clean)) return clean;
        return null;
      } catch (_) {
        return null;
      }
    },

    _stopHeartbeat() {
      if (this.hbTimer) {
        clearInterval(this.hbTimer);
        this.hbTimer = null;
      }
    },

    _startHostHeartbeat() {
      this._stopHeartbeat();
      this.hbTimer = setInterval(() => {
        if (this.mode !== 'host') return;
        const now = Date.now();
        const deadPeers = [];
        this.guestConns.forEach((g, peerId) => {
          if (!g.conn || !g.conn.open || (now - g.lastSeen > 6500)) {
            deadPeers.push(peerId);
          } else {
            try { g.conn.send({ type: 'PING', t: now }); } catch (_) { deadPeers.push(peerId); }
          }
        });
        deadPeers.forEach(pid => this._handleGuestLeft(pid));
      }, 2500);
    },

    disconnect(silent = false) {
      this._stopHeartbeat();
      this._sendLeaveBeacon();
      const oldHostConn = this.hostConn;
      const oldPeer = this.peer;
      this.guestConns.forEach(g => { try { g.conn.close(); } catch (_) {} });
      this.guestConns.clear();
      this.hostConn = null;
      this.peer = null;
      this.mode = 'offline';
      this.roomKey = null;
      this.mySeatId = 0;
      this.statusText = 'Sảnh Chờ';

      // Delay closing/destroying slightly (80ms) so LEAVE packet flushes cleanly over WebRTC!
      setTimeout(() => {
        try { if (oldHostConn) oldHostConn.close(); } catch (_) {}
        try { if (oldPeer) oldPeer.destroy(); } catch (_) {}
      }, 80);

      if (!silent && this.callbacks.onStatusChange) this.callbacks.onStatusChange();
    },

    kickSeat(seatId) {
      if (this.mode !== 'host') return;
      let targetPeer = null;
      this.guestConns.forEach((g, pid) => { if (g.seatId === seatId) targetPeer = pid; });
      if (targetPeer) {
        const g = this.guestConns.get(targetPeer);
        try { if (g && g.conn && g.conn.open) g.conn.send({ type: 'KICKED', reason: 'Chủ phòng đã mời bạn ra khỏi bàn.' }); } catch (_) {}
        setTimeout(() => { try { g && g.conn && g.conn.close(); } catch (_) {} }, 60);
        this._handleGuestLeft(targetPeer);
      }
    },

    enterPublicRoom(roomKey, playerName) {
      const cleanName = (playerName || 'Người chơi').trim().slice(0, 16) || 'Người chơi';
      this.disconnect(true);
      this.roomKey = roomKey;

      if (!this.isAvailable()) {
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
        this._startHostHeartbeat();
        if (this.callbacks.onHostReady) this.callbacks.onHostReady(roomKey, cleanName, true);
        if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
      });

      peer.on('connection', (conn) => {
        conn.on('open', () => {
          conn.on('data', (msg) => this._handleHostReceive(conn, msg));
          // Monitor underlying WebRTC ICE connection state for instant disconnect detection
          if (conn.peerConnection) {
            conn.peerConnection.addEventListener('iceconnectionstatechange', () => {
              const st = conn.peerConnection && conn.peerConnection.iceConnectionState;
              if (st === 'disconnected' || st === 'failed' || st === 'closed') {
                this._handleGuestLeft(conn.peer);
              }
            });
          }
        });
        conn.on('close', () => this._handleGuestLeft(conn.peer));
        conn.on('error', () => this._handleGuestLeft(conn.peer));
      });

      peer.on('error', (err) => {
        if (err && err.type === 'unavailable-id' && !fellBackToGuest) {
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
        const conn = peer.connect(PEER_PREFIX + codeSafe(roomKey), { reliable: true });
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
          if (msg.type === 'PING') {
            try { conn.send({ type: 'PONG', t: msg.t }); } catch (_) {}
            return;
          }
          if (msg.type === 'REJECT' || msg.type === 'KICKED') {
            if (this.callbacks.onError) this.callbacks.onError(msg.reason || 'Đã rời khỏi phòng.');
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
            return;
          }
          if (msg.type === 'EMOJI') {
            if (this.callbacks.onEmoji) this.callbacks.onEmoji(msg.seatId, msg.emoji);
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
      const existing = this.guestConns.get(conn.peer);
      if (existing) existing.lastSeen = Date.now();

      if (msg.type === 'PONG') return;
      if (msg.type === 'LEAVE') {
        this._handleGuestLeft(conn.peer);
        try { conn.close(); } catch (_) {}
        return;
      }

      if (msg.type === 'JOIN') {
        if (!this.callbacks.onHostAssignSeat) return;
        const seatId = this.callbacks.onHostAssignSeat(conn.peer, msg.name);
        if (seatId === null || seatId === undefined) {
          conn.send({ type: 'REJECT', reason: 'Phòng này đã đủ người chơi!' });
          setTimeout(() => { try { conn.close(); } catch (_) {} }, 300);
          return;
        }
        this.guestConns.set(conn.peer, { conn, seatId, name: msg.name, lastSeen: Date.now() });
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

    broadcastEmoji(seatId, emoji) {
      if (this.mode !== 'host') return;
      this.guestConns.forEach(({ conn }) => {
        if (conn.open) {
          try { conn.send({ type: 'EMOJI', seatId, emoji }); } catch (_) {}
        }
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

  function codeSafe(k) { return String(k || '').trim().toLowerCase(); }

  root.CardNet = Net;
}(window));
