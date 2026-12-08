import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import Header from "../../Components/Header/Header.tsx";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import type { User } from "../../logic/auth.ts";
import { useAuth } from "../../logic/authContext.ts";
import {
  ticket,
  type TicketDetails,
  type TicketStatus,
} from "../../logic/ticket.ts";
import shell from "../CreateTicketPage/CreateTicketPage.module.css";
import { ticketDetailsError } from "./ticketDetailsError.ts";
import TicketEditor from "./TicketEditor.tsx";
import TicketEvidence from "./TicketEvidence.tsx";
import TicketDiscussion from "./TicketDiscussion.tsx";
import styles from "./TicketDetailsPage.module.css";

const dateTime = new Intl.DateTimeFormat("ru", {
  dateStyle: "short",
  timeStyle: "short",
});
const date = new Intl.DateTimeFormat("ru", { dateStyle: "short" });

const historyFields: Record<string, string> = {
  title: "Название",
  description: "Описание проблемы",
  steps_to_reproduce: "Шаги воспроизведения",
  component: "Компонент",
  environment: "Окружение",
  found_in_release: "Релиз обнаружения",
  fixed_in_release: "Релиз исправления",
  priority: "Приоритет",
  deadline: "Срок исправления",
  assignee: "Ответственный",
};

function TicketHistory({ details }: { details: TicketDetails }) {
  const [expanded, setExpanded] = useState(false);
  const {
    history,
    reporter_id: reporterId,
    assignee_id: assigneeId,
    fixes,
  } = details;
  const developerIds = new Set(fixes.map((fix) => fix.developer_id));
  if (assigneeId) developerIds.add(assigneeId);

  // The ticket API records changes from testers and developers. These status
  // transitions also identify developers who are no longer assigned.
  for (const entry of history) {
    if (
      entry.changed_by_id &&
      entry.field_changed === "status" &&
      (entry.new_value === "IN_PROGRESS" ||
        entry.new_value === "READY_FOR_TEST" ||
        entry.new_value === "REJECTED")
    ) {
      developerIds.add(entry.changed_by_id);
    }
  }

  return (
    <section
      id="ticket-history"
      className={styles.section}
      aria-labelledby="history-title"
    >
      <div className={styles.historyHeading}>
        <h2 id="history-title">История изменений</h2>
        {history.length > 3 && (
          <button
            type="button"
            className={styles.textButton}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Свернуть" : `Показать все (${history.length})`}
          </button>
        )}
      </div>
      {history.length === 0 && (
        <p className={styles.muted}>Изменений пока нет.</p>
      )}
      <ul className={styles.history}>
        {(expanded ? history : history.slice(0, 3)).map((entry) => (
          <li
            className={styles.historyEvent}
            data-author={
              !entry.changed_by_id
                ? undefined
                : entry.changed_by_id === reporterId
                  ? "reporter"
                  : developerIds.has(entry.changed_by_id)
                    ? "developer"
                    : "tester"
            }
            key={entry.id}
          >
            <span
              className={`material-symbols-outlined ${styles.historyIcon}`}
              aria-hidden="true"
            >
              forward
            </span>
            <div className={styles.historyCard}>
              <div className={styles.historyHeading}>
                <strong>{entry.changed_by_name || "Система"}</strong>
                <time dateTime={entry.changed_at}>
                  {dateTime.format(new Date(entry.changed_at))}
                </time>
              </div>
              <p>
                {entry.field_changed === "status" && entry.new_value ? (
                  <>
                    {entry.old_value ? "Изменил статус: " : "Создал тикет: "}
                    <TicketStatusBadge
                      status={entry.new_value as TicketStatus}
                    />
                  </>
                ) : (
                  <>
                    {historyFields[entry.field_changed] || entry.field_changed}:{" "}
                    {entry.new_value || "—"}
                  </>
                )}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TicketContent({
  projectId,
  ticketId,
  user,
}: {
  projectId: string;
  ticketId: string;
  user: User;
}) {
  const [details, setDetails] = useState<TicketDetails>();
  const [loadError, setLoadError] = useState("");
  const [publishError, setPublishError] = useState("");
  const [editing, setEditing] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    ticket
      .getById(projectId, ticketId, controller.signal)
      .then((details) => {
        if (!controller.signal.aborted) setDetails(details);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setLoadError(
            ticketDetailsError(error, "Не удалось загрузить тикет."),
          );
      });
    return () => controller.abort();
  }, [projectId, ticketId]);

  async function publish() {
    if (publishing) return;
    setPublishing(true);
    setPublishError("");
    try {
      const published = await ticket.publish(projectId, ticketId);
      setDetails((current) => ({
        ...published,
        comments: current?.comments ?? published.comments,
      }));
    } catch (error) {
      setPublishError(
        ticketDetailsError(error, "Не удалось опубликовать тикет."),
      );
    } finally {
      setPublishing(false);
    }
  }

  const canEdit =
    user.role === "Tester" &&
    details &&
    details.status !== "CLOSED" &&
    (details.status !== "DRAFT" || details.reporter_id === user.id);
  const steps =
    details?.steps_to_reproduce.split(/\r?\n/).filter((line) => line.trim()) ??
    [];

  return (
    <main className={styles.main}>
      <Link to="/tickets" className={styles.back}>
        <span className="material-symbols-outlined" aria-hidden="true">
          arrow_back
        </span>
        Все тикеты
      </Link>
      {!details ? (
        loadError ? (
          <p className={styles.error} role="alert">
            {loadError}
          </p>
        ) : (
          <p role="status">Загрузка тикета…</p>
        )
      ) : (
        <>
          <header className={styles.heading}>
            <div className={styles.title}>
              <div className={styles.badges}>
                <span className={styles.identifier} title={details.id}>
                  #{details.id.slice(0, 8).toUpperCase()}
                </span>
                <TicketPriorityBadge priority={details.priority} />
                <TicketStatusBadge status={details.status} />
              </div>
              <h1>{details.title}</h1>
            </div>
            {canEdit && !editing && (
              <div className={styles.actions}>
                {details.status === "DRAFT" && (
                  <Button onClick={() => void publish()} disabled={publishing}>
                    {publishing ? "Публикация…" : "Опубликовать тикет"}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={publishing}
                  onClick={() => {
                    setPublishError("");
                    setEditing(true);
                  }}
                >
                  Редактировать
                </Button>
              </div>
            )}
          </header>
          {publishError && (
            <p className={styles.error} role="alert">
              {publishError}
            </p>
          )}
          {editing ? (
            <TicketEditor
              details={details}
              onCancel={() => setEditing(false)}
              onSaved={(updated) => {
                setDetails((current) => ({
                  ...updated,
                  comments: current?.comments ?? updated.comments,
                }));
                setEditing(false);
              }}
            />
          ) : (
            <>
              <nav className={styles.sections} aria-label="Разделы тикета">
                <a href="#ticket-description">Описание проблемы</a>
                <a href="#ticket-logs">
                  Логи и вложения
                  {details.attachments.length
                    ? ` (${details.attachments.length})`
                    : ""}
                </a>
                <a href="#ticket-history">История изменений</a>
              </nav>
              <div className={styles.columns}>
                <div className={styles.detailsStack}>
                  <article className={`${styles.card} ${styles.details}`}>
                    <section id="ticket-description" className={styles.section}>
                      <h2>Описание проблемы</h2>
                      <p className={styles.readout}>
                        {details.description || "Описание не заполнено."}
                      </p>
                    </section>
                    <section className={styles.section}>
                      <h2>Шаги воспроизведения</h2>
                      {steps.length ? (
                        <ol className={`${styles.readout} ${styles.steps}`}>
                          {steps.map((step, index) => (
                            <li key={index}>{step}</li>
                          ))}
                        </ol>
                      ) : (
                        <p className={styles.readout}>Шаги не заполнены.</p>
                      )}
                    </section>
                    <TicketEvidence details={details} />
                    <TicketHistory details={details} />
                  </article>
                  <TicketDiscussion
                    details={details}
                    user={user}
                    onCommentsChange={(update) => {
                      setDetails(
                        (current) =>
                          current && {
                            ...current,
                            comments: update(current.comments),
                          },
                      );
                    }}
                  />
                </div>
                <aside
                  className={`${styles.card} ${styles.metadataCard}`}
                  aria-labelledby="ticket-meta-title"
                >
                  <h2 id="ticket-meta-title">Описание тикета</h2>
                  <dl className={styles.metadata}>
                    <div>
                      <dt>ПО</dt>
                      <dd className={styles.software}>
                        {[details.software_name, details.found_in_release_tag]
                          .filter(Boolean)
                          .join(" ") || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt>Компонент</dt>
                      <dd>{details.component_name || "—"}</dd>
                    </div>
                    <div>
                      <dt>Окружение</dt>
                      <dd>{details.environment_name || "—"}</dd>
                    </div>
                    <div>
                      <dt>Автор (QA)</dt>
                      <dd>{details.reporter_name || "—"}</dd>
                    </div>
                    <div>
                      <dt>Ответственный (Dev)</dt>
                      <dd>{details.assignee_name || "Не назначен"}</dd>
                    </div>
                    <div>
                      <dt>Срок исправления</dt>
                      <dd>
                        {details.deadline ? (
                          <time dateTime={details.deadline}>
                            {date.format(new Date(details.deadline))}
                          </time>
                        ) : (
                          "Не установлен"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Дата создания</dt>
                      <dd>
                        <time dateTime={details.created_at}>
                          {dateTime.format(new Date(details.created_at))}
                        </time>
                      </dd>
                    </div>
                  </dl>
                </aside>
              </div>
            </>
          )}
        </>
      )}
    </main>
  );
}

export default function TicketDetailsPage() {
  const { user } = useAuth();
  const { projectId, ticketId } = useParams();

  if (!user) return <Navigate to="/login" replace />;
  if (!projectId || !ticketId) return <Navigate to="/tickets" replace />;

  return (
    <div className={shell.createTicketContainer}>
      <Header user={user} ticketProjectId={projectId} />
      <div className={shell.container}>
        <SideMenu type={user.role} />
        <TicketContent
          key={`${user.id}:${projectId}:${ticketId}`}
          user={user}
          projectId={projectId}
          ticketId={ticketId}
        />
      </div>
    </div>
  );
}
