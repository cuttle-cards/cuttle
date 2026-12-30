import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed, createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';

vi.mock('@mdi/font/css/materialdesignicons.css', () => ({}));
vi.mock('vuetify/styles', () => ({}));
vi.mock('@/stores/auth', () => ({ useAuthStore: Object.assign(vi.fn(), { $id: 'auth' }) }));
vi.mock('@/routes/stats/components/StatsLeaderboardCell.vue', () => ({ default: { name: 'StatsLeaderboardCell' } }));
vi.mock('@/components/BaseLineChart.vue', () => ({ default: { name: 'BaseLineChart' } }));
vi.mock('@/components/BaseMenu.vue', () => ({
  default: {
    props: [ 'title' ],
    setup: (props, { slots }) => () => h('div', [ h('h1', props.title), slots.body({ listProps: {} }) ]),
  },
}));

const { default: i18n } = await import('@/plugins/i18n');
const { default: vuetify } = await import('@/plugins/vuetify');
const { default: StatsLeaderboard } = await import('@/routes/stats/components/StatsLeaderboard.vue');
const { default: StatsUsageChart } = await import('@/routes/stats/components/StatsUsageChart.vue');

const { default: StatsLeaderboardCell } = await vi.importActual('@/routes/stats/components/StatsLeaderboardCell.vue');

const { t } = i18n.global;

const renderScorePopup = () => {
  const app = createSSRApp(StatsLeaderboardCell, {
    playerRow: { username: 'alice', week_1_points: 5, week_1_wins: 3, week_1_count: 4 },
    week: 1,
    playersBeaten: 'bob',
    topTotalScores: { first: 5, second: null, third: null },
  });
  app.component('VChip', () => null);
  app.component('VList', (_props, { slots }) => slots.default());
  app.component('VListItem', (props, { slots }) => h('p', [ `${props.title}: `, slots.default() ]));
  return renderToString(app.use(vuetify).use(i18n));
};

describe('stats page translations', () => {
  afterEach(() => {
    i18n.global.locale.value = 'en';
  });

  it.each([
    [ 'en', 'Points', 'Wins' ],
    [ 'de', 'Punkte', 'Siege' ],
    [ 'es', 'Puntos', 'Victorias' ],
    [ 'fr', 'Points', 'Victoires' ],
    [ 'ukr', 'Очки', 'Перемоги' ],
  ])('translates the leaderboard column headers to %s', (locale, points, wins) => {
    i18n.global.locale.value = locale;

    const [ , ...groups ] = StatsLeaderboard.computed.tableColumns.call({
      t,
      noSeasonRankingsExist: false,
      selectedWeeks: [ 1 ],
    });

    expect(groups.map(({ children }) => children.map(({ title }) => title))).toEqual([
      [ points, wins ],
      [ points, wins ],
    ]);
  });

  it('updates the week options when the language changes', () => {
    const weeks = computed(() => StatsLeaderboard.computed.weeks.call({ t }));
    expect(weeks.value).toHaveLength(13);
    expect(weeks.value[12]).toEqual({ title: 'Week 13', value: 13 });

    i18n.global.locale.value = 'de';

    expect(weeks.value[12]).toEqual({ title: 'Woche 13', value: 13 });
  });

  it.each([
    [ 'en', 'Amount of Cuttle Played in Clubs 2022', 'Games played', 'Unique players', 'Week 1' ],
    [ 'de', 'Cuttle-Aktivität: Clubs 2022', 'Gespielte Partien', 'Verschiedene Spieler', 'Woche 1' ],
    [ 'es', 'Actividad en Cuttle: Clubs 2022', 'Partidas jugadas', 'Jugadores únicos', 'Semana 1' ],
    [ 'fr', 'Activité sur Cuttle : Clubs 2022', 'Parties jouées', 'Joueurs uniques', 'Semaine 1' ],
    [ 'ukr', 'Активність у Cuttle: Clubs 2022', 'Зіграно ігор', 'Унікальні гравці', 'Тиждень 1' ],
  ])('translates the usage chart to %s', (locale, title, gamesPlayed, uniquePlayers, week) => {
    i18n.global.locale.value = locale;
    const chart = StatsUsageChart.computed;
    const vm = { t, theme: {}, season: { name: 'Clubs 2022', gameCounts: [ 3 ] } };

    expect(chart.title.call(vm)).toBe(title);
    expect(chart.labels.call(vm)).toEqual([ week ]);
    expect(chart.dataSets.call(vm).map(({ label }) => label)).toEqual([ gamesPlayed, uniquePlayers ]);
  });

  it.each([
    [ 'en', 'alice Week 1 Results', 'Losses: None', 'Win Rate: 75% (3 Won, 1 Lost, 4 Total)' ],
    [ 'de', 'alice Woche 1 Ergebnisse', 'Niederlagen: Keine', 'Gewinnrate: 75% (3 gewonnen, 1 verloren, 4 gesamt)' ],
    [ 'es', 'alice Semana 1 Resultados', 'Derrotas: Ninguno', 'Ratio de victorias: 75% (3 ganadas, 1 perdidas, 4 en total)' ],
    [ 'fr', 'alice Semaine 1 Résultats', 'Défaites: Aucun', 'Taux de réussite: 75% (3 gagnés, 1 perdus, 4 au total)' ],
    [ 'ukr', 'alice Тиждень 1 Результати', 'Поразки: Немає', 'Коефіцієнт перемог: 75% (виграно: 3, програно: 1, усього: 4)' ],
  ])('translates the score popup to %s', async (locale, title, losses, winRate) => {
    i18n.global.locale.value = locale;

    const text = (await renderScorePopup()).replace(/<!--.*?-->/g, '');

    expect(text).toContain(title);
    expect(text).toContain(losses);
    expect(text).toContain(winRate);
  });

  it.each([
    [ 'en', 'Items per page:', '1-5 of 5' ],
    [ 'de', 'Elemente pro Seite:', '1-5 von 5' ],
    [ 'es', 'Elementos por página:', '1-5 de 5' ],
    [ 'fr', 'Éléments par page :', '1-5 de 5' ],
    [ 'ukr', 'Елементів на сторінці:', '1-5 з 5' ],
  ])('translates the built-in text of Vuetify to %s', (locale, itemsPerPage, pageText) => {
    i18n.global.locale.value = locale;

    expect(vuetify.locale.t('$vuetify.dataFooter.itemsPerPageText')).toBe(itemsPerPage);
    expect(vuetify.locale.t('$vuetify.dataFooter.pageText', 1, 5, 5)).toBe(pageText);
  });
});
