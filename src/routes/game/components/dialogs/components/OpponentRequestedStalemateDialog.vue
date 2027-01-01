<template>
  <BaseDialog
    id="opponent-requested-stalemate-dialog"
    v-model="show"
    :title="t('game.dialogs.opponentRequestedStalemateDialog.title')"
    minimizable
  >
    <template #body>
      <p>{{ t('game.dialogs.opponentRequestedStalemateDialog.opponentHasRequested') }} </p>
      <div class="d-flex justify-center">
        <v-icon
          class="mr-8"
          size="80px"
          icon="mdi-offer"
          aria-hidden="true"
        />
        <v-icon
          size="80px"
          icon="mdi-help-circle"
          aria-hidden="true"
        />
      </div>
    </template>

    <template #actions>
      <v-btn
        variant="outlined"
        color="base-dark"
        class="mr-4"
        :disabled="loadingAccept"
        :loading="loadingReject"
        data-cy="reject-stalemate"
        aria-label="Reject Request"
        @click="rejectStalemate"
      >
        {{ t('game.dialogs.opponentRequestedStalemateDialog.reject') }}
      </v-btn>
      <v-btn
        color="error"
        variant="flat"
        data-cy="accept-stalemate"
        :loading="loadingAccept"
        :disabled="loadingReject"
        aria-label="Accept Stalemate"
        @click="acceptStalemate"
      >
        {{ t('game.dialogs.opponentRequestedStalemateDialog.accept') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import BaseDialog from '@/components/BaseDialog.vue';

const props = defineProps<{
  modelValue?: boolean;
}>();

const { t } = useI18n();
const gameStore = useGameStore();

const loadingAccept = ref(false);
const loadingReject = ref(false);
const show = computed({
  get: () => props.modelValue,
  set: () => {
    // do nothing - parent controls whether dialog is open
  },
});

async function acceptStalemate() {
  loadingAccept.value = true;
  try {
    await gameStore.acceptStalemate();
  } finally {
    loadingAccept.value = false;
    show.value = false;
  }
}

async function rejectStalemate() {
  loadingReject.value = true;
  try {
    await gameStore.rejectStalemate();
  } finally {
    loadingReject.value = false;
    show.value = false;
  }
}
</script>
