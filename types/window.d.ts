import type { StoreGeneric } from 'pinia';
import type { App } from 'vue';

declare global {
  interface Window {
    Cypress?: unknown;
    cuttle: {
      version: string;
      app: App | null;
      test: boolean;
      gameStore?: StoreGeneric;
      authStore?: StoreGeneric;
      gameListStore?: StoreGeneric;
      myGamesStore?: StoreGeneric;
    };
  }
}
