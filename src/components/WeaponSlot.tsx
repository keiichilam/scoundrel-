import { Card } from '../game/types';
import { CardView } from './CardView';
import styles from './WeaponSlot.module.css';

interface Props {
  weapon: Card | null;
  monsters: Card[];
  maxMonster: number;
}

export function WeaponSlot({ weapon, monsters, maxMonster }: Props) {
  if (!weapon) {
    return (
      <div className={styles.slot}>
        <div className={styles.empty}>No weapon</div>
        <span className={styles.label}>Equipped Weapon</span>
      </div>
    );
  }

  return (
    <div className={styles.slot}>
      <div className={styles.stack}>
        <CardView card={weapon} />
        {monsters.map(m => (
          <CardView key={m.id} card={m} stacked />
        ))}
      </div>
      {maxMonster > 0 && (
        <span className={styles.limit}>Max usable vs ≤ {maxMonster}</span>
      )}
      <span className={styles.label}>Equipped Weapon</span>
    </div>
  );
}
