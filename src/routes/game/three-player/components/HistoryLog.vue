<template>
  <div ref="logsContainer" class="history-logs">
    <p
      v-for="(log, index) in logs"
      :key="index"
      class="history-log"
      data-cy="history-log"
    >
      {{ log }}
    </p>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue';
import { useGameHistoryStore } from '@/stores/gameHistory';

// The game's log, newest last, kept scrolled to the latest entry
const gameHistoryStore = useGameHistoryStore();
const logs = computed(() => gameHistoryStore.log);
const logsContainer = useTemplateRef('logsContainer');

function scrollToLastLog() {
  if (logsContainer.value) {
    logsContainer.value.scrollTop = logsContainer.value.scrollHeight;
  }
}

watch(logs, () => nextTick(scrollToLastLog));
onMounted(scrollToLastLog);
</script>

<style lang="scss" scoped>
.history-logs {
  overflow: auto;
  overflow-wrap: anywhere;
  font-family: var(--font-body-serif);
  font-size: 13px;
  letter-spacing: 0.25px;
}

.history-log {
  line-height: 1.3;
  padding: 6px 0;
  border-bottom: 1px solid rgba(0, 0, 0, 0.12);
}
</style>
