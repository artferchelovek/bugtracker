import { useState } from "react";
import Button from "../../../Components/Button/Button.tsx";
import styles from "./TesterPage.module.css";

const VISIBLE_CARDS = 4;

interface ProjectCardsProps {
  title: string;
  icon: string;
  items: { id: string; label: string; description?: string }[];
  addLabel: string;
  onAdd?: () => void;
}

export default function ProjectCards({
  title,
  icon,
  items,
  addLabel,
  onAdd,
}: ProjectCardsProps) {
  const [offset, setOffset] = useState(0);
  const addCardCount = onAdd ? 1 : 0;
  const maxOffset = Math.max(0, items.length + addCardCount - VISIBLE_CARDS);
  const firstCard = Math.min(offset, maxOffset);

  return (
    <section className={styles.developersList} aria-label={title}>
      <div className={styles.developerHeading}>
        <h2 className={styles.title}>{title}</h2>
        {onAdd && firstCard > 0 && (
          <Button variant="secondary" onClick={onAdd}>
            {addLabel}
          </Button>
        )}
      </div>
      {!onAdd && items.length === 0 && <p>Пока пусто.</p>}
      <div className={styles.developerCards}>
        <div className={styles.developerViewport}>
          <div
            className={styles.developerTrack}
            style={{
              transform: `translateX(calc(${-firstCard} * (100% + var(--developer-gap)) / ${VISIBLE_CARDS}))`,
            }}
          >
            {onAdd && (
              <button
                type="button"
                className={`${styles.card} ${styles.cardAdd}`}
                inert={firstCard > 0}
                onClick={onAdd}
              >
                <span
                  className={`material-symbols-outlined ${styles.addDeveloperIcon}`}
                  aria-hidden="true"
                >
                  add
                </span>
                <span className={styles.addDeveloper}>{addLabel}</span>
              </button>
            )}
            {items.map(({ id, label, description }, index) => {
              const cardIndex = index + addCardCount;
              return (
                <div
                  className={styles.card}
                  key={id}
                  aria-hidden={
                    cardIndex < firstCard ||
                    cardIndex >= firstCard + VISIBLE_CARDS
                  }
                >
                  <span
                    className={`material-symbols-outlined ${styles.developerIcon}`}
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                  <div className={styles.developerInfo}>
                    <p className={styles.itemName}>{label}</p>
                    {description && <p>{description}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {maxOffset > 0 && (
          <div className={styles.developerArrows}>
            <button
              type="button"
              aria-label="Листать влево"
              disabled={firstCard === 0}
              onClick={() => setOffset(firstCard - 1)}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                chevron_left
              </span>
            </button>
            <button
              type="button"
              aria-label="Листать вправо"
              disabled={firstCard === maxOffset}
              onClick={() => setOffset(firstCard + 1)}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
