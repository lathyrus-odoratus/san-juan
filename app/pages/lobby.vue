<script setup lang="ts">
import { useRoom } from '../composables/useRoom';
import { useVisiblePolling } from '../composables/useVisiblePolling'
import type { RoomVisibility } from '~~/types/room'
import { getJoinRoomErrorMessage, getRoomEntryPath, normalizeRoomCode } from '~~/app/utils/roomCode'
const { player } = useAuth()

const { rooms, myRooms, fetchRooms, fetchMyRooms, createRoom, joinRoom } = useRoom();

// 取得房間列表
await useAsyncData('lobby-rooms', () => fetchRooms())
// 取得自己所在的房間（含私人房間），讓離開的玩家可以回去
await useAsyncData('lobby-my-rooms', () => fetchMyRooms())

// 每 5 秒更新列表；分頁在背景時暫停
const LOBBY_REFRESH_INTERVAL_MS = 5000
useVisiblePolling(() => Promise.allSettled([fetchRooms(), fetchMyRooms()]), LOBBY_REFRESH_INTERVAL_MS)

//按鈕狀態
const disabledButton = ref(false);
const roomCodeInput = ref('')
const joinError = ref('')

async function handleCreateRoom(visibility:RoomVisibility) {
  try {
    if(disabledButton.value) return;
    disabledButton.value = true;
    const room = await createRoom(visibility)
    // 建立成功後跳轉至房間等待室
    await navigateTo(`/room/${room.roomId}`)
  } catch (error) {
    console.error('建立房間失敗：', error);
    disabledButton.value = false;
  }
}

async function handleJoinRoom(code:string) {
  try {
    if(disabledButton.value) return;
    disabledButton.value = true;
    joinError.value = ''
    const room = await joinRoom(code);
    await navigateTo(getRoomEntryPath(room))
  } catch (error) {
    console.error('加入房間失敗：', error);
    joinError.value = getJoinRoomErrorMessage(error)
    disabledButton.value = false;
  }
}

async function handleJoinByCode() {
  const code = normalizeRoomCode(roomCodeInput.value)
  if (!code) {
    joinError.value = '請輸入房間碼'
    return
  }

  await handleJoinRoom(code)
}

async function handleReturnRoom(roomId: string) {
  try {
    if(disabledButton.value) return;
    disabledButton.value = true;

    await navigateTo(`/room/${roomId}`)
  } catch (error) {
    console.error('回到房間失敗：', error);
    disabledButton.value = false;
  }
}

async function handleReturnGame(gameId:string | null){
  try {
    if(disabledButton.value) return;
    disabledButton.value = true;

    await navigateTo(`/game/${gameId}`)
  } catch (error) {
    console.error('返回遊戲失敗：', error);
    disabledButton.value = false;
  }
}
</script>

<template>
  <main class="py-6">
    <h1>Lobby</h1>
    <form class="flex gap-2 items-center" @submit.prevent="handleJoinByCode">
      <label for="room-code-input">房間碼</label>
      <input id="room-code-input" v-model="roomCodeInput" placeholder="輸入房間碼" autocomplete="off">
      <button type="submit" class="btn" :disabled="disabledButton">用房間碼加入</button>
    </form>
    <p v-if="joinError" role="alert">{{ joinError }}</p>
    <template v-if="myRooms.length > 0">
      <h2>我的房間</h2>
      <ul>
        <li v-for="room in myRooms" :key="room.roomId" class="flex gap-2 items-center">
          <span>房間代碼：{{ room.roomCode }}</span>
          <span>{{ room.visibility === 'private' ? '私人' : '公開' }}</span>
          <span>狀態：{{ room.status }}</span>
          <button v-if="room.status === 'playing' && room.gameId" class="btn" :disabled="disabledButton" @click="handleReturnGame(room.gameId)">返回遊戲</button>
          <button v-else class="btn" :disabled="disabledButton" @click="handleReturnRoom(room.roomId)">回到房間</button>
        </li>
      </ul>
    </template>
    <h2>公開房間列表</h2>
    <ul v-if="rooms.length > 0">
      <li v-for="room in rooms" :key="room.roomId" class="flex gap-2 items-center">
        <span>房間代碼：{{ room.roomCode }}</span>
        <span> ({{ room.players.length }}/{{ room.maxPlayers }}) </span>
        <span>狀態：{{ room.status }}</span>
        <template v-if="room.status === 'waiting' && room.players.length < 4">
          <button class="btn" @click="handleJoinRoom(room.roomCode)">加入房間</button>

        </template>
        <template v-else-if="room.status === 'playing' && room.players.map(player=>player.playerId).includes(player?.playerId || '')">
          <button class="btn" @click="handleReturnGame(room.gameId)">返回遊戲</button>

        </template>
      </li>
    </ul>
    <p v-else>目前沒有公開房間</p>
    <button class="btn" :disabled=disabledButton @click="handleCreateRoom('private')">建立私人房間</button>
    <button class="btn" :disabled=disabledButton @click="handleCreateRoom('public')">建立公開房間</button>
  </main>
</template>

<style scoped>
.btn:disabled {
  background-color: #cbd5e1;
}

.dark .btn:disabled {
  background-color: #0f172a;
}
</style>
