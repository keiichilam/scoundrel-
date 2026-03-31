import { STARTING_HEALTH } from '../game/logic';
import styles from './HealthDisplay.module.css';

interface Props {
  health: number;
  max?: number;
}

export function HealthDisplay({ health, max = STARTING_HEALTH }: Props) {
  const pct = Math.max(0, Math.min(100, (health / max) * 100));
  const isLow = pct <= 25;
  const isMid = pct > 25 && pct <= 50;

  return (
    <div className={styles.wrapper}>
      <span className={`${styles.heartIcon} ${isLow ? styles.heartLow : ''}`}>♥</span>
      <div className={styles.barWrap}>
        <div className={styles.bar}>
          <div
            className={`${styles.fill} ${isLow ? styles.low : isMid ? styles.mid : styles.high}`}
            style={{ width: `${pct}%` }}
          />
          <div className={styles.ticks}>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className={styles.tick} style={{ left: `${(i + 1) * 20}%` }} />
            ))}
          </div>
        </div>
      </div>
      <span className={`${styles.text} ${isLow ? styles.textLow : ''}`}>
        {health}<span className={styles.textMax}>/{max}</span>
      </span>
    </div>
  );
}
