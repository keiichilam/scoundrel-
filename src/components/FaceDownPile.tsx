import styles from './FaceDownPile.module.css';

interface Props {
  count: number;
  label: string;
}

export function FaceDownPile({ count, label }: Props) {
  return (
    <div className={styles.pile}>
      {count > 0 ? (
        <div className={styles.card}>
          <span className={styles.count}>{count}</span>
        </div>
      ) : (
        <div className={styles.empty} />
      )}
      <span className={styles.label}>{label}</span>
    </div>
  );
}
