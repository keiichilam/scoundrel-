import { useGameState } from '../game/useGameState';
import { FaceDownPile } from './FaceDownPile';
import { HealthDisplay } from './HealthDisplay';
import { RoomView } from './RoomView';
import { ScoreScreen } from './ScoreScreen';
import { WeaponSlot } from './WeaponSlot';
import styles from './GameBoard.module.css';

export function GameBoard() {
  const { state, dealRoomAction, avoidRoomAction, faceCard, restart } = useGameState();

  const canAvoid = !state.avoidedLastRoom && state.room.length === 4;

  return (
    <div className={styles.board}>
      {state.phase === 'gameover' && (
        <ScoreScreen state={state} onRestart={restart} />
      )}

      <header className={styles.header}>
        <div className={styles.titleWrap}>
          <h1 className={styles.title}>Scoundrel</h1>
          <span className={styles.subtitle}>A Roguelike Card Game</span>
        </div>
        <HealthDisplay health={state.health} />
      </header>

      <main className={styles.main}>
        {/* Left column: dungeon + discard */}
        <section className={styles.sidebar}>
          <FaceDownPile count={state.dungeon.length} label="Dungeon" />
          <FaceDownPile count={state.discard.length} label="Discard" />
        </section>

        {/* Centre: room */}
        <section className={styles.centre}>
          {state.phase === 'dealing' && (
            <button className={styles.dealBtn} onClick={dealRoomAction}>
              {state.dungeon.length === 0 ? 'Dungeon Clear' : 'Enter Room'}
            </button>
          )}

          {state.phase === 'selecting' && (
            <>
              <RoomView
                room={state.room}
                cardsFaced={state.cardsFaced}
                weapon={state.weapon}
                weaponMaxMonster={state.weaponMaxMonster}
                potionUsedThisTurn={state.potionUsedThisTurn}
                onFaceCard={faceCard}
              />
              {canAvoid && (
                <button className={styles.avoidBtn} onClick={avoidRoomAction}>
                  Avoid Room
                </button>
              )}
              {state.avoidedLastRoom && state.room.length === 4 && (
                <p className={styles.noAvoid}>Cannot avoid two rooms in a row</p>
              )}
            </>
          )}
        </section>

        {/* Right column: weapon slot */}
        <section className={styles.sidebar}>
          <WeaponSlot
            weapon={state.weapon}
            monsters={state.weaponMonsters}
            maxMonster={state.weaponMaxMonster}
          />
        </section>
      </main>

      <footer className={styles.footer}>
        <button className={styles.restartSmall} onClick={restart}>New Game</button>
      </footer>
    </div>
  );
}
