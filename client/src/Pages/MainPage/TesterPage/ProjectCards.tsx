import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  entryName,
  projectCount,
  projectSections,
  type ProjectEntry,
  type ProjectSection,
} from "./projectSections.ts";
import styles from "./TesterPage.module.css";

export function ProjectEntries({
  section,
  entries,
  directory = false,
}: {
  section: ProjectSection;
  entries: readonly ProjectEntry[];
  directory?: boolean;
}) {
  const listClass = directory
    ? `${styles.entryList} ${styles.directoryEntries}`
    : section === "releases"
      ? styles.entryList
      : section === "developers"
        ? styles.people
        : styles.tags;

  return (
    <ul className={listClass}>
      {entries.map((entry) => (
        <li
          key={entry.id}
          title={
            section === "components" && !directory
              ? entryName(entry)
              : undefined
          }
          className={
            "full_name" in entry
              ? styles.person
              : "is_released" in entry
                ? styles.release
                : section === "environments"
                  ? styles.environment
                  : styles.component
          }
        >
          {"full_name" in entry ? (
            <>
              <span className="material-symbols-outlined" aria-hidden="true">
                account_circle
              </span>
              <div>
                <strong>{entryName(entry)}</strong>
                <small>{entry.position || "Разработчик"}</small>
              </div>
            </>
          ) : (
            <>
              <span>{entryName(entry)}</span>
              {"is_released" in entry && (
                <span
                  className={
                    entry.is_released ? styles.released : styles.pendingRelease
                  }
                >
                  {entry.is_released ? "Выпущен" : "Не выпущен"}
                </span>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function ProjectCards({
  section,
  entries,
  actions,
}: {
  section: ProjectSection;
  entries: readonly ProjectEntry[];
  actions?: ReactNode;
}) {
  const view = projectSections[section];
  const [componentCount, setComponentCount] = useState<number>(view.preview);
  const previewRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const visibleCount = section === "components" ? componentCount : view.preview;
  const showDirectory =
    section === "components"
      ? entries.length > 0
      : entries.length > visibleCount;
  const directoryLocation = { search: `?section=${section}` };

  useEffect(() => {
    const preview = previewRef.current;
    const probe = measureRef.current;
    if (!preview || !probe) return;

    const measure = () => {
      const available = preview.getBoundingClientRect().width;
      if (!available) return;

      const gap = Number.parseFloat(
        getComputedStyle(preview).getPropertyValue("--component-gap"),
      );
      let used = 0;
      let count = 0;

      for (const entry of entries) {
        probe.textContent = entryName(entry);
        const next =
          used + (count ? gap : 0) + probe.getBoundingClientRect().width;
        if (next > available) break;
        used = next;
        count++;
      }

      setComponentCount(Math.max(1, count));
    };

    const observer = new ResizeObserver(measure);
    observer.observe(preview);
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) measure();
    });
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [entries, section]);

  return (
    <section className={styles.card} aria-labelledby={`project-${section}`}>
      <div className={styles.sectionHeading}>
        <h2 id={`project-${section}`}>
          {view.title} <small>{projectCount.format(entries.length)}</small>
        </h2>
        <div className={styles.sectionActions}>
          {showDirectory && (
            <Link className={styles.sectionLink} to={directoryLocation}>
              {view.all}
            </Link>
          )}
          {actions}
        </div>
      </div>
      {entries.length ? (
        section === "components" ? (
          <div ref={previewRef} className={styles.componentPreview}>
            <ProjectEntries
              section={section}
              entries={entries.slice(0, visibleCount)}
            />
            <span
              ref={measureRef}
              className={`${styles.component} ${styles.componentMeasure}`}
              aria-hidden="true"
            />
          </div>
        ) : (
          <ProjectEntries
            section={section}
            entries={entries.slice(0, visibleCount)}
          />
        )
      ) : (
        <p className={styles.muted}>Пока ничего нет.</p>
      )}
    </section>
  );
}
