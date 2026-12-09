import { useId, type ReactNode } from "react";
import styles from "./MobileDisclosure.module.css";

export default function MobileDisclosure({
  title,
  titleId,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  titleId: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const panelId = useId();
  return (
    <>
      <h2 id={titleId}>
        <span className={styles.desktopTitle}>{title}</span>
        <button
          type="button"
          className={styles.trigger}
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={onToggle}
        >
          {title}
          <span className="material-symbols-outlined" aria-hidden="true">
            {expanded ? "expand_less" : "expand_more"}
          </span>
        </button>
      </h2>
      <div id={panelId} className={styles.panel} data-expanded={expanded}>
        {children}
      </div>
    </>
  );
}
