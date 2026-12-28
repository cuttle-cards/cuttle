import { describe, it, expect, vi } from 'vitest';

const stores = vi.hoisted(() => {
  const store = (id) => Object.assign(vi.fn(), { $id: id });
  return {
    auth: store('auth'),
    game: store('game'),
    gameHistory: store('gameHistory'),
    snackbar: store('snackbar'),
  };
});

vi.mock('@/router', () => ({ spectateQueryDefaults: vi.fn() }));
vi.mock('@/stores/auth', () => ({ useAuthStore: stores.auth }));
vi.mock('@/stores/game', () => ({ useGameStore: stores.game }));
vi.mock('@/stores/gameHistory', () => ({ useGameHistoryStore: stores.gameHistory }));
vi.mock('@/stores/snackbar', () => ({ useSnackbarStore: stores.snackbar }));
vi.mock('@/components/BaseDialog.vue', () => ({ default: { name: 'BaseDialog' } }));

const { default: ReauthenticateDialog } = await import(
  '@/routes/game/components/dialogs/components/ReauthenticateDialog.vue'
);

describe('ReauthenticateDialog', () => {
  it('leaveGame clears the snackbar and form, then navigates home', () => {
    const snackbarStore = { clear: vi.fn() };
    const push = vi.fn();
    const vm = {
      ...ReauthenticateDialog.methods,
      username: 'tester',
      password: 'secret',
      snackbarStore,
      $router: { push },
    };

    vm.leaveGame();

    expect(snackbarStore.clear).toHaveBeenCalledOnce();
    expect(vm.username).toBe('');
    expect(vm.password).toBe('');
    expect(push).toHaveBeenCalledWith('/');
  });
});
