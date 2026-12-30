import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import Button from "../../../Components/Button/Button.tsx";
import Modal from "../../../Components/Modal/Modal.tsx";
import {
  project,
  type ProjectDetails,
  type ProjectDeveloper,
} from "../../../logic/project.ts";
import styles from "./TesterPage.module.css";

const VISIBLE_DEVELOPER_LIMIT = 10;

interface AddDevelopersModalProps {
  selectedProject: ProjectDetails;
  onClose: () => void;
  onSaved: (developers: ProjectDetails["developers"]) => void;
}

export default function AddDevelopersModal({
  selectedProject,
  onClose,
  onSaved,
}: AddDevelopersModalProps) {
  const [developers, setDevelopers] = useState<ProjectDeveloper[] | null>(null);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    project
      .getDevelopers(controller.signal)
      .then(setDevelopers)
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, []);

  const existingIds = new Set(selectedProject.developers.map(({ id }) => id));
  const query = search.trim().toLocaleLowerCase();
  const matches = (developers ?? []).filter(
    ({ id, full_name, email }) =>
      !existingIds.has(id) &&
      (full_name.toLocaleLowerCase().includes(query) ||
        email?.toLocaleLowerCase().includes(query)),
  );

  async function addDevelopers() {
    if (isSaving || selectedIds.length === 0) return;

    setSaveError("");
    setIsSaving(true);
    try {
      const updated = await project.updateDevelopers(selectedProject.id, [
        ...existingIds,
        ...selectedIds,
      ]);
      onSaved(updated);
    } catch (error) {
      const problem = isAxiosError<{ detail?: string; title?: string }>(error)
        ? error.response?.data
        : undefined;
      setSaveError(
        problem?.detail ||
          problem?.title ||
          "Не удалось добавить разработчиков.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      title="Добавить разработчиков"
      onClose={onClose}
      onCancel={(event) => {
        if (isSaving) event.preventDefault();
      }}
    >
      <input
        className={styles.developerSearch}
        type="search"
        aria-label="Поиск разработчиков по имени или email"
        placeholder="Поиск по имени или email"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        autoFocus
      />
      {loadError && <p role="alert">Не удалось загрузить разработчиков</p>}
      {!loadError && developers === null && <p role="status">Загрузка</p>}
      {developers && matches.length === 0 && (
        <p role="status">
          {query
            ? "Совпадений нет"
            : "Нет разработчиков, которых можно добавить"}
        </p>
      )}
      {matches.length > 0 && (
        <fieldset
          className={styles.developerChoices}
          aria-label="Доступные разработчики"
          disabled={isSaving}
        >
          {matches
            .slice(0, VISIBLE_DEVELOPER_LIMIT)
            .map(({ id, full_name, email }) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelectedIds((ids) =>
                      checked
                        ? [...ids, id]
                        : ids.filter((value) => value !== id),
                    );
                  }}
                />
                <span>
                  {full_name}
                  {email && <small>{email}</small>}
                </span>
              </label>
            ))}
        </fieldset>
      )}
      {matches.length > VISIBLE_DEVELOPER_LIMIT && (
        <p className={styles.developerHint}>
          Уточни поиск, чтобы увидеть остальные совпадения
        </p>
      )}
      {saveError && (
        <p className={styles.developerError} role="alert">
          {saveError}
        </p>
      )}
      <div className={styles.developerActions}>
        <span aria-live="polite">Выбрано: {selectedIds.length}</span>
        <Button variant="secondary" onClick={onClose} disabled={isSaving}>
          Закрыть
        </Button>
        <Button
          onClick={addDevelopers}
          disabled={isSaving || selectedIds.length === 0}
        >
          {isSaving ? "Добавляем…" : "Добавить"}
        </Button>
      </div>
    </Modal>
  );
}
