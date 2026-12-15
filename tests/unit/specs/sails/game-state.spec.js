import { describe, it, expect, beforeEach } from 'vitest';
import { points, pointsUnpackedGameState } from '../../fixtures/gameStates/points';
import { resolveThree, resolveThreeUnpackedGameState } from '../../fixtures/gameStates/resolveThree';
import { resolveNine, resolveNineUnpackedGameState } from '../../fixtures/gameStates/resolveNine';
import { duplicateCard, missingCard, scrapAttachments, invalidCard } from '../../fixtures/gameStates/cardValidationErrors';
import { STANDARD, CUTTHROAT } from '../../../../utils/variants';

// remove attributes added while creating the entry in the database
function stripDbAttributes(obj) {
  const attributesToRemove = [ 'createdAt', 'id', 'updatedAt' ];
  attributesToRemove.forEach((attr) => delete obj[attr]);
}

describe('Converting GameState\'s and GameStateRow\'s and emitting sockets for Points', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Converts GameState to GameStateRow (packing)', async () => {
    const gameStateRow = await sails.helpers.gameStates.saveGamestate(points.gameState, STANDARD);

    stripDbAttributes(gameStateRow);
    expect(gameStateRow).toEqual(points.packedGameStateRow);

    const dbGameStateRows = await GameStateRow.find({ gameId: gameStateRow.gameId });
    expect(dbGameStateRows.length).toEqual(1);

    const [ savedRow ] = dbGameStateRows;
    stripDbAttributes(savedRow);
    expect(savedRow).toEqual(points.packedGameStateRow);
  });

  it('Converts GameStateRow to GameState (unpacking)', () => {
    const gameState = sails.helpers.gameStates.unpackGamestate(points.gameStateRow, STANDARD);
    expect(gameState).toEqual(pointsUnpackedGameState);
  });

  it('Unpacks the row it packs to the same GameState as the legacy row', () => {
    const gameState = sails.helpers.gameStates.unpackGamestate(points.packedGameStateRow, STANDARD);
    expect(gameState).toEqual(pointsUnpackedGameState);
  });

  it('Creates and Publishes socket event', async () => {
    const { spectatorState: socketEvent } = 
      await sails.helpers.gameStates.createSocketEvents(points.game, points.gameState);
    stripDbAttributes(socketEvent.game);
    delete socketEvent.game.match.startTime;
    delete socketEvent.victory.currentMatch.startTime;
    socketEvent.victory.currentMatch.games.forEach((game) => stripDbAttributes(game));
    expect(socketEvent).toEqual(points.socket);
  });
});

describe('Converting GameState, and GameStateRow, and Publishing Socket for Resolve Three', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Converts GameState to GameStateRow (packing)', async () => {
    const gameStateRow = await sails.helpers.gameStates.saveGamestate(resolveThree.gameState, STANDARD);
    stripDbAttributes(gameStateRow);
    expect(gameStateRow).toEqual(resolveThree.gameStateRow);

    const dbGameStateRows = await GameStateRow.find({ gameId: gameStateRow.gameId });
    expect(dbGameStateRows.length).toEqual(1);

    const [ savedRow ] = dbGameStateRows;
    stripDbAttributes(savedRow);
    expect(savedRow).toEqual(resolveThree.gameStateRow);
  });

  it('Converts GameStateRow to GameState (unpacking)', async () => {
    const gameState = await sails.helpers.gameStates.unpackGamestate(resolveThree.gameStateRow, STANDARD);
    stripDbAttributes(gameState);
    expect(gameState).toEqual(resolveThreeUnpackedGameState);
  });

  it('Creates and Publishes socket event', async () => {
    const { spectatorState: socketEvent } = await sails.helpers.gameStates.createSocketEvents(
      resolveThree.game,
      resolveThree.gameState,
    );
    stripDbAttributes(socketEvent.game);
    expect(socketEvent).toEqual(resolveThree.socket);
  });
});

describe('Converting GameState, and GameStateRow, and Publishing Socket for Resolve Nine on Jack', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Converts GameState to GameStateRow (packing)', async () => {
    const gameStateRow = await sails.helpers.gameStates.saveGamestate(resolveNine.gameState, STANDARD);
    stripDbAttributes(gameStateRow);
    expect(gameStateRow).toEqual(resolveNine.gameStateRow);

    const dbGameStateRows = await GameStateRow.find({ gameId: gameStateRow.gameId });
    expect(dbGameStateRows.length).toEqual(1);

    const [ savedRow ] = dbGameStateRows;
    stripDbAttributes(savedRow);
    expect(savedRow).toEqual(resolveNine.gameStateRow);
  });

  it('Converts GameStateRow to GameState (unpacking)', async () => {
    const gameState = await sails.helpers.gameStates.unpackGamestate(resolveNine.gameStateRow, STANDARD);
    stripDbAttributes(gameState);
    expect(gameState).toEqual(resolveNineUnpackedGameState);
  });

  it('Creates and Publishes socket event', async () => {
    const { spectatorState: socketEvent } = await sails.helpers.gameStates.createSocketEvents(
      resolveNine.game,
      resolveNine.gameState,
    );

    stripDbAttributes(socketEvent.game);
    expect(socketEvent).toEqual(resolveNine.socket);
  });
});

describe('Throwing Errors on card validations',() => {
  it('throws an error when a duplicate card is found', () => {
    expect(() => sails.helpers.gameStates.validateAllCards(duplicateCard, STANDARD))
      .toThrowError(/^Duplicate Card 7S$/);
  });

  it('throws an error when a invalid card is found', () => {
    expect(() => sails.helpers.gameStates.validateAllCards(invalidCard, STANDARD))
      .toThrowError(/^Invalid Card id HA$/);
  });

  it('throws an error when a card is missing', () => {
    expect(() => sails.helpers.gameStates.validateAllCards(missingCard, STANDARD))
      .toThrowError(/^Missing Cards AC$/);
  });

  it('throws an error when a card in the scrap has an attachment', () => {
    expect(() => sails.helpers.gameStates.validateAllCards(scrapAttachments, STANDARD))
      .toThrowError(/^6C is not on the field, and cannot have attachments$/);
  });

  describe('Checking against the rule set\'s deck', () => {
    const stateWithDeck = (deckIds) => ({
      players: [],
      deck: deckIds.map((id) => sails.helpers.gameStates.convertStrToCard(id)),
      scrap: [],
      twos: [],
      oneOff: null,
    });

    it('Accepts the jokers only in a rule set whose deck has them', () => {
      expect(() => sails.helpers.gameStates.validateAllCards(stateWithDeck(CUTTHROAT.deckIds), CUTTHROAT))
        .not.toThrow();
      expect(() => sails.helpers.gameStates.validateAllCards(stateWithDeck(CUTTHROAT.deckIds), STANDARD))
        .toThrowError(/^Invalid Card id XR$/);
    });

    it('Finds a missing joker', () => {
      const withoutBlackJoker = CUTTHROAT.deckIds.filter((id) => id !== 'XB');
      expect(() => sails.helpers.gameStates.validateAllCards(stateWithDeck(withoutBlackJoker), CUTTHROAT))
        .toThrowError(/^Missing Cards XB$/);
      expect(() => sails.helpers.gameStates.validateAllCards(stateWithDeck(STANDARD.deckIds), CUTTHROAT))
        .toThrowError(/^Missing Cards XR,XB$/);
    });
  });
});
