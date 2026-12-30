import {
  useDeferredValue,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { isAxiosError } from "axios";
import Button from "../../../Components/Button/Button.tsx";
import Modal from "../../../Components/Modal/Modal.tsx";
import type { ProjectSection } from "../../../logic/project.ts";
import { ProjectEntries } from "./ProjectCards.tsx";
import {
  entryName,
  projectCount,
  projectSections,
  type ProjectEntry,
} from "./projectSections.ts";
import styles from "./TesterPage.module.css";

const PAGE_SIZE = 10;
const nameOrder = new Intl.Collator("ru", {
  numeric: true,
  sensitivity: "base",
});
type SortOrder = "default" | "asc" | "desc";

function deleteError(error: unknown) {
  if (isAxiosError<{ message?: string }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message.trim()) return message;

    switch (error.response?.status) {
      case 401:
        return "Войдите в аккаунт заново.";
      case 403:
        return "У вас нет прав на удаление элементов этого проекта.";
      case 404:
        return "Элемент не найден. Обновите страницу.";
      case 409:
        return "Не удалось удалить элемент. Проверьте связанные тикеты и обновите страницу.";
    }
  }
  return "Не удалось удалить элемент. Попробуйте ещё раз.";
}

export default function ProjectDirectory({
  section,
  entries,
  actions,
  onDelete,
}: {
  section: ProjectSection;
  entries: readonly ProjectEntry[];
  actions?: ReactNode;
  onDelete?: (section: ProjectSection, itemId: string) => Promise<void>;
}) {
  const [pendingDelete, setPendingDelete] = useState<ProjectEntry | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<SortOrder>("default");
  const [requestedPage, setRequestedPage] = useState(1);
  const search = query.trim().toLowerCase();
  const searchLabel =
    section === "developers" ? "Поиск по имени или email" : "Поиск по названию";
  const delayedSearch = useDeferredValue(search);
  const results = useMemo(() => {
    const matches = delayedSearch
      ? entries.filter(
          (entry) =>
            entryName(entry).toLowerCase().includes(delayedSearch) ||
            ("email" in entry &&
              entry.email?.toLowerCase().includes(delayedSearch)),
        )
      : entries;

    if (order === "default") return matches;
    const direction = order === "asc" ? 1 : -1;
    return matches.toSorted(
      (left, right) =>
        direction * nameOrder.compare(entryName(left), entryName(right)),
    );
  }, [delayedSearch, entries, order]);

  const lastPage = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const page = Math.min(requestedPage, lastPage);
  const start = (page - 1) * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, results.length);

  async function confirmDelete() {
    if (!pendingDelete || !onDelete || isDeleting) return;

    setError("");
    setIsDeleting(true);
    try {
      await onDelete(section, pendingDelete.id);
      setPendingDelete(null);
    } catch (error) {
      setError(deleteError(error));
    } finally {
      setIsDeleting(false);
    }
  }

  function jumpToPage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = Number(new FormData(event.currentTarget).get("page"));
    if (Number.isInteger(target) && target >= 1 && target <= lastPage)
      setRequestedPage(target);
  }

  return (
    <section className={styles.card} aria-labelledby="project-directory-title">
      <div className={styles.sectionHeading}>
        <h2 id="project-directory-title">{projectSections[section].title}</h2>
        <div className={styles.sectionActions}>
          {actions}
          <Link className={styles.sectionLink} to="/">
            К проекту
          </Link>
        </div>
      </div>
      <div className={styles.directoryTools}>
        <input
          className={styles.developerSearch}
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setRequestedPage(1);
          }}
        />
        <label className={styles.sort}>
          Сортировка
          <select
            value={order}
            onChange={(event) => {
              setOrder(event.target.value as SortOrder);
              setRequestedPage(1);
            }}
          >
            <option value="default">По умолчанию</option>
            <option value="asc">По названию ↑</option>
            <option value="desc">По названию ↓</option>
          </select>
        </label>
      </div>
      <p className={styles.muted} role="status">
        {search !== delayedSearch
          ? "Поиск…"
          : results.length
            ? `${projectCount.format(start + 1)}–${projectCount.format(end)} из ${projectCount.format(results.length)}`
            : delayedSearch
              ? "Ничего не найдено."
              : "Пока ничего нет."}
      </p>
      {results.length > 0 && (
        <ProjectEntries
          section={section}
          entries={results.slice(start, end)}
          directory
          onDelete={
            onDelete
              ? (entry) => {
                  setError("");
                  setPendingDelete(entry);
                }
              : undefined
          }
        />
      )}
      {lastPage > 1 && (
        <div className={styles.pagination}>
          <Button
            variant="secondary"
            disabled={page === 1}
            onClick={() => setRequestedPage(page - 1)}
          >
            Назад
          </Button>
          <form className={styles.pageJump} onSubmit={jumpToPage}>
            <label>
              Страница{" "}
              <input
                key={page}
                name="page"
                type="number"
                min={1}
                max={lastPage}
                defaultValue={page}
                required
              />{" "}
              из {projectCount.format(lastPage)}
            </label>
            <Button type="submit" variant="secondary">
              Перейти
            </Button>
          </form>
          <Button
            variant="secondary"
            disabled={page === lastPage}
            onClick={() => setRequestedPage(page + 1)}
          >
            Дальше
          </Button>
        </div>
      )}
      {pendingDelete && onDelete && (
        <Modal
          title={
            section === "developers"
              ? "Убрать разработчика из проекта?"
              : "Удалить из проекта?"
          }
          onClose={() => setPendingDelete(null)}
          onCancel={(event) => {
            if (isDeleting) event.preventDefault();
          }}
        >
          <p className={styles.deleteConfirmation}>
            {entryName(pendingDelete)}
            {"email" in pendingDelete && pendingDelete.email && (
              <small>{pendingDelete.email}</small>
            )}
          </p>
          {error && (
            <p className={styles.developerError} role="alert">
              {error}
            </p>
          )}
          <div className={styles.developerActions}>
            <Button
              autoFocus
              variant="secondary"
              onClick={() => setPendingDelete(null)}
              disabled={isDeleting}
            >
              Отмена
            </Button>
            <Button onClick={confirmDelete} disabled={isDeleting}>
              {isDeleting ? "Удаляем…" : projectSections[section].deleteLabel}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
