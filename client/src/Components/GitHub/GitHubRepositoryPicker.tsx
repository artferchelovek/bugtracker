import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../../logic/authContext.ts";
import {
  github,
  githubError,
  type GitHubRepository,
} from "../../logic/github.ts";
import Button from "../Button/Button.tsx";
import GitHubAppInstallLink from "./GitHubAppInstallLink.tsx";
import styles from "./GitHubForms.module.css";

export default function GitHubRepositoryPicker({
  selected,
  onChange,
  disabled,
}: {
  selected: GitHubRepository | null;
  onChange: (repository: GitHubRepository | null) => void;
  disabled?: boolean;
}) {
  const { user } = useAuth();
  const linked = Boolean(user?.github_login);
  const [repositories, setRepositories] = useState<GitHubRepository[]>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!linked) return;
    const controller = new AbortController();
    const { signal } = controller;
    void github
      .getRepositories(signal)
      .then((items) => {
        if (!signal.aborted) setRepositories(items);
      })
      .catch((error: unknown) => {
        if (!signal.aborted)
          setError(githubError(error, "Не удалось загрузить репозитории."));
      });
    return () => controller.abort();
  }, [linked, attempt]);

  if (!linked) {
    return (
      <p>
        Чтобы выбрать репозиторий,{" "}
        <Link to="/profile#github">подключите GitHub в профиле</Link>.
      </p>
    );
  }
  if (error) {
    return (
      <div className={styles.fields}>
        <p role="alert">{error}</p>
        <Link to="/profile#github">Проверить подключение в профиле</Link>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            setError("");
            setAttempt(attempt + 1);
          }}
        >
          Повторить
        </Button>
      </div>
    );
  }
  if (!repositories) return <p role="status">Загружаем репозитории…</p>;
  if (!repositories.length) {
    return (
      <div className={styles.fields}>
        <p role="status">
          Нет доступных репозиториев. Установите GitHub App и выберите нужные
          репозитории на GitHub.
        </p>
        <div className={styles.actions}>
          <GitHubAppInstallLink />
          <Button
            variant="secondary"
            disabled={disabled}
            onClick={() => {
              setRepositories(undefined);
              setAttempt((current) => current + 1);
            }}
          >
            Обновить список
          </Button>
        </div>
      </div>
    );
  }

  const search = query.trim().toLowerCase();
  const matches = repositories.filter(
    (item) =>
      item.id === selected?.id || item.full_name.toLowerCase().includes(search),
  );

  return (
    <div className={styles.fields}>
      <label>
        Поиск репозитория
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          disabled={disabled}
        />
      </label>
      <label>
        Репозиторий GitHub
        <select
          value={selected?.id ?? ""}
          onChange={(event) =>
            onChange(
              repositories.find(
                ({ id }) => id === Number(event.target.value),
              ) ?? null,
            )
          }
          disabled={disabled}
        >
          <option value="">Не выбран</option>
          {matches.map(({ id, full_name }) => (
            <option key={id} value={id}>
              {full_name}
            </option>
          ))}
        </select>
      </label>
      {!matches.length && <p role="status">Репозитории не найдены.</p>}
    </div>
  );
}
