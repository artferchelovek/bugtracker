import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import Header from "../../Components/Header/Header.tsx";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import navigation from "../../Components/SideMenu/SideMenu.module.css";
import Button from "../../Components/Button/Button.tsx";
import { useAuth } from "../../logic/authContext.ts";
import {
  github,
  githubError,
  githubUrl,
  type AttachedGitHubPullRequest,
} from "../../logic/github.ts";
import styles from "../ProfilePage/ProfilePage.module.css";

function ProjectPullRequests({ projectId }: { projectId: string }) {
  const [results, setResults] = useState<AttachedGitHubPullRequest[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void github
      .getMyPullRequests(projectId, signal)
      .then((rows) => {
        if (!signal.aborted) setResults(rows);
      })
      .catch((error: unknown) => {
        if (!signal.aborted)
          setError(githubError(error, "Не удалось загрузить список PR."));
      });
    return () => controller.abort();
  }, [projectId, attempt]);

  if (error)
    return (
      <div className={styles.stack}>
        <p role="alert">{error}</p>
        <Link className={styles.link} to="/profile#github">
          Проверить подключение GitHub
        </Link>
        <Button
          variant="secondary"
          onClick={() => {
            setError("");
            setAttempt(attempt + 1);
          }}
        >
          Повторить
        </Button>
      </div>
    );
  if (!results) return <p role="status">Загружаем PR…</p>;
  if (!results.length)
    return (
      <p className={styles.muted}>
        К тикетам этого проекта пока не привязано ваших PR.
      </p>
    );

  return (
    <ul className={styles.pullRequests}>
      {results.map((pull) => {
        const url = githubUrl(pull.url);
        return (
          <li key={pull.fix_id} className={styles.stack}>
            {url ? (
              <a
                className={styles.link}
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                {new URL(url).pathname.slice(1)}
              </a>
            ) : (
              <span>Pull request</span>
            )}
            <Link
              className={styles.link}
              to={`/tickets/${projectId}/${pull.ticket_id}`}
            >
              Открыть тикет
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function GitHubPullRequestsPage() {
  const { user } = useAuth();
  if (!user || user.role !== "Developer")
    return <Navigate to="/tickets" replace />;
  const projectId = localStorage.getItem("selectedProject");

  return (
    <>
      <Header user={user} />
      <div className={`${styles.layout} ${navigation.withNavigation}`}>
        <SideMenu type={user.role} />
        <main className={styles.content}>
          <section className={styles.card}>
            <h1>Мои Merge Requests</h1>
            {!projectId ? (
              <p>Выберите проект в шапке.</p>
            ) : !user.github_login ? (
              <Link className={styles.link} to="/profile#github">
                Подключить GitHub
              </Link>
            ) : (
              <ProjectPullRequests
                key={`${user.id}:${projectId}`}
                projectId={projectId}
              />
            )}
          </section>
        </main>
      </div>
    </>
  );
}
