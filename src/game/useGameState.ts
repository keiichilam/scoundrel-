import { useCallback, useReducer } from 'react';
import { Card, GameState } from './types';
import {
  avoidRoom,
  canUseWeaponOn,
  createInitialState,
  dealRoom,
  faceMonsterBareHanded,
  faceMonsterWithWeapon,
  facePotion,
  faceWeapon,
} from './logic';

type Action =
  | { type: 'DEAL_ROOM' }
  | { type: 'AVOID_ROOM' }
  | { type: 'FACE_WEAPON'; card: Card }
  | { type: 'FACE_POTION'; card: Card }
  | { type: 'FACE_MONSTER'; card: Card; useWeapon: boolean }
  | { type: 'RESTART' };

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'DEAL_ROOM':
      return dealRoom(state);
    case 'AVOID_ROOM':
      return avoidRoom(state);
    case 'FACE_WEAPON':
      return faceWeapon(state, action.card);
    case 'FACE_POTION':
      return facePotion(state, action.card);
    case 'FACE_MONSTER':
      if (action.useWeapon && state.weapon && canUseWeaponOn(state.weaponMaxMonster, action.card)) {
        return faceMonsterWithWeapon(state, action.card);
      }
      return faceMonsterBareHanded(state, action.card);
    case 'RESTART':
      return createInitialState();
  }
}

export function useGameState() {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  const dealRoomAction = useCallback(() => dispatch({ type: 'DEAL_ROOM' }), []);
  const avoidRoomAction = useCallback(() => dispatch({ type: 'AVOID_ROOM' }), []);
  const restart = useCallback(() => dispatch({ type: 'RESTART' }), []);

  const faceCard = useCallback((card: Card, useWeapon = false) => {
    if (card.type === 'weapon') {
      dispatch({ type: 'FACE_WEAPON', card });
    } else if (card.type === 'potion') {
      dispatch({ type: 'FACE_POTION', card });
    } else {
      dispatch({ type: 'FACE_MONSTER', card, useWeapon });
    }
  }, []);

  return { state, dealRoomAction, avoidRoomAction, faceCard, restart };
}
