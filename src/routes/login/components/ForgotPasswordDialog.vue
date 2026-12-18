<template>
  <BaseDialog
    id="forgot-password-dialog"
    v-model="isOpen"
    variant="dark"
    :max-width="500"
    :title="t('forgotPassword.title')"
  >
    <template #body>
      <!-- Step 1: which account -->
      <v-form
        v-if="step === STEPS.EMAIL"
        id="forgot-password-form"
        v-model="isEmailFormValid"
        @submit.prevent="sendCode"
      >
        <p class="mb-4" data-cy="forgot-password-explanation">
          {{ t('forgotPassword.explanation') }}
        </p>
        <v-text-field
          v-model="email"
          :label="t('forgotPassword.emailLabel')"
          type="email"
          autocomplete="email"
          :disabled="loading"
          :rules="emailRules"
          :error-messages="errorMessage"
          data-cy="forgot-password-input"
          @update:model-value="errorMessage = ''"
        />
      </v-form>

      <!-- Step 2: the code we mailed -->
      <v-form
        v-else-if="step === STEPS.CODE"
        id="forgot-password-form"
        @submit.prevent="verifyCode"
      >
        <p class="mb-2">
          {{ t('forgotPassword.codeSent', { email: submittedEmail }) }}
        </p>
        <v-otp-input
          v-model="code"
          length="6"
          type="number"
          :error="!!errorMessage"
          data-cy="forgot-password-code"
          @update:model-value="errorMessage = ''"
        />
        <p v-if="errorMessage" class="text-error text-center" data-cy="forgot-password-error">
          {{ errorMessage }}
        </p>
        <div class="d-flex justify-space-between">
          <v-btn
            variant="text"
            color="base-light"
            data-cy="forgot-password-back"
            @click="goBack"
          >
            {{ t('forgotPassword.back') }}
          </v-btn>
          <v-btn
            variant="text"
            color="base-light"
            :disabled="resendCooldown > 0 || loading"
            :loading="loading && resending"
            data-cy="forgot-password-resend"
            @click="resendCode"
          >
            {{ resendText }}
          </v-btn>
        </div>
      </v-form>

      <!-- Step 3: the new password -->
      <v-form
        v-else
        id="forgot-password-form"
        v-model="isPasswordFormValid"
        @submit.prevent="resetPassword"
      >
        <p class="mb-4">
          {{ t('forgotPassword.choosePassword') }}
        </p>
        <v-text-field
          v-model="password"
          :label="t('forgotPassword.newPassword')"
          :type="showPassword ? 'text' : 'password'"
          :append-inner-icon="showPassword ? 'mdi-eye' : 'mdi-eye-off'"
          autocomplete="new-password"
          :disabled="loading"
          :rules="passwordRules"
          data-cy="forgot-password-new"
          @click:append-inner="showPassword = !showPassword"
          @update:model-value="errorMessage = ''"
        />
        <v-text-field
          v-model="confirmPassword"
          :label="t('forgotPassword.confirmPassword')"
          :type="showPassword ? 'text' : 'password'"
          autocomplete="new-password"
          :disabled="loading"
          :rules="confirmPasswordRules"
          :error-messages="errorMessage"
          data-cy="forgot-password-confirm"
          @update:model-value="errorMessage = ''"
        />
      </v-form>
    </template>

    <template #actions>
      <v-btn
        variant="text"
        color="base-dark"
        data-cy="forgot-password-cancel"
        @click="close"
      >
        {{ t('forgotPassword.cancel') }}
      </v-btn>
      <v-btn
        v-if="step === STEPS.EMAIL"
        form="forgot-password-form"
        type="submit"
        color="primary"
        variant="flat"
        :loading="loading"
        :disabled="!isEmailFormValid || resendCooldown > 0"
        data-cy="forgot-password-send-code"
      >
        {{ sendCodeText }}
      </v-btn>
      <v-btn
        v-else-if="step === STEPS.CODE"
        form="forgot-password-form"
        type="submit"
        color="primary"
        variant="flat"
        :loading="loading && !resending"
        :disabled="code.length !== 6"
        data-cy="forgot-password-verify"
      >
        {{ t('forgotPassword.verify') }}
      </v-btn>
      <v-btn
        v-else
        form="forgot-password-form"
        type="submit"
        color="primary"
        variant="flat"
        :loading="loading"
        :disabled="!canSubmitPassword"
        data-cy="forgot-password-submit"
      >
        {{ t('forgotPassword.resetPassword') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useSnackbarStore } from '@/stores/snackbar';
import EmailValidation from '_/utils/EmailValidation.json';
import BaseDialog from '@/components/BaseDialog.vue';

const STEPS = {
  EMAIL: 'email',
  CODE: 'code',
  PASSWORD: 'password',
};
const MIN_PASSWORD_LENGTH = 8;
const RESEND_COOLDOWN_SECONDS = 60;

const isOpen = defineModel({ type: Boolean, required: true });
const emit = defineEmits([ 'reset' ]);

const { t, te } = useI18n();
const authStore = useAuthStore();
const snackbarStore = useSnackbarStore();

const step = ref(STEPS.EMAIL);
const email = ref('');
// What the code was actually sent for, so edits to the form can't change it mid-verification
const submittedEmail = ref('');
const code = ref('');
// Authorizes the reset. Short lived and single use, so it stays here rather than in the store
const resetToken = ref('');
const password = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const isEmailFormValid = ref(false);
const isPasswordFormValid = ref(false);
const loading = ref(false);
const resending = ref(false);
const errorMessage = ref('');
const resendCooldown = ref(0);
let cooldownTimer = null;
// Bumped by every reset(), so a reply from a request started before the dialog was closed or
// sent back to the first step can be recognised and dropped instead of reviving dead state
const attempt = ref(0);

// Same rules as the hasValidEmail policy
const emailPattern = new RegExp(EmailValidation.pattern);
const emailRules = [ (val) => {
  const trimmed = val?.trim() ?? '';
  return (trimmed.length <= EmailValidation.maxLength && emailPattern.test(trimmed))
    || t('forgotPassword.error.invalidEmail');
} ];
const passwordRules = [ (val) => (val?.length ?? 0) >= MIN_PASSWORD_LENGTH
  || t('forgotPassword.error.passwordTooShort') ];
const confirmPasswordRules = [ (val) => val === password.value || t('forgotPassword.error.passwordsMustMatch') ];

// Vuetify leaves the confirm field out of isPasswordFormValid until it's been touched, so gate
// submission explicitly rather than letting an untouched confirm enable the button
const canSubmitPassword = computed(() => isPasswordFormValid.value
  && password.value.length >= MIN_PASSWORD_LENGTH
  && password.value === confirmPassword.value);

// The API rejects with an i18n key. Anything else (e.g. a network failure) gets the fallback
function errorText(err, fallbackKey) {
  const key = err?.message ?? err;
  return te(key) ? t(key) : t(fallbackKey);
}

// Cooldowns can last up to an hour, so show them as m:ss
const cooldownTime = computed(() => {
  const minutes = Math.floor(resendCooldown.value / 60);
  const seconds = String(resendCooldown.value % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
});

const resendText = computed(() => (resendCooldown.value > 0
  ? t('forgotPassword.resendIn', { time: cooldownTime.value })
  : t('forgotPassword.resend')));

const sendCodeText = computed(() => (resendCooldown.value > 0
  ? t('forgotPassword.sendCodeIn', { time: cooldownTime.value })
  : t('forgotPassword.sendCode')));

function startCooldown(seconds = RESEND_COOLDOWN_SECONDS) {
  clearInterval(cooldownTimer);
  resendCooldown.value = seconds;
  cooldownTimer = setInterval(() => {
    resendCooldown.value--;
    if (resendCooldown.value <= 0) {
      clearInterval(cooldownTimer);
    }
  }, 1000);
}

async function requestCode(address) {
  const { retryAfter } = await authStore.requestPasswordReset(address);
  code.value = '';
  startCooldown(retryAfter);
}

async function sendCode() {
  if (!isEmailFormValid.value) {
    return;
  }
  loading.value = true;
  errorMessage.value = '';
  const address = email.value.trim();
  const startedAs = attempt.value;
  try {
    await requestCode(address);
    if (startedAs !== attempt.value) {
      return;
    }
    submittedEmail.value = address;
    step.value = STEPS.CODE;
  } catch (err) {
    if (startedAs !== attempt.value) {
      return;
    }
    errorMessage.value = errorText(err, 'forgotPassword.error.sendFailed');
  } finally {
    if (startedAs === attempt.value) {
      loading.value = false;
    }
  }
}

async function resendCode() {
  // Guard the click path as well as the disabled attribute: a resend landing while a
  // verification is in flight would replace the code that verification is about to spend
  if (loading.value) {
    return;
  }
  resending.value = true;
  loading.value = true;
  errorMessage.value = '';
  const startedAs = attempt.value;
  try {
    await requestCode(submittedEmail.value);
  } catch (err) {
    if (startedAs !== attempt.value) {
      return;
    }
    errorMessage.value = errorText(err, 'forgotPassword.error.sendFailed');
  } finally {
    if (startedAs === attempt.value) {
      loading.value = false;
      resending.value = false;
    }
  }
}

async function verifyCode() {
  if (loading.value) {
    return;
  }
  loading.value = true;
  errorMessage.value = '';
  const startedAs = attempt.value;
  try {
    const token = await authStore.verifyPasswordResetCode(submittedEmail.value, code.value);
    // Cancelled or restarted while this was in flight. Storing the token now would show a
    // password step with no email behind it, which can never complete
    if (startedAs !== attempt.value) {
      return;
    }
    resetToken.value = token;
    step.value = STEPS.PASSWORD;
  } catch (err) {
    if (startedAs !== attempt.value) {
      return;
    }
    errorMessage.value = errorText(err, 'forgotPassword.error.invalidCode');
  } finally {
    if (startedAs === attempt.value) {
      loading.value = false;
    }
  }
}

async function resetPassword() {
  if (!canSubmitPassword.value) {
    return;
  }
  loading.value = true;
  errorMessage.value = '';
  const startedAs = attempt.value;
  try {
    await authStore.resetPassword({
      email: submittedEmail.value,
      resetToken: resetToken.value,
      password: password.value,
    });
    close();
    snackbarStore.alert(t('forgotPassword.success'), 'success');
    // The server signed the user in, so the page that opened this decides where they land
    emit('reset');
  } catch (err) {
    if (startedAs !== attempt.value) {
      return;
    }
    const message = errorText(err, 'forgotPassword.error.resetFailed');
    // The token is spent or rejected either way, so send them back for a fresh code. reset()
    // clears the form, so the message has to be put back afterwards or the user lands on an
    // empty email step with no idea why
    if (!te(err?.message) || err.message === 'forgotPassword.error.invalidToken') {
      reset();
      step.value = STEPS.EMAIL;
    }
    errorMessage.value = message;
  } finally {
    if (startedAs === attempt.value) {
      loading.value = false;
    }
  }
}

function goBack() {
  step.value = STEPS.EMAIL;
  errorMessage.value = '';
}

// Nothing here outlives the dialog: the token especially must not sit around after it closes
function reset() {
  // Anything already in flight belongs to the run being torn down. Bumping this makes those
  // replies no-ops, which also means their `finally` will not clear the flags below -- so the
  // teardown has to clear them itself or the form comes back permanently disabled
  attempt.value++;
  loading.value = false;
  resending.value = false;
  step.value = STEPS.EMAIL;
  email.value = '';
  submittedEmail.value = '';
  code.value = '';
  resetToken.value = '';
  password.value = '';
  confirmPassword.value = '';
  showPassword.value = false;
  errorMessage.value = '';
  clearInterval(cooldownTimer);
  resendCooldown.value = 0;
}

function close() {
  isOpen.value = false;
  reset();
}

onBeforeUnmount(() => {
  clearInterval(cooldownTimer);
});
</script>
