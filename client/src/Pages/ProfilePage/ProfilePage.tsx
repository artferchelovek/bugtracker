import { useEffect, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import Button from "../../Components/Button/Button.tsx";
import Header from "../../Components/Header/Header.tsx";
import GitHubAppInstallLink from "../../Components/GitHub/GitHubAppInstallLink.tsx";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import navigation from "../../Components/SideMenu/SideMenu.module.css";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import { roleLabels } from "../../logic/admin.ts";
import { isAdmin, type User } from "../../logic/auth.ts";
import { useAuth } from "../../logic/authContext.ts";
import { github, githubError, githubUrl } from "../../logic/github.ts";
import { project, type ProjectDetails } from "../../logic/project.ts";
import { ticket, type TicketListItem } from "../../logic/ticket.ts";
import shell from "../MainPage/MainPage.module.css";
import TicketCards from "../TicketsPage/TicketCards.tsx";
import { ticketHref } from "../TicketsPage/ticketList.ts";
import styles from "./ProfilePage.module.css";

const date = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short" });

function githubResult(code: string | null, login?: string | null) {
  switch (code) {
    case null:
      return "";
    case "linked":
      return login
        ? "GitHub подключён."
        : "Не удалось обновить состояние GitHub. Обновите страницу.";
    case "denied":
      return "Подключение GitHub отменено.";
    case "already_linked":
      return "К профилю уже подключён другой аккаунт GitHub. Сначала отвяжите его.";
    case "invalid_state":
    case "invalid_code":
      return "Сессия подключения истекла. Попробуйте ещё раз.";
    default:
      return "Не удалось подключить GitHub. Попробуйте ещё раз.";
  }
}

function GitHubAccount({ user }: { user: User }) {
  const { refreshUser } = useAuth();
  const [query, setQuery] = useSearchParams();
  const { hash } = useLocation();
  const callbackResult = query.get("github_link");
  const [notice, setNotice] = useState(() =>
    githubResult(callbackResult, user.github_login),
  );
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const githubProfile = user.github_login
    ? githubUrl(`https://github.com/${encodeURIComponent(user.github_login)}`)
    : undefined;

  useEffect(() => {
    if (!callbackResult) return;
    setQuery(
      (current) => {
        const updated = new URLSearchParams(current);
        updated.delete("github_link");
        return updated;
      },
      { replace: true },
    );
  }, [callbackResult, setQuery]);

  useEffect(() => {
    if (hash === "#github") document.getElementById("github")?.scrollIntoView();
  }, [hash]);

  async function connect() {
    setPending(true);
    setError("");
    setNotice("");
    try {
      window.location.assign(await github.beginLink());
    } catch (error) {
      setError(githubError(error, "Не удалось начать подключение GitHub."));
      setPending(false);
    }
  }

  async function disconnect() {
    setPending(true);
    setError("");
    setNotice("");
    try {
      await github.unlink();
      await refreshUser();
      setNotice("GitHub отключён.");
    } catch (error) {
      setError(githubError(error, "Не удалось обновить подключение GitHub."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.card} aria-labelledby="github">
      <h2 id="github">GitHub</h2>
      {githubProfile ? (
        <a
          className={styles.link}
          href={githubProfile}
          target="_blank"
          rel="noreferrer"
        >
          @{user.github_login}
        </a>
      ) : (
        <p className={styles.muted}>Аккаунт GitHub не подключён.</p>
      )}
      <Button onClick={connect} disabled={pending}>
        {githubProfile ? "Переподключить GitHub" : "Подключить GitHub"}
      </Button>
      {!!githubProfile && (
        <>
          <GitHubAppInstallLink />
          <Button variant="secondary" onClick={disconnect} disabled={pending}>
            Отвязать GitHub
          </Button>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function ProfileTickets({
  projectId,
  user,
}: {
  projectId: string | null;
  user: User;
}) {
  const assigned = user.role === "Developer";
  const [activeOnly, setActiveOnly] = useState(true);
  const [data, setData] = useState<{
    project: ProjectDetails;
    tickets: TicketListItem[];
  }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all([
      project.getProjectById(projectId, signal),
      ticket.getAll(
        projectId,
        assigned ? { assigned_to_me: true } : { created_by_me: true },
        signal,
      ),
    ])
      .then(([selectedProject, tickets]) => {
        if (!signal.aborted) setData({ project: selectedProject, tickets });
      })
      .catch((error: unknown) => {
        if (!signal.aborted)
          setError(githubError(error, "Не удалось загрузить тикеты проекта."));
      });
    return () => controller.abort();
  }, [projectId, assigned, attempt]);

  const all = data?.tickets ?? [];
  const active = all.filter(
    (row) => row.status !== "CLOSED" && row.status !== "DRAFT",
  );
  const visible = activeOnly ? active : all;

  return (
    <section className={styles.card} aria-labelledby="profile-tickets">
      <div className={styles.row}>
        <h2 id="profile-tickets">
          {assigned ? "Назначено мне" : "Созданные мной"}
        </h2>
        {data && (
          <span className={styles.project}>
            {[
              data.project.owner_login || data.project.owner_name,
              data.project.name,
            ]
              .filter(Boolean)
              .join("/")}
          </span>
        )}
      </div>
      {!projectId ? (
        <p className={styles.muted}>
          Выберите проект в шапке, чтобы увидеть свои тикеты.
        </p>
      ) : error ? (
        <>
          <p role="alert">{error}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setError("");
              setAttempt(attempt + 1);
            }}
          >
            Повторить
          </Button>
        </>
      ) : !data ? (
        <p role="status">Загружаем тикеты…</p>
      ) : (
        <>
          <div
            className={styles.filters}
            role="group"
            aria-label="Статус тикетов"
          >
            <Button
              variant={activeOnly ? "primary" : "secondary"}
              aria-pressed={activeOnly}
              onClick={() => setActiveOnly(true)}
            >
              Активные · {active.length}
            </Button>
            <Button
              variant={!activeOnly ? "primary" : "secondary"}
              aria-pressed={!activeOnly}
              onClick={() => setActiveOnly(false)}
            >
              Все · {all.length}
            </Button>
          </div>
          {visible.length ? (
            <>
              <div className={styles.table}>
                <table aria-labelledby="profile-tickets">
                  <thead>
                    <tr>
                      <th scope="col">Тикет</th>
                      <th scope="col">Статус</th>
                      <th scope="col">Дедлайн</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => {
                      const deadline = row.deadline
                        ? new Date(row.deadline)
                        : null;
                      return (
                        <tr key={row.id}>
                          <td>
                            <Link className={styles.link} to={ticketHref(row)}>
                              {row.title}
                            </Link>
                            <p className={styles.muted}>{row.component_name}</p>
                          </td>
                          <td>
                            <TicketStatusBadge status={row.status} />
                          </td>
                          <td>
                            {deadline && !Number.isNaN(deadline.getTime())
                              ? date.format(deadline)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <TicketCards tickets={visible} />
            </>
          ) : (
            <p className={styles.muted}>Тикетов пока нет.</p>
          )}
        </>
      )}
    </section>
  );
}

export default function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  if (!user) return <Navigate to="/login" replace />;
  const admin = isAdmin(user);
  const projectId = admin ? null : localStorage.getItem("selectedProject");

  return (
    <div className={shell.mainContainer}>
      {admin ? <Header showWorkspace={false} /> : <Header user={user} />}
      <div
        className={`${shell.container}${admin ? "" : ` ${navigation.withNavigation}`}`}
      >
        {!admin && <SideMenu type={user.role} />}
        <main className={styles.content}>
          <div className={`${styles.row} ${styles.profileHeading}`}>
            <p className={styles.muted}>Мой профиль</p>
            <div className={styles.row}>
              {admin && (
                <Link className={styles.link} to="/admin">
                  К админке
                </Link>
              )}
              <Button
                variant="secondary"
                onClick={() => {
                  signOut();
                  navigate("/login", { replace: true });
                }}
              >
                Выйти
              </Button>
            </div>
          </div>
          <section
            className={`${styles.card} ${styles.identity}`}
            aria-labelledby="profile-name"
          >
            <span
              className={`material-symbols-outlined ${styles.avatar}`}
              aria-hidden="true"
            >
              account_circle
            </span>
            <div>
              <div className={styles.row}>
                <h1 id="profile-name">{user.full_name}</h1>
                <span className={styles.you}>Вы</span>
              </div>
              <p className={styles.muted}>@{user.login}</p>
            </div>
            <span className={styles.role}>
              {roleLabels[user.role] ?? user.role}
            </span>
          </section>
          <div className={admin ? styles.stack : styles.columns}>
            {!admin && (
              <ProfileTickets
                key={`${user.id}:${projectId}`}
                user={user}
                projectId={projectId}
              />
            )}
            <div className={styles.stack}>
              <section className={styles.card} aria-labelledby="profile-info">
                <h2 id="profile-info">О пользователе</h2>
                <dl className={styles.stack}>
                  <div>
                    <dt>Должность</dt>
                    <dd>{user.position || "—"}</dd>
                  </div>
                  <div>
                    <dt>Email</dt>
                    <dd>{user.email || "—"}</dd>
                  </div>
                </dl>
              </section>
              <GitHubAccount user={user} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
