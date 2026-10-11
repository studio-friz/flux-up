/* ==========================================================================
   FLUX UP - SUPABASE REALTIME MULTIPLAYER SERVICE (STRICT ROOM DELETER)
   ========================================================================== */

import { supabase } from './supabaseClient.js';

class RealtimeMultiplayerService {
  constructor() {
    this.activeChannel = null;
    this.currentRoom = null;
    this.isHost = false;
    this.currentHostId = null;

    // Clean up room if window/tab is closed
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        if (this.currentRoom?.id) {
          this.deleteRoomSync(this.currentRoom.id, this.currentHostId);
        }
      });
    }
  }

  generateRoomCode() {
    return Math.floor(10000 + Math.random() * 90000).toString();
  }

  /**
   * Purge all stale/dead waiting rooms older than 2 minutes
   */
  async cleanupStaleRooms() {
    try {
      const twoMinsAgo = new Date(Date.now() - 120000).toISOString();
      await supabase
        .from('rooms')
        .delete()
        .eq('status', 'WAITING')
        .lt('updated_at', twoMinsAgo);
    } catch (e) {}
  }

  /**
   * Quick Matchmaking: Clean dead rooms, find active waiting room, or create new one
   */
  async findOrCreateQuickRoom(userProfile) {
    const userHostId = userProfile.email || userProfile.name || 'user_' + Date.now();
    this.currentHostId = userHostId;

    try {
      // 1. First, purge any old rooms hosted by this user or older than 15s
      await supabase.from('rooms').delete().eq('host_id', userHostId);
      await this.cleanupStaleRooms();

      const twoMinsAgo = new Date(Date.now() - 120000).toISOString();

      // 2. Check for a fresh waiting room created by another player in last 2 minutes
      const { data: waitingRooms, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('status', 'WAITING')
        .neq('host_id', userHostId)
        .gte('updated_at', twoMinsAgo)
        .order('created_at', { ascending: false })
        .limit(1);

      if (!error && waitingRooms && waitingRooms.length > 0) {
        const targetRoom = waitingRooms[0];
        const joined = await this.joinRoom(targetRoom.id, userProfile);
        if (joined) return joined;
      }

      // 3. If no fresh room waiting, create a new fresh room as Host
      const newRoomCode = 'QM_' + this.generateRoomCode();
      return await this.createRoom(newRoomCode, userProfile);
    } catch (e) {
      console.warn('Quick match exception:', e);
      return null;
    }
  }

  /**
   * Host creates a new fresh room
   */
  async createRoom(roomCode, hostProfile) {
    this.isHost = true;
    const roomId = roomCode.toUpperCase();
    const hostId = hostProfile.email || hostProfile.name || 'host_' + Date.now();
    this.currentHostId = hostId;

    try {
      // Ensure any previous room from this host or with this ID is deleted first
      await this.deleteRoom(roomId, hostId);

      const { error } = await supabase
        .from('rooms')
        .insert({
          id: roomId,
          host_id: hostId,
          host_name: hostProfile.name,
          host_avatar: hostProfile.avatar,
          status: 'WAITING',
          updated_at: new Date().toISOString()
        });

      if (error) console.warn('Create room DB notice:', error.message);

      this.currentRoom = {
        id: roomId,
        host: { name: hostProfile.name, avatar: hostProfile.avatar, id: hostId },
        guest: null,
        isHost: true
      };

      return this.currentRoom;
    } catch (e) {
      console.warn('Create room error:', e);
      return null;
    }
  }

  /**
   * Guest joins a room (verifies room is fresh & waiting)
   */
  async joinRoom(roomCode, guestProfile) {
    this.isHost = false;
    const roomId = roomCode.toUpperCase();
    const guestId = guestProfile.email || guestProfile.name || 'guest_' + Date.now();

    try {
      const { data: roomData, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('id', roomId)
        .single();

      if (error || !roomData || roomData.status !== 'WAITING') {
        console.warn('Room not valid or dead:', roomId);
        return null;
      }

      // Update room status to PLAYING
      const { error: updateError } = await supabase
        .from('rooms')
        .update({
          guest_id: guestId,
          guest_name: guestProfile.name,
          guest_avatar: guestProfile.avatar,
          status: 'PLAYING',
          updated_at: new Date().toISOString()
        })
        .eq('id', roomId);

      if (updateError) return null;

      this.currentRoom = {
        id: roomId,
        host: { name: roomData.host_name, avatar: roomData.host_avatar, id: roomData.host_id },
        guest: { name: guestProfile.name, avatar: guestProfile.avatar, id: guestId },
        isHost: false
      };

      return this.currentRoom;
    } catch (e) {
      console.warn('Join room error:', e);
      return null;
    }
  }

  /**
   * Subscribe to WebSockets Realtime Channel
   */
  connectRealtimeChannel(roomId, callbacks = {}) {
    this.leaveChannel(false);

    const channelName = `realtime_room_${roomId}`;
    this.activeChannel = supabase.channel(channelName, {
      config: { broadcast: { self: false } }
    });

    this.activeChannel
      .on('broadcast', { event: 'player_joined' }, (payload) => {
        if (callbacks.onOpponentJoined) callbacks.onOpponentJoined(payload.payload);
      })
      .on('broadcast', { event: 'rep_update' }, (payload) => {
        if (callbacks.onOpponentRep) callbacks.onOpponentRep(payload.payload.reps);
      })
      .on('broadcast', { event: 'surrender' }, (payload) => {
        if (callbacks.onOpponentSurrender) callbacks.onOpponentSurrender();
      })
      .on('broadcast', { event: 'heartbeat' }, (payload) => {
        if (callbacks.onOpponentHeartbeat) callbacks.onOpponentHeartbeat();
      })
      .on('broadcast', { event: 'start_match' }, (payload) => {
        if (callbacks.onMatchStart) callbacks.onMatchStart(payload.payload);
      })
      .subscribe((status) => {
        console.log(`📡 Supabase Realtime [${channelName}] status:`, status);
      });

    return this.activeChannel;
  }

  broadcastPlayerJoined(roomId, profile) {
    if (this.activeChannel) {
      this.activeChannel.send({
        type: 'broadcast',
        event: 'player_joined',
        payload: { name: profile.name, avatar: profile.avatar }
      });
    }
  }

  broadcastRep(reps) {
    if (this.activeChannel) {
      this.activeChannel.send({
        type: 'broadcast',
        event: 'rep_update',
        payload: { reps }
      });
    }
  }

  broadcastHeartbeat() {
    if (this.activeChannel) {
      this.activeChannel.send({
        type: 'broadcast',
        event: 'heartbeat',
        payload: { ts: Date.now() }
      });
    }
  }

  broadcastSurrender() {
    if (this.activeChannel) {
      this.activeChannel.send({
        type: 'broadcast',
        event: 'surrender',
        payload: {}
      });
    }
  }

  /**
   * Delete room from Supabase Cloud DB GUARANTEED BEFORE RESET
   */
  async deleteRoom(roomId, hostId) {
    const id = roomId || this.currentRoom?.id;
    const hId = hostId || this.currentHostId;

    try {
      if (id) {
        await supabase.from('rooms').delete().eq('id', id);
        console.log('🗑️ Deleted room by ID:', id);
      }
      if (hId) {
        await supabase.from('rooms').delete().eq('host_id', hId);
        console.log('🗑️ Deleted room by host_id:', hId);
      }
    } catch (e) {
      console.warn('Delete room exception:', e);
    }
  }

  /**
   * Synchronous beacon delete on tab close
   */
  deleteRoomSync(roomId, hostId) {
    const id = roomId || this.currentRoom?.id;
    if (!id) return;
    try {
      const url = `${supabase.supabaseUrl}/rest/v1/rooms?id=eq.${id}`;
      navigator.sendBeacon(url);
    } catch (e) {}
  }

  /**
   * Clean up WebSockets channel and delete room from DB
   */
  async leaveChannel(deleteFromDb = true) {
    const targetRoomId = this.currentRoom?.id;
    const targetHostId = this.currentHostId;

    if (this.activeChannel) {
      supabase.removeChannel(this.activeChannel);
      this.activeChannel = null;
    }

    if (deleteFromDb) {
      await this.deleteRoom(targetRoomId, targetHostId);
    }

    this.currentRoom = null;
  }
}

export const realtimeMultiplayer = new RealtimeMultiplayerService();
