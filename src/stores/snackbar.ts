import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

type SnackColor = 'error' | 'success' | 'base-light' | 'base-dark';

export const useSnackbarStore = defineStore('snackbar', () => {
  const showSnackbar = ref(false);
  const snackMessage = ref('');
  const snackColor = ref<SnackColor | ''>('');
  const snackTimeout = ref(0);

  function alert(message: string, color: SnackColor = 'error', timeout = 5000) {
    snackColor.value = color;
    snackMessage.value = message;
    snackTimeout.value = timeout;
    showSnackbar.value = true;
  }

  function clear() {
    showSnackbar.value = false;
    snackMessage.value = '';
  }

  const getShowSnackbar = computed(() => showSnackbar.value);

  const getSnackMessage = computed(() => snackMessage.value);

  const getSnackColor = computed(() => snackColor.value);

  const getSnackTimeout = computed(() => snackTimeout.value);

  return {
    alert,
    clear,
    getShowSnackbar,
    getSnackColor,
    getSnackTimeout,
    getSnackMessage,
  };
});
