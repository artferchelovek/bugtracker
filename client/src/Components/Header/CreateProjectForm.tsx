import { useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import GitHubRepositoryPicker from "../GitHub/GitHubRepositoryPicker.tsx";
import {
  github,
  githubError,
  type GitHubRepository,
} from "../../logic/github.ts";
import {
  project,
  type Project,
  type ProjectDeveloper,
} from "../../logic/project.ts";
import Button from "../Button/Button.tsx";
import styles from "./Header.module.css";

const DEVELOPERS_PER_PAGE = 5;

interface CreateProjectFormProps {
  onBack: () => void;
  onCreated: (project: Project) => void;
}

export default function CreateProjectForm({
  onBack,
  onCreated,
}: CreateProjectFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [developers, setDevelopers] = useState<ProjectDeveloper[] | null>(null);
  const [developersError, setDevelopersError] = useState(false);
  const [developerSearch, setDeveloperSearch] = useState("");
  const [developerPage, setDeveloperPage] = useState(0);
  const [selectedDeveloperIds, setSelectedDeveloperIds] = useState<string[]>(
    [],
  );
  const [githubPickerOpen, setGithubPickerOpen] = useState(false);
  const [repository, setRepository] = useState<GitHubRepository | null>(null);
  const [preview, setPreview] = useState<{ id: number; techStack: string }>();
  const [previewError, setPreviewError] = useState("");
  const repositoryId = repository?.id;

  const search = developerSearch.trim().toLocaleLowerCase();
  const filteredDevelopers =
    developers?.filter((developer) =>
      developer.full_name.toLocaleLowerCase().includes(search),
    ) ?? [];
  const pageCount = Math.ceil(filteredDevelopers.length / DEVELOPERS_PER_PAGE);
  const firstDeveloper = developerPage * DEVELOPERS_PER_PAGE;
  const visibleDevelopers = filteredDevelopers.slice(
    firstDeveloper,
    firstDeveloper + DEVELOPERS_PER_PAGE,
  );

  useEffect(() => {
    const controller = new AbortController();
    project
      .getDevelopers(controller.signal)
      .then(setDevelopers)
      .catch(() => {
        if (!controller.signal.aborted) setDevelopersError(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!repositoryId) return;
    const controller = new AbortController();
    const { signal } = controller;
    void github
      .getPreview(repositoryId, signal)
      .then(({ tech_stack }) => {
        if (!signal.aborted)
          setPreview({ id: repositoryId, techStack: tech_stack });
      })
      .catch((error: unknown) => {
        if (!signal.aborted)
          setPreviewError(
            githubError(error, "Не удалось загрузить данные репозитория."),
          );
      });
    return () => controller.abort();
  }, [repositoryId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name") ?? "").trim();
    if (!name && !repository) {
      setError("Укажи название проекта.");
      return;
    }

    setError("");
    setIsSubmitting(true);
    try {
      const createdProject = await project.create({
        name,
        contact_email: String(fields.get("email") ?? "").trim() || null,
        tech_stack: String(fields.get("techStack") ?? "").trim() || null,
        developer_ids: selectedDeveloperIds,
        github_repository_id: repositoryId,
      });
      onCreated(createdProject);
    } catch (e) {
      const message = isAxiosError<{ message?: string }>(e)
        ? e.response?.data?.message
        : undefined;
      setError(
        githubError(
          e,
          message || "Не удалось создать проект. Попробуй ещё раз.",
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className={styles.createProjectForm} onSubmit={handleSubmit}>
      <details
        className={styles.developerSelect}
        onToggle={(event) => setGithubPickerOpen(event.currentTarget.open)}
      >
        <summary>
          <span>
            {repository
              ? repository.full_name
              : "Репозиторий GitHub (необязательно)"}
          </span>
          <span
            className={`material-symbols-outlined ${styles.repositoryArrow}`}
            aria-hidden="true"
          >
            expand_more
          </span>
        </summary>
        {githubPickerOpen && (
          <GitHubRepositoryPicker
            selected={repository}
            disabled={isSubmitting}
            onChange={(selected) => {
              setRepository(selected);
              setPreviewError("");
            }}
          />
        )}
        {previewError && (
          <p className={styles.formError} role="status">
            {previewError}
          </p>
        )}
      </details>
      <label>
        Название проекта
        <input
          name="name"
          required={!repository}
          placeholder={repository?.name}
          maxLength={200}
          autoFocus
        />
      </label>
      <label>
        Контактная почта (необязательно)
        <input name="email" type="email" maxLength={200} />
      </label>
      <label>
        Стек технологий (необязательно)
        <input
          name="techStack"
          placeholder={
            preview?.id === repositoryId ? preview?.techStack : undefined
          }
          maxLength={500}
        />
      </label>
      <details className={styles.developerSelect}>
        <summary>
          <span>Разработчики (необязательно)</span>
          <span className={styles.developerSummaryEnd}>
            {selectedDeveloperIds.length > 0 && (
              <span>Выбрано: {selectedDeveloperIds.length}</span>
            )}
            <span className="material-symbols-outlined" aria-hidden="true">
              expand_more
            </span>
          </span>
        </summary>
        <div className={styles.developerOptions}>
          <input
            type="search"
            aria-label="Поиск разработчиков"
            placeholder="Поиск по имени"
            value={developerSearch}
            onChange={(event) => {
              setDeveloperSearch(event.target.value);
              setDeveloperPage(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
          />
          {developersError && (
            <p role="alert">Не удалось загрузить разработчиков.</p>
          )}
          {!developersError && developers === null && (
            <p role="status">Загрузка разработчиков…</p>
          )}
          {developers?.length === 0 && <p>Нет активных разработчиков.</p>}
          {developers &&
            developers.length > 0 &&
            filteredDevelopers.length === 0 && (
              <p role="status">Никого не нашли.</p>
            )}
          {visibleDevelopers.map((developer) => (
            <label key={developer.id}>
              <input
                type="checkbox"
                checked={selectedDeveloperIds.includes(developer.id)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelectedDeveloperIds((ids) =>
                    checked
                      ? [...ids, developer.id]
                      : ids.filter((id) => id !== developer.id),
                  );
                }}
              />
              {developer.full_name}
            </label>
          ))}
          {pageCount > 1 && (
            <div className={styles.developerPagination}>
              <Button
                variant="secondary"
                disabled={developerPage === 0}
                onClick={() => setDeveloperPage(developerPage - 1)}
              >
                Назад
              </Button>
              <span aria-live="polite">
                {developerPage + 1} из {pageCount}
              </span>
              <Button
                variant="secondary"
                disabled={developerPage === pageCount - 1}
                onClick={() => setDeveloperPage(developerPage + 1)}
              >
                Далее
              </Button>
            </div>
          )}
        </div>
      </details>
      {error && (
        <p role="alert" className={styles.formError}>
          {error}
        </p>
      )}
      <div className={styles.formActions}>
        <Button variant="secondary" onClick={onBack} disabled={isSubmitting}>
          Назад
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          Создать проект
        </Button>
      </div>
    </form>
  );
}
