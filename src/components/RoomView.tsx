import { useState } from 'react';
import { Card } from '../game/types';
import { canUseWeaponOn, calcWeaponDamage } from '../game/logic';
import { CardView, rankLabel } from './CardView';
import styles from './RoomView.module.css';

interface Props {
  room: Card[];
  cardsFaced: number;
  weapon: Card | null;
  weaponMaxMonster: number;
  potionUsedThisTurn: boolean;
  onFaceCard: (card: Card, useWeapon: boolean) => void;
}

export function RoomView({
  room,
  cardsFaced,
  weapon,
  weaponMaxMonster,
  potionUsedThisTurn,
  onFaceCard,
}: Props) {
  const [selected, setSelected] = useState<Card | null>(null);

  // When a card is clicked: if monster, show combat options; otherwise face it immediately
  function handleCardClick(card: Card) {
    if (card.type !== 'monster') {
      onFaceCard(card, false);
      setSelected(null);
      return;
    }
    setSelected(prev => (prev?.id === card.id ? null : card));
  }

  function handleBareHanded() {
    if (selected) { onFaceCard(selected, false); setSelected(null); }
  }

  function handleWithWeapon() {
    if (selected) { onFaceCard(selected, true); setSelected(null); }
  }

  const remaining = 3 - cardsFaced;

  return (
    <div className={styles.wrapper}>
      <p className={styles.info}>
        Room — face {remaining} more card{remaining !== 1 ? 's' : ''}
      </p>
      <div className={styles.cards}>
        {room.map(card => {
          const isSelected = selected?.id === card.id;
          const isFaded =
            (card.type === 'potion' && potionUsedThisTurn) ||
            (selected !== null && !isSelected);

          return (
            <CardView
              key={card.id}
              card={card}
              onClick={() => handleCardClick(card)}
              faded={isFaded}
            />
          );
        })}
      </div>

      {selected && (
        <div className={styles.combatPanel}>
          <p className={styles.combatTitle}>How do you face the {rankLabel(selected.rank)}♠/♣?</p>
          <div className={styles.combatButtons}>
            <button className={styles.btn} onClick={handleBareHanded}>
              Bare-handed ({selected.rank} dmg)
            </button>
            {weapon && canUseWeaponOn(weaponMaxMonster, selected) ? (
              <button className={`${styles.btn} ${styles.weaponBtn}`} onClick={handleWithWeapon}>
                Use weapon ({calcWeaponDamage(weapon, selected)} dmg)
              </button>
            ) : weapon ? (
              <button className={`${styles.btn} ${styles.disabledBtn}`} disabled>
                Weapon too weak for this foe
              </button>
            ) : (
              <button className={`${styles.btn} ${styles.disabledBtn}`} disabled>
                No weapon equipped
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
