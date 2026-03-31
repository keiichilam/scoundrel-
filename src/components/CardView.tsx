import { Card, Suit } from '../game/types';
import styles from './CardView.module.css';

const SUIT_SYMBOL: Record<Suit, string> = {
  clubs:    '♣',
  spades:   '♠',
  diamonds: '♦',
  hearts:   '♥',
};

const RANK_LABEL: Record<number, string> = {
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const TYPE_LABEL: Record<string, string> = {
  monster: '☠ beast',
  weapon:  '⚔ weapon',
  potion:  '⚗ elixir',
};

export function rankLabel(rank: number): string {
  return RANK_LABEL[rank] ?? String(rank);
}

interface Props {
  card: Card;
  onClick?: () => void;
  disabled?: boolean;
  faded?: boolean;
  stacked?: boolean;
}

export function CardView({ card, onClick, disabled, faded, stacked }: Props) {
  const classNames = [
    styles.card,
    styles[card.type],
    faded    ? styles.faded    : '',
    stacked  ? styles.stacked  : '',
    onClick && !disabled ? styles.clickable : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      className={classNames}
      onClick={onClick}
      disabled={disabled || !onClick}
      aria-label={`${rankLabel(card.rank)} of ${card.suit}`}
    >
      <div className={styles.cornerTop}>
        <span className={styles.rank}>{rankLabel(card.rank)}</span>
        <span className={styles.suitSmall}>{SUIT_SYMBOL[card.suit]}</span>
      </div>

      <span className={styles.suitCenter}>{SUIT_SYMBOL[card.suit]}</span>

      <div className={styles.cornerBot}>
        <span className={styles.rank}>{rankLabel(card.rank)}</span>
        <span className={styles.suitSmall}>{SUIT_SYMBOL[card.suit]}</span>
      </div>

      <span className={styles.typeLabel}>{TYPE_LABEL[card.type]}</span>
    </button>
  );
}
