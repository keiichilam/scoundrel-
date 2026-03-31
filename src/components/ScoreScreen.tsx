import { calcScore } from '../game/logic';
import { GameState } from '../game/types';
import styles from './ScoreScreen.module.css';

interface Props {
  state: GameState;
  onRestart: () => void;
}

export function ScoreScreen({ state, onRestart }: Props) {
  const survived = state.health > 0;
  const dungeonMonsterSum = survived
    ? 0
    : state.dungeon.filter(c => c.type === 'monster').reduce((sum, c) => sum + c.rank, 0);
  const score = calcScore(state.health, state.dungeon);

  return (
    <div className={styles.overlay}>
      <div className={styles.panel}>
        <h1 className={survived ? styles.win : styles.lose}>
          {survived ? 'You Escaped' : 'You Perished'}
        </h1>
        <div className={styles.divider} />
        <p className={styles.scoreLabel}>Final Score</p>
        <p className={`${styles.score} ${score >= 0 ? styles.positive : styles.negative}`}>
          {score > 0 ? '+' : ''}{score}
        </p>
        {!survived && (
          <p className={styles.detail}>
            {state.health} hp — {dungeonMonsterSum} remaining threat
          </p>
        )}
        <button className={styles.restart} onClick={onRestart}>
          Play Again
        </button>
      </div>
    </div>
  );
}
