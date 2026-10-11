/* ==========================================================================
   FLUX UP - MULTIPLAYER ROOM CREATION & JOINING MODAL COMPONENT
   ========================================================================== */

import { getProfileData } from './ProfileModal.js';
import { realtimeMultiplayer } from '../services/realtimeMultiplayer.js';
import { audioService } from '../services/audioService.js';

export function renderRoomModal(container, onRoomReady) {
  const profile = getProfileData();

  const modalElem = document.createElement('div');
  modalElem.className = 'screen-view room-modal active';
  modalElem.id = 'roomModal';

  modalElem.innerHTML = `
    <div class="room-modal-card">
      <div class="room-modal-header">
        <h2>لعب جماعي حقيقي ⚔️</h2>
        <button class="close-btn" id="btnCloseRoom">✕</button>
      </div>

      <div class="room-options-grid">
        <!-- Option A: Create Private Room -->
        <div class="room-option-card" id="cardCreateRoom">
          <div class="room-card-icon">🏠</div>
          <h3>إنشاء غرفة جديدة</h3>
          <p>احصل على كود الغرفة وشاركه مع صديقك للدخول فوراً!</p>
          <button class="btn-primary" id="btnDoCreateRoom">إنشاء غرفة ➕</button>
        </div>

        <!-- Option B: Join Private Room with Code -->
        <div class="room-option-card" id="cardJoinRoom">
          <div class="room-card-icon">🔑</div>
          <h3>انضمام لغرفة بكود</h3>
          <p>أدخل كود الغرفة الذي أنشأه صديقك للانضمام والتحدي:</p>
          <div class="code-input-row">
            <input type="text" id="inputRoomCode" placeholder="كود الغرفة..." maxlength="8" />
            <button class="btn-secondary-glass" id="btnDoJoinRoom">انضمام 🚀</button>
          </div>
        </div>
      </div>

      <!-- Live Waiting State (hidden by default) -->
      <div id="roomWaitingState" style="display:none; flex-direction:column; align-items:center; justify-content:center; gap: 14px; padding: 20px 0; text-align:center;">
        <div class="auth-spinner"></div>
        <div style="font-size: 1.1rem; font-weight: 800; color: var(--accent-yellow);" id="waitingRoomTitle">جاري انتظار صديقك... ⌛</div>
        
        <div class="room-code-display-box" id="roomCodeDisplayBox">
          <span style="font-size:0.75rem; color: var(--text-muted);">كود الغرفة الخاص بك:</span>
          <span class="room-code-val" id="displayCodeVal">-----</span>
          <span style="font-size:0.68rem; color: var(--accent-green);">افتح الهاتف الثاني وأدخل هذا الكود للبدء فوراً!</span>
        </div>

        <button class="btn-cancel-search" id="btnCancelRoomWait" style="position:static; margin-top: 10px;">إلغاء الغرفة ✕</button>
      </div>
    </div>
  `;

  container.appendChild(modalElem);

  // Close Button
  document.getElementById('btnCloseRoom').addEventListener('click', () => {
    realtimeMultiplayer.leaveChannel();
    if (container.contains(modalElem)) container.removeChild(modalElem);
  });

  // Action A: Create Room
  document.getElementById('btnDoCreateRoom').addEventListener('click', async () => {
    const code = realtimeMultiplayer.generateRoomCode();
    
    // Hide selection cards, show waiting state
    document.querySelector('.room-options-grid').style.display = 'none';
    const waitingState = document.getElementById('roomWaitingState');
    waitingState.style.display = 'flex';
    document.getElementById('displayCodeVal').textContent = code;

    const roomInfo = await realtimeMultiplayer.createRoom(code, profile);

    // Connect Realtime Channel & listen for opponent joining
    realtimeMultiplayer.connectRealtimeChannel(code, {
      onOpponentJoined: (guestData) => {
        audioService.playWhistle();
        document.getElementById('waitingRoomTitle').textContent = `تم انضمام ${guestData.name}! 🥊`;
        setTimeout(() => {
          if (container.contains(modalElem)) container.removeChild(modalElem);
          const opponent = {
            id: 'real_' + Date.now(),
            name: guestData.name,
            rank: 'REAL PLAYER 🌐',
            avatar: guestData.avatar,
            isRealMultiplayer: true,
            roomId: code
          };
          if (onRoomReady) onRoomReady(opponent, true, code);
        }, 1000);
      }
    });

    // Also listen via DB changes just in case
    const dbPoll = setInterval(async () => {
      if (!document.getElementById('roomModal')) {
        clearInterval(dbPoll);
        return;
      }
      try {
        const { supabase } = await import('../services/supabaseClient.js');
        const { data: roomData } = await supabase
          .from('rooms')
          .select('*')
          .eq('id', code)
          .single();

        if (roomData && roomData.guest_name) {
          clearInterval(dbPoll);
          audioService.playWhistle();
          document.getElementById('waitingRoomTitle').textContent = `تم انضمام ${roomData.guest_name}! 🥊`;
          setTimeout(() => {
            if (container.contains(modalElem)) container.removeChild(modalElem);
            const opponent = {
              id: 'real_' + Date.now(),
              name: roomData.guest_name,
              rank: 'REAL PLAYER 🌐',
              avatar: roomData.guest_avatar || profile.avatar,
              isRealMultiplayer: true,
              roomId: code
            };
            if (onRoomReady) onRoomReady(opponent, true, code);
          }, 1000);
        }
      } catch (e) {}
    }, 1200);
  });

  // Action B: Join Room by Code
  document.getElementById('btnDoJoinRoom').addEventListener('click', async () => {
    const inputCode = document.getElementById('inputRoomCode').value.trim().toUpperCase();
    if (!inputCode) {
      alert('يرجى إدخال كود الغرفة!');
      return;
    }

    const btnJoin = document.getElementById('btnDoJoinRoom');
    btnJoin.textContent = '⏳ جاري الاتصال...';
    btnJoin.disabled = true;

    const roomInfo = await realtimeMultiplayer.joinRoom(inputCode, profile);

    if (roomInfo) {
      audioService.playWhistle();
      // Broadcast join event over channel
      realtimeMultiplayer.connectRealtimeChannel(inputCode);
      realtimeMultiplayer.broadcastPlayerJoined(inputCode, profile);

      setTimeout(() => {
        if (container.contains(modalElem)) container.removeChild(modalElem);
        const opponent = {
          id: 'real_' + Date.now(),
          name: roomInfo.host.name,
          rank: 'REAL PLAYER 🌐',
          avatar: roomInfo.host.avatar,
          isRealMultiplayer: true,
          roomId: inputCode
        };
        if (onRoomReady) onRoomReady(opponent, false, inputCode);
      }, 800);
    } else {
      alert('لم يتم العثور على الغرفة أو الكود غير صحيح!');
      btnJoin.textContent = 'انضمام 🚀';
      btnJoin.disabled = false;
    }
  });

  // Cancel Room Wait
  const cancelBtn = document.getElementById('btnCancelRoomWait');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      realtimeMultiplayer.leaveChannel();
      document.querySelector('.room-options-grid').style.display = 'grid';
      document.getElementById('roomWaitingState').style.display = 'none';
    });
  }
}
