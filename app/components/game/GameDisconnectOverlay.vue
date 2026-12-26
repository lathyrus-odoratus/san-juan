<script setup lang="ts">
// Covers the table while the socket is down, so no action can be chosen until the game is current again.
const emit = defineEmits<{
  reconnect: []
  leave: []
}>()
</script>

<template>
  <div class="disconnect-overlay" role="presentation">
    <section
      class="disconnect-overlay__panel" role="alertdialog" aria-modal="true"
      aria-labelledby="disconnect-title" aria-describedby="disconnect-description">
      <span class="disconnect-overlay__spinner" aria-hidden="true" />
      <h2 id="disconnect-title">
        連線中斷
      </h2>
      <p id="disconnect-description">
        正在嘗試重新連線，請稍候…
      </p>
      <div class="disconnect-overlay__actions">
        <button type="button" @click="emit('reconnect')">
          手動重連
        </button>
        <button type="button" @click="emit('leave')">
          返回大廳
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.disconnect-overlay {
  position: fixed;
  inset: 0;
  z-index: 45;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 70%);
}

.disconnect-overlay__panel {
  display: grid;
  justify-items: center;
  gap: 12px;
  width: min(90vw, 360px);
  border-radius: 8px;
  padding: 24px;
  background: #fffaf0;
  color: #17201b;
  text-align: center;
}

.disconnect-overlay__panel h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
}

.disconnect-overlay__panel p {
  margin: 0;
}

.disconnect-overlay__spinner {
  width: 32px;
  height: 32px;
  border: 3px solid #d8c9a8;
  border-top-color: #8b4d2c;
  border-radius: 50%;
  animation: disconnect-spin 1s linear infinite;
}

.disconnect-overlay__actions {
  display: flex;
  gap: 12px;
}

.disconnect-overlay__actions button {
  border: 1px solid #8b4d2c;
  border-radius: 6px;
  padding: 6px 14px;
  background: #fff;
  color: #8b4d2c;
  font-weight: 700;
}

.disconnect-overlay__actions button:hover {
  background: #f4e7d3;
}

@keyframes disconnect-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .disconnect-overlay__spinner {
    animation: none;
  }
}
</style>
