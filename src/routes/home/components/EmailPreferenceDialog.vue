<template>
  <BaseDialog
    id="email-preference-dialog"
    v-model="isOpen"
    variant="dark"
    :max-width="500"
    :title="t('emailPreference.title')"
  >
    <template #body>
      <p class="mb-4" data-cy="email-preference-explanation">
        {{ t('emailPreference.explanation') }}
      </p>
      <v-form
        v-if="step === STEPS.EMAIL"
        id="email-preference-form"
        v-model="isEmailFormValid"
        @submit.prevent="sendCode"
      >
        <v-text-field
          v-model="email"
          :label="t('emailPreference.emailLabel')"
          type="email"
          autocomplete="email"
          :disabled="loading"
          :rules="emailRules"
          :error-messages="errorMessage"
          data-cy="email-preference-input"
          @update:model-value="errorMessage = ''"
        />
        <v-checkbox
          v-model="promotional"
          :label="t('emailPreference.promotionalLabel')"
          :disabled="loading"
          density="compact"
          hide-details
          data-cy="email-preference-promotional"
        />
      </v-form>
      <v-form
        v-else
        id="email-preference-form"
        @submit.prevent="verifyCode"
      >
        <p class="mb-2">
          {{ t('emailPreference.codeSent', { email: submitted.email }) }}
        </p>
        <v-otp-input
          v-model="code"
          length="6"
          type="number"
          :error="!!errorMessage"
          data-cy="email-preference-code"
          @update:model-value="errorMessage = ''"
        />
        <p v-if="errorMessage" class="text-error text-center" data-cy="email-preference-error">
          {{ errorMessage }}
        </p>
        <div class="d-flex justify-space-between">
          <v-btn
            variant="text"
            color="base-light"
            data-cy="email-preference-back"
            @click="goBack"
          >
            {{ t('emailPreference.back') }}
          </v-btn>
          <v-btn
            variant="text"
            color="base-light"
            :disabled="resendCooldown > 0"
            :loading="loading && resending"
            data-cy="email-preference-resend"
            @click="resendCode"
          >
            {{ resendText }}
          </v-btn>
        </div>
      </v-form>
    </template>
    <template #actions>
      <v-btn
        variant="text"
        color="base-dark"
        data-cy="email-preference-dismiss"
        @click="dismiss"
      >
        {{ t('emailPreference.noThanks') }}
      </v-btn>
      <v-btn
        v-if="step === STEPS.EMAIL"
        form="email-preference-form"
        type="submit"
        color="primary"
        variant="flat"
        :loading="loading"
        :disabled="!isEmailFormValid || resendCooldown > 0"
        data-cy="email-preference-send-code"
      >
        {{ sendCodeText }}
      </v-btn>
      <v-btn
        v-else
        form="email-preference-form"
        type="submit"
        color="primary"
        variant="flat"
        :loading="loading && !resending"
        :disabled="code.length !== 6"
        data-cy="email-preference-verify"
      >
        {{ t('emailPreference.verify') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import { getLocalStorage, setLocalStorage, LS_EMAIL_PROMPT_DISMISSED } from '_/utils/local-storage-utils.js';
import { useAuthStore } from '@/stores/auth';
import { useSnackbarStore } from '@/stores/snackbar';
import EmailValidation from '_/utils/EmailValidation.json';
import BaseDialog from '@/components/BaseDialog.vue';

const props = defineProps({
  // Wait to open until other home page dialogs (e.g. the announcement) have closed
  waiting: {
    type: Boolean,
    default: false,
  },
});

const STEPS = {
  EMAIL: 'email',
  CODE: 'code',
};
const RESEND_COOLDOWN_SECONDS = 60;

const { t, te } = useI18n();
const authStore = useAuthStore();
const snackbarStore = useSnackbarStore();

const show = ref(false);
// Read at mount like the other home page dialogs. Only prompt once per page load
const hasPrompted = ref(!!getLocalStorage(LS_EMAIL_PROMPT_DISMISSED));
// Stay hidden while another home page dialog is open. The announcement reports that it's open
// after this component mounts, so this can't rely on the order the dialogs start up in
const isOpen = computed({
  get: () => show.value && !props.waiting,
  set: (value) => {
    show.value = value;
  },
});
const step = ref(STEPS.EMAIL);
const email = ref('');
const promotional = ref(false);
// What the code was actually sent for, so edits to the form can't change it mid-verification
const submitted = ref({ email: '', promotional: false });
const code = ref('');
const isEmailFormValid = ref(false);
const loading = ref(false);
const resending = ref(false);
const errorMessage = ref('');
const resendCooldown = ref(0);
let cooldownTimer = null;

// Same rules as the hasValidEmail policy
const emailPattern = new RegExp(EmailValidation.pattern);
const emailRules = [ (val) => {
  const trimmed = val?.trim() ?? '';
  return (trimmed.length <= EmailValidation.maxLength && emailPattern.test(trimmed))
    || t('emailPreference.error.invalidEmail');
} ];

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
  ? t('emailPreference.resendIn', { time: cooldownTime.value })
  : t('emailPreference.resend')));

// The cooldown also applies to sending a code for a different address after going back
const sendCodeText = computed(() => (resendCooldown.value > 0
  ? t('emailPreference.sendCodeIn', { time: cooldownTime.value })
  : t('emailPreference.sendCode')));

// Counts down the seconds the server says are left before another code can be requested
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

async function sendCode() {
  if (!isEmailFormValid.value) {
    return;
  }
  loading.value = true;
  errorMessage.value = '';
  const request = { email: email.value.trim(), promotional: promotional.value };
  try {
    const { retryAfter } = await authStore.requestEmailCode(request.email, request.promotional);
    submitted.value = request;
    code.value = '';
    step.value = STEPS.CODE;
    startCooldown(retryAfter);
  } catch (err) {
    errorMessage.value = errorText(err, 'emailPreference.error.sendFailed');
    if (err.retryAfter) {
      startCooldown(err.retryAfter);
    }
  } finally {
    loading.value = false;
  }
}

async function resendCode() {
  resending.value = true;
  loading.value = true;
  errorMessage.value = '';
  try {
    const { retryAfter } = await authStore.requestEmailCode(submitted.value.email, submitted.value.promotional);
    // The old code no longer works, so don't let it be submitted
    code.value = '';
    startCooldown(retryAfter);
  } catch (err) {
    errorMessage.value = errorText(err, 'emailPreference.error.sendFailed');
    if (err.retryAfter) {
      startCooldown(err.retryAfter);
    }
  } finally {
    loading.value = false;
    resending.value = false;
  }
}

async function verifyCode() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const applied = await authStore.verifyEmailCode(code.value);
    show.value = false;
    // Not applied if the user switched accounts while verifying, so don't claim success
    if (applied) {
      snackbarStore.alert(t('emailPreference.verified'), 'success');
    }
  } catch (err) {
    errorMessage.value = errorText(err, 'emailPreference.error.verifyFailed');
  } finally {
    loading.value = false;
  }
}

function goBack() {
  step.value = STEPS.EMAIL;
  errorMessage.value = '';
}

function dismiss() {
  setLocalStorage(LS_EMAIL_PROMPT_DISMISSED, 'true');
  show.value = false;
}

// Don't prompt if we can't tell whether the user has an email
const needsEmail = computed(() => authStore.authenticated && authStore.hasLoadedEmail && !authStore.email);

watch(
  [ needsEmail, () => props.waiting ],
  ([ needs, waiting ]) => {
    if (needs && !waiting && !hasPrompted.value) {
      show.value = true;
      hasPrompted.value = true;
    }
  },
  { immediate: true },
);

// Login and signup don't return the email, so load it for whichever account is signed in.
// Runs again when the account changes, e.g. after finishing OAuth signup, switching accounts, or
// logging back in to the same account
function loadEmail() {
  if (authStore.authenticated && !authStore.hasLoadedEmail) {
    authStore.requestStatus(true);
  }
}

watch(() => authStore.authVersion, loadEmail);

onMounted(loadEmail);

onBeforeUnmount(() => {
  clearInterval(cooldownTimer);
});
</script>
