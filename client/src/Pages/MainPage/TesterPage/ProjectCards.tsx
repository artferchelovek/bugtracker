import type { ReactNode } from "react";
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

  return (
    <section className={styles.card} aria-labelledby={`project-${section}`}>
      <div className={styles.sectionHeading}>
        <h2 id={`project-${section}`}>
          {view.title} <small>{projectCount.format(entries.length)}</small>
        </h2>
        <div className={styles.sectionActions}>
          {entries.length > view.preview && (
            <Link
              className={styles.sectionLink}
              to={{ search: `?section=${section}` }}
            >
              {view.all}
            </Link>
          )}
          {actions}
        </div>
      </div>
      {entries.length ? (
        <ProjectEntries
          section={section}
          entries={entries.slice(0, view.preview)}
        />
      ) : (
        <p className={styles.muted}>Пока ничего нет.</p>
      )}
    </section>
  );
}
