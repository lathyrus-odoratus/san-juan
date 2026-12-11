<script setup lang="ts">
import { useRoom } from '../composables/useRoom';
import type { RoomVisibility } from '~~/types/room'

const { rooms, fetchRooms, createRoom, joinRoom } = useRoom();

// 取得房間列表
await useAsyncData('lobby-rooms', () => fetchRooms())

//按鈕狀態
const disabledButton = ref(false);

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
    const room = await joinRoom(code);
    await navigateTo(`/room/${room.roomId}`)
  } catch (error) {
    console.error('加入房間失敗：', error);
    disabledButton.value = false;
  }
}
</script>

<template>
  <main class="py-6">
    <h1>Lobby</h1>
    <h2>公開房間列表</h2>
    <ul v-if="rooms.length > 0">
      <li v-for="room in rooms" :key="room.roomId">
        <span>房間代碼：{{ room.roomCode }}</span>
        <span> ({{ room.players.length }}/{{ room.maxPlayers }}) </span>
        <span>狀態：{{ room.status }}</span>
        <button class="btn" @click="handleJoinRoom(room.roomCode)">加入房間</button>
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
