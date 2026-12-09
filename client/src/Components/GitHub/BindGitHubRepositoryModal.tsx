import { useState, type FormEvent } from "react";
import {
  github,
  githubError,
  type GitHubRepository,
} from "../../logic/github.ts";
import Button from "../Button/Button.tsx";
import Modal from "../Modal/Modal.tsx";
import GitHubRepositoryPicker from "./GitHubRepositoryPicker.tsx";
import styles from "./GitHubForms.module.css";

export default function BindGitHubRepositoryModal({
  projectId,
  onBound,
  onClose,
}: {
  projectId: string;
  onBound: (repository: GitHubRepository) => void;
  onClose: () => void;
}) {
  const [repository, setRepository] = useState<GitHubRepository | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function bind(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !repository) return;
    setPending(true);
    setError("");
    try {
      await github.bindRepository(projectId, repository.id);
      onBound(repository);
    } catch (error) {
      setError(
        githubError(error, "Не удалось подключить репозиторий к проекту."),
      );
      setPending(false);
    }
  }

  return (
    <Modal
      title="Подключить репозиторий"
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <form className={styles.fields} onSubmit={bind}>
        <GitHubRepositoryPicker
          selected={repository}
          onChange={setRepository}
          disabled={pending}
        />
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}>
          <Button type="submit" disabled={!repository || pending}>
            {pending ? "Подключаем…" : "Подключить"}
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Отменить
          </Button>
        </div>
      </form>
    </Modal>
  );
}
