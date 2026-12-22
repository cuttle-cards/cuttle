<template>
  <BaseDialog
    id="forgot-username-dialog"
    v-model="isOpen"
    variant="dark"
    :max-width="500"
    :title="t('forgotUsername.title')"
  >
    <template #body>
      <!-- Which account -->
      <v-form
        v-if="!sent"
        id="forgot-username-form"
        v-model="isFormValid"
        @submit.prevent="sendReminder"
      >
        <p class="mb-4" data-cy="forgot-username-explanation">
          {{ t('forgotUsername.explanation') }}
        </p>
        <v-text-field
          v-model="email"
          :label="t('forgotUsername.emailLabel')"
          type="email"
          autocomplete="email"
          :disabled="loading"
          :rules="emailRules"
          :error-messages="errorMessage"
          data-cy="forgot-username-input"
          @update:model-value="errorMessage = ''"
        />
      </v-form>

      <!-- Sent. Says the same thing whether or not the address has an account -->
      <div v-else>
        <p class="mb-4" data-cy="forgot-username-sent">
          {{ t('forgotUsername.sent', { email: submittedEmail }) }}
        </p>
        <v-btn
          variant="text"
          color="base-light"
          class="px-0"
          data-cy="forgot-username-retry"
          @click="tryAnotherEmail"
        >
          {{ t('forgotUsername.tryAnotherEmail') }}
        </v-btn>
      </div>
    </template>

    <template #actions>
      <v-btn
        variant="text"
        color="base-dark"
        data-cy="forgot-username-cancel"
        @click="close"
      >
        {{ sent ? t('forgotUsername.done') : t('forgotUsername.cancel') }}
      </v-btn>
      <v-btn
        v-if="!sent"
        form="forgot-username-form"
        type="submit"
        color="primary"
        variant="flat"
        :loading="loading"
        :disabled="!isFormValid"
        data-cy="forgot-username-send"
      >
        {{ t('forgotUsername.send') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import EmailValidation from '_/utils/EmailValidation.json';
import BaseDialog from '@/components/BaseDialog.vue';

const isOpen = defineModel({ type: Boolean, required: true });

const { t, te } = useI18n();
const authStore = useAuthStore();

const email = ref('');
// What the reminder was actually requested for, so edits to the form can't change the address
// the confirmation names
const submittedEmail = ref('');
const sent = ref(false);
const isFormValid = ref(false);
const loading = ref(false);
const errorMessage = ref('');
// Bumped by every reset(), so a reply from a request started before the dialog was closed can
// be recognised and dropped instead of reviving dead state
const attempt = ref(0);

// Same rules as the hasValidEmail policy
const emailPattern = new RegExp(EmailValidation.pattern);
const emailRules = [ (val) => {
  const trimmed = val?.trim() ?? '';
  return (trimmed.length <= EmailValidation.maxLength && emailPattern.test(trimmed))
    || t('forgotUsername.error.invalidEmail');
} ];

// The API rejects with an i18n key. Anything else (e.g. a network failure) gets the fallback
function errorText(err, fallbackKey) {
  const key = err?.message ?? err;
  return te(key) ? t(key) : t(fallbackKey);
}

async function sendReminder() {
  if (!isFormValid.value || loading.value) {
    return;
  }
  loading.value = true;
  errorMessage.value = '';
  const address = email.value.trim();
  const startedAs = attempt.value;
  try {
    await authStore.requestUsernameReminder(address);
    if (startedAs !== attempt.value) {
      return;
    }
    submittedEmail.value = address;
    sent.value = true;
  } catch (err) {
    if (startedAs !== attempt.value) {
      return;
    }
    errorMessage.value = errorText(err, 'forgotUsername.error.sendFailed');
  } finally {
    if (startedAs === attempt.value) {
      loading.value = false;
    }
  }
}

// A mistyped address gets the same confirmation as a real one, so there has to be a way back
function tryAnotherEmail() {
  sent.value = false;
  errorMessage.value = '';
}

function reset() {
  // Anything already in flight belongs to the run being torn down. Bumping this makes those
  // replies no-ops, which also means their `finally` will not clear the flag below -- so the
  // teardown has to clear it itself or the form comes back permanently disabled
  attempt.value++;
  loading.value = false;
  sent.value = false;
  email.value = '';
  submittedEmail.value = '';
  errorMessage.value = '';
}

function close() {
  isOpen.value = false;
  reset();
}
</script>
