import { myUser } from '../../fixtures/userFixtures';

describe('Rules Page', () => {
  beforeEach(() => {
    cy.wipeDatabase();
    cy.visit('/');
    cy.vueRoute('/rules');
  });

  it('Navigates to Login when unauthenticated and home when authenticated using the Ready To Play button', () => {
    cy.get('[data-cy=ready-to-play-button]').should('contain', 'Sign Up')
      .click();
    cy.location('pathname').should('eq', '/signup');
    // Log in and try button again
    cy.signupPlayer(myUser);
    cy.vueRoute('/rules');
    cy.get('[data-cy=ready-to-play-button]').should('contain', 'Find a Game')
      .click();
    cy.location('pathname').should('eq', '/');
  });

  it('It displays rule preview gifs when user clicks "Watch Video"', () => {
    cy.get('[data-cy-open-rule-preview="rules.royals.king"]').click();
    cy.get('[data-cy-preview-gif="King"', { timeout: 5000 }).should('be.visible');
    cy.get('[data-cy="close-preview-gif"]').click();
    cy.get('[data-cy-preview-gif="King"').should('not.exist');
  });

  it('Displays the strategy playlist with links to the guide and playlist', () => {
    const playlistId = 'PL2vm1Qf9KrkXERayG3EQRfbAEn10eAJSI';
    cy.get('#navItem_strategy').should('contain', 'Strategy');
    cy.get('[data-cy=strategy-playlist] iframe')
      .should('have.attr', 'src', `https://www.youtube.com/embed/videoseries?list=${playlistId}`);
    cy.get('[data-cy=strategy-guide-link]')
      .should('have.attr', 'href')
      .and('include', 'Cuttle-Strategy-Guide');
    cy.get('[data-cy=strategy-playlist-link]')
      .should('have.attr', 'href', `https://www.youtube.com/playlist?list=${playlistId}`);
  });
});
