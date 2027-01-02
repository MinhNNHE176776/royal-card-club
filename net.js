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
        } else if (this.mode === 'host') {
          const snapshot = this.callbacks.getHandoverSnapshot ? this.callbacks.getHandoverSnapshot() : null;
          this.guestConns.forEach(g => {
            try { if (g.conn && g.conn.open) g.conn.send({ type: 'HANDOVER', snapshot }); } catch (_) {}
          });
          if (this.peer) this.peer.destroy();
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

    _voluntaryDisconnect: false,
    _migrateTimer: null,
    _lastPlayerName: '',
    _lastHandover: null,

    _clearMigrateTimer() {
      if (this._migrateTimer) {
        clearTimeout(this._migrateTimer);
        this._migrateTimer = null;
      }
    },

    disconnect(silent = false, isMigration = false) {
      this._clearMigrateTimer();
      this._stopHeartbeat();
      if (!isMigration) {
        this._voluntaryDisconnect = true;
        this._lastHandover = null;
      }

      if (this.mode === 'host') {
        const snapshot = !isMigration && this.callbacks.getHandoverSnapshot
          ? this.callbacks.getHandoverSnapshot()
          : null;
        this.guestConns.forEach(g => {
          try { if (g.conn && g.conn.open) g.conn.send({ type: 'HANDOVER', snapshot }); } catch (_) {}
        });
      } else if (!isMigration) {
        this._sendLeaveBeacon();
      }

      const oldMode = this.mode;
      const oldHostConn = this.hostConn;
      const oldPeer = this.peer;
      const oldGuestConns = Array.from(this.guestConns.values());
      this.guestConns.clear();
      this.hostConn = null;
      this.peer = null;
      this.mode = 'offline';
      this.roomKey = null;
      if (!isMigration) this.mySeatId = 0;
      this.statusText = 'Sảnh Chờ';

      const destroyDelay = oldMode === 'host' ? 40 : 80;
      setTimeout(() => {
        oldGuestConns.forEach(g => { try { g.conn.close(); } catch (_) {} });
        try { if (oldHostConn) oldHostConn.close(); } catch (_) {}
        try { if (oldPeer) oldPeer.destroy(); } catch (_) {}
      }, destroyDelay);

      if (!silent && this.callbacks.onStatusChange) this.callbacks.onStatusChange();
    },

    kickSeat(seatId) {
      if (this.mode !== 'host') return;
      let targetPeer = null;
      this.guestConns.forEach((g, pid) => { if (g.seatId === seatId) targetPeer = pid; });
      if (targetPeer) {
        const g = this.guestConns.get(targetPeer);
        try { if (g && g.conn && g.conn.open) g.conn.send({ type: 'KICKED', reason: 'Bạn đã được mời ra khỏi bàn.' }); } catch (_) {}
        setTimeout(() => { try { g && g.conn && g.conn.close(); } catch (_) {} }, 60);
        this._handleGuestLeft(targetPeer);
      }
    },

    enterPublicRoom(roomKey, playerName, opts = {}) {
      const cleanName = (playerName || 'Người chơi').trim().slice(0, 16) || 'Người chơi';
      const isMigrating = !!opts.isMigrating;
      const attempt = opts.attempt || 0;
      const carryChips = typeof opts.carryChips === 'number' ? opts.carryChips : null;
      const preferredSeatId = typeof opts.preferredSeatId === 'number' ? opts.preferredSeatId : null;
      const handover = opts.handover || null;

      this.disconnect(true, isMigrating);
      this._voluntaryDisconnect = false;
      this.roomKey = roomKey;
      this._lastPlayerName = cleanName;

      if (!this.isAvailable()) {
        this.mode = 'offline';
        this.mySeatId = preferredSeatId !== null ? preferredSeatId : 0;
        this.statusText = `Phòng ${roomKey} (Offline)`;
        if (this.callbacks.onHostReady) this.callbacks.onHostReady(roomKey, cleanName, false, isMigrating, carryChips, handover, this.mySeatId);
        if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
        return;
      }

      this.statusText = `Online • ${roomKey}`;
      if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();

      const targetPeerId = PEER_PREFIX + roomKey;
      const peer = new window.Peer(targetPeerId, {
        debug: 1,
        config: { iceServers: ICE_SERVERS }
      });
      this.peer = peer;
      let fellBackToGuest = false;

      peer.on('open', () => {
        if (this.peer !== peer) return;
        this.mode = 'host';
        this.mySeatId = (isMigrating && preferredSeatId !== null) ? preferredSeatId : 0;
        this.statusText = `Online • ${roomKey}`;
        this._startHostHeartbeat();
        if (this.callbacks.onHostReady) {
          this.callbacks.onHostReady(roomKey, cleanName, true, isMigrating, carryChips, handover, this.mySeatId);
        }
        if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();
      });

      peer.on('connection', (conn) => {
        conn.on('open', () => {
          conn.on('data', (msg) => this._handleHostReceive(conn, msg));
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
        if (this.peer !== peer) return;
        if (err && err.type === 'unavailable-id' && !fellBackToGuest) {
          fellBackToGuest = true;
          try { peer.destroy(); } catch (_) {}
          this.peer = null;
          this._joinAsGuest(roomKey, cleanName, { isMigrating, attempt, carryChips, preferredSeatId, handover });
          return;
        }
        if (isMigrating && attempt < 5 && !this._voluntaryDisconnect) {
          try { peer.destroy(); } catch (_) {}
          this.peer = null;
          this._migrateTimer = setTimeout(() => {
            if (!this._voluntaryDisconnect) {
              this.enterPublicRoom(roomKey, cleanName, { isMigrating: true, attempt: attempt + 1, carryChips, preferredSeatId, handover });
            }
          }, 700);
          return;
        }
        if (this.callbacks.onError) {
          this.callbacks.onError(`Lỗi kết nối phòng (${err ? err.type || err.message : 'mạng'}).`);
        }
        this.disconnect();
      });
    },

    _triggerRoomMigration(roomKey, seatId, playerName, handover) {
      if (this._voluntaryDisconnect || !roomKey) return;
      const carryChips = this.callbacks.getLocalChips ? this.callbacks.getLocalChips() : null;
      const staggerMs = Math.max(160, ((Math.max(1, seatId) - 1) * 300) + 180);
      this.disconnect(true, true);
      this.roomKey = roomKey;
      this.mySeatId = seatId;
      this._migrateTimer = setTimeout(() => {
        if (!this._voluntaryDisconnect) {
          this.enterPublicRoom(roomKey, playerName, {
            isMigrating: true,
            attempt: 0,
            carryChips,
            preferredSeatId: seatId,
            handover
          });
        }
      }, staggerMs);
    },

    _joinAsGuest(roomKey, playerName, opts = {}) {
      const isMigrating = !!opts.isMigrating;
      const attempt = opts.attempt || 0;
      const carryChips = typeof opts.carryChips === 'number' ? opts.carryChips : null;
      const preferredSeatId = typeof opts.preferredSeatId === 'number' ? opts.preferredSeatId : null;
      const handover = opts.handover || null;

      this.mode = 'guest';
      this.roomKey = roomKey;
      if (preferredSeatId !== null) this.mySeatId = preferredSeatId;
      this.statusText = isMigrating ? `Online • ${roomKey}` : `Đang kết nối vào phòng...`;
      if (this.callbacks.onStatusChange) this.callbacks.onStatusChange();

      const peer = new window.Peer(undefined, {
        debug: 1,
        config: { iceServers: ICE_SERVERS }
      });
      this.peer = peer;
      let joined = false;
      let handledDrop = false;

      const handleDrop = (incomingSnapshot = null) => {
        if (handledDrop || this._voluntaryDisconnect || this.peer !== peer) return;
        handledDrop = true;
        const snap = incomingSnapshot || this._lastHandover || handover || null;
        if (joined) {
          this._triggerRoomMigration(roomKey, this.mySeatId, playerName, snap);
        } else if (isMigrating && attempt < 5) {
          this._migrateTimer = setTimeout(() => {
            if (!this._voluntaryDisconnect) {
              this.enterPublicRoom(roomKey, playerName, {
                isMigrating: true,
                attempt: attempt + 1,
                carryChips,
                preferredSeatId,
                handover: snap
              });
            }
          }, 650);
        } else {
          if (this.callbacks.onError) this.callbacks.onError('Không kết nối được tới phòng. Hãy thử vào lại!');
          this.disconnect();
          if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
        }
      };

      peer.on('open', () => {
        if (this.peer !== peer) return;
        const conn = peer.connect(PEER_PREFIX + codeSafe(roomKey), { reliable: true });
        this.hostConn = conn;

        const timeout = setTimeout(() => {
          if (!conn.open) {
            handleDrop();
          }
        }, isMigrating ? 3000 : 10000);

        conn.on('open', () => {
          clearTimeout(timeout);
          conn.send({ type: 'JOIN', name: playerName, chips: carryChips, preferredSeatId });
        });

        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'PING') {
            try { conn.send({ type: 'PONG', t: msg.t }); } catch (_) {}
            return;
          }
          if (msg.type === 'HANDOVER' || msg.type === 'HOST_LEAVING') {
            if (msg.snapshot) this._lastHandover = msg.snapshot;
            handleDrop(msg.snapshot || null);
            return;
          }
          if (msg.type === 'REJECT' || msg.type === 'KICKED') {
            this._voluntaryDisconnect = true;
            if (this.callbacks.onError) this.callbacks.onError(msg.reason || 'Đã rời khỏi phòng.');
            this.disconnect();
            if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
            return;
          }
          if (msg.type === 'WELCOME') {
            joined = true;
            this._lastHandover = null;
            this.mySeatId = msg.seatId;
            this.statusText = `Ghế ${msg.seatId + 1} • ${roomKey}`;
            if (this.callbacks.onGuestJoined) this.callbacks.onGuestJoined(msg.seatId, roomKey, isMigrating);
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
          clearTimeout(timeout);
          handleDrop();
        });

        conn.on('error', () => {
          clearTimeout(timeout);
          handleDrop();
        });
      });

      peer.on('error', (err) => {
        if (this.peer !== peer) return;
        if (isMigrating && attempt < 5 && !this._voluntaryDisconnect) {
          handleDrop();
          return;
        }
        if (this.callbacks.onError) this.callbacks.onError(`Lỗi vào phòng: ${err ? err.type || err.message : ''}`);
        this.disconnect();
        if (this.callbacks.onForceLobby) this.callbacks.onForceLobby();
      });
    },

    _probePeer: null,

    stopProbe() {
      if (this._probePeer) {
        try { this._probePeer.destroy(); } catch (_) {}
        this._probePeer = null;
      }
    },

    probeRooms(roomKeys, onResult) {
      this.stopProbe();
      if (!this.isAvailable() || !Array.isArray(roomKeys) || !roomKeys.length) return;
      const peer = new window.Peer(undefined, {
        debug: 0,
        config: { iceServers: ICE_SERVERS }
      });
      this._probePeer = peer;
      const settled = new Set();

      const finish = (rk, info) => {
        if (settled.has(rk) || this._probePeer !== peer) return;
        settled.add(rk);
        if (typeof onResult === 'function') onResult(rk, info);
        if (settled.size >= roomKeys.length) {
          setTimeout(() => {
            if (this._probePeer === peer) this.stopProbe();
          }, 120);
        }
      };

      peer.on('error', (err) => {
        if (this._probePeer !== peer) return;
        const msg = String(err && err.message ? err.message : '');
        roomKeys.forEach(rk => {
          if (msg.includes(PEER_PREFIX + codeSafe(rk))) {
            finish(rk, { count: 0, inProgress: false });
          }
        });
      });

      peer.on('open', () => {
        if (this._probePeer !== peer) return;
        roomKeys.forEach(rk => {
          const targetId = PEER_PREFIX + codeSafe(rk);
          let conn = null;
          const timer = setTimeout(() => {
            finish(rk, { count: 0, inProgress: false });
            try { if (conn) conn.close(); } catch (_) {}
          }, 2200);
          try {
            conn = peer.connect(targetId, { reliable: true });
            conn.on('open', () => {
              try { conn.send({ type: 'PROBE' }); } catch (_) {}
            });
            conn.on('data', (msg) => {
              if (msg && msg.type === 'PROBE_RES') {
                clearTimeout(timer);
                finish(rk, { count: Number(msg.count) || 0, inProgress: !!msg.inProgress });
                try { conn.close(); } catch (_) {}
              }
            });
            conn.on('error', () => {
              clearTimeout(timer);
              finish(rk, { count: 0, inProgress: false });
            });
          } catch (_) {
            clearTimeout(timer);
            finish(rk, { count: 0, inProgress: false });
          }
        });
      });
    },

    _handleHostReceive(conn, msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'PROBE') {
        const info = this.callbacks.getRoomProbeInfo ? this.callbacks.getRoomProbeInfo() : { count: 1, inProgress: false };
        try { conn.send({ type: 'PROBE_RES', count: info.count, inProgress: info.inProgress }); } catch (_) {}
        setTimeout(() => { try { conn.close(); } catch (_) {} }, 80);
        return;
      }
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
        const seatId = this.callbacks.onHostAssignSeat(conn.peer, msg.name, msg.chips, msg.preferredSeatId);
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
