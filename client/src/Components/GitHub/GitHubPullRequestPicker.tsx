import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  github,
  githubError,
  githubUrl,
  type GitHubPullRequest,
} from "../../logic/github.ts";
import Button from "../Button/Button.tsx";
import styles from "./GitHubForms.module.css";

const pageSize = 30;

export default function GitHubPullRequestPicker({
  projectId,
  selected,
  onChange,
}: {
  projectId: string;
  selected: GitHubPullRequest | null;
  onChange: (pull: GitHubPullRequest | null) => void;
}) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{
    page: number;
    items?: GitHubPullRequest[];
    error?: string;
  }>();
  const [attempt, setAttempt] = useState(0);
  const current = result?.page === page ? result : undefined;
  const items = current?.items ?? [];
  const selectedUrl = selected && githubUrl(selected.html_url);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void github
      .getPullRequests(projectId, page, signal)
      .then((items) => {
        if (!signal.aborted) setResult({ page, items });
      })
      .catch((error: unknown) => {
        if (!signal.aborted)
          setResult({
            page,
            error: githubError(error, "Не удалось загрузить PR."),
          });
      });
    return () => controller.abort();
  }, [projectId, page, attempt]);

  const options =
    selected && !items.some(({ number }) => number === selected.number)
      ? [selected, ...items]
      : items;

  return (
    <div className={styles.fields}>
      <label>
        Pull request
        <select
          value={selected?.number ?? ""}
          onChange={(event) =>
            onChange(
              options.find(
                ({ number }) => number === Number(event.target.value),
              ) ?? null,
            )
          }
          required
        >
          <option value="">Выберите PR</option>
          {options.map((pull) => (
            <option key={pull.number} value={pull.number}>
              #{pull.number} {pull.title}
            </option>
          ))}
        </select>
      </label>
      {selectedUrl && (
        <a href={selectedUrl} target="_blank" rel="noreferrer">
          Открыть PR в GitHub
        </a>
      )}
      {!current && <p role="status">Загружаем PR…</p>}
      {current?.error && (
        <>
          <p role="alert">{current.error}</p>
          <Link to="/profile#github">Проверить подключение GitHub</Link>
          <Button
            variant="secondary"
            onClick={() => {
              setResult(undefined);
              setAttempt(attempt + 1);
            }}
          >
            Повторить
          </Button>
        </>
      )}
      {current?.items?.length === 0 && (
        <p role="status">На этой странице PR нет.</p>
      )}
      {(page > 1 || items.length === pageSize) && (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Назад
          </Button>
          <span>Страница {page}</span>
          <Button
            variant="secondary"
            disabled={items.length < pageSize}
            onClick={() => setPage(page + 1)}
          >
            Дальше
          </Button>
        </div>
      )}
    </div>
  );
}
