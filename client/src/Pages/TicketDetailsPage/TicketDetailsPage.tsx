import { useEffect, useRef, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router";
import Button from "../../Components/Button/Button.tsx";
import Header from "../../Components/Header/Header.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import MobileDisclosure from "../../Components/MobileDisclosure/MobileDisclosure.tsx";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import navigation from "../../Components/SideMenu/SideMenu.module.css";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import { roleLabels } from "../../logic/admin.ts";
import type { User } from "../../logic/auth.ts";
import { useAuth } from "../../logic/authContext.ts";
import { githubErrorCode, githubUrl } from "../../logic/github.ts";
import {
  ticket,
  type TicketAttachment,
  type TicketDetails,
  type TicketStatus,
} from "../../logic/ticket.ts";
import shell from "../CreateTicketPage/CreateTicketPage.module.css";
import { ticketDetailsError } from "./ticketDetailsError.ts";
import { rejectionLabels, ticketActions } from "../../logic/ticketActions.ts";
import TicketEditor from "./TicketEditor.tsx";
import TicketEvidence from "./TicketEvidence.tsx";
import TicketDiscussion from "./TicketDiscussion.tsx";
import DeveloperTicketActionModal from "./DeveloperTicketActionModal.tsx";
import TesterTicketActionModal, {
  type TesterTicketAction,
} from "./TesterTicketActionModal.tsx";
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
  const navigate = useNavigate();
  const { state } = useLocation();
  const view = state?.ticketView;
  const listPath =
    typeof view === "string" && view !== "all"
      ? `/tickets?view=${encodeURIComponent(view)}`
      : "/tickets";
  const [details, setDetails] = useState<TicketDetails>();
  const [loadError, setLoadError] = useState("");
  const [githubAccessRequired, setGithubAccessRequired] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [editing, setEditing] = useState(false);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const [publishing, setPublishing] = useState(false);
  const [taking, setTaking] = useState(false);
  const [confirmTake, setConfirmTake] = useState(false);
  const [takeError, setTakeError] = useState("");
  const [developerAction, setDeveloperAction] = useState<"review" | "reject">();
  const [testerAction, setTesterAction] = useState<TesterTicketAction>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [metadataExpanded, setMetadataExpanded] = useState(false);
  const [evidenceExpanded, setEvidenceExpanded] = useState(false);

  useEffect(() => {
    function closeOutside(event: Event) {
      const menu = menuRef.current;
      if (
        menu?.open &&
        event.target instanceof Node &&
        !menu.contains(event.target)
      ) {
        menu.open = false;
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    ticket
      .getById(projectId, ticketId, controller.signal)
      .then((details) => {
        if (!controller.signal.aborted) setDetails(details);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setGithubAccessRequired(
            githubErrorCode(error) === "github_repository_access_required",
          );
          setLoadError(
            ticketDetailsError(error, "Не удалось загрузить тикет."),
          );
        }
      });
    return () => controller.abort();
  }, [projectId, ticketId]);

  async function publish() {
    if (publishing) return;
    setPublishing(true);
    setPublishError("");
    try {
      applyUpdate(await ticket.publish(projectId, ticketId));
    } catch (error) {
      setPublishError(
        ticketDetailsError(error, "Не удалось опубликовать тикет."),
      );
    } finally {
      setPublishing(false);
    }
  }

  async function takeInWork() {
    if (taking) return;
    setTaking(true);
    setTakeError("");
    try {
      const updated = await ticket.takeInWork(projectId, ticketId);
      applyUpdate(updated);
      setConfirmTake(false);
    } catch (error) {
      setTakeError(
        ticketDetailsError(error, "Не удалось взять тикет в работу."),
      );
    } finally {
      setTaking(false);
    }
  }

  async function deleteTicket() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await ticket.remove(projectId, ticketId);
      navigate(listPath, { replace: true });
    } catch (error) {
      setDeleteError(ticketDetailsError(error, "Не удалось удалить тикет."));
    } finally {
      setDeleting(false);
    }
  }

  function applyUpdate(updated: TicketDetails) {
    setDetails((current) => ({
      ...updated,
      comments: current?.comments ?? updated.comments,
    }));
  }

  function addAttachments(attachments: TicketAttachment[]) {
    setDetails(
      (current) =>
        current && {
          ...current,
          attachments: [...attachments, ...current.attachments],
        },
    );
  }

  const actions = ticketActions(user, details);
  const reassign =
    actions.take && !!details?.assignee_id && details.assignee_id !== user.id;
  const incompleteDraft =
    actions.publish &&
    (!details?.title.trim() ||
      !details.description.trim() ||
      !details.steps_to_reproduce.trim());
  const steps =
    details?.steps_to_reproduce.split(/\r?\n/).filter((line) => line.trim()) ??
    [];
  const fix = details?.fixes[0];
  const fixUrl = fix && githubUrl(fix.mr_commit_url);

  return (
    <main className={styles.main}>
      <Link to={listPath} className={styles.back}>
        <span className="material-symbols-outlined" aria-hidden="true">
          arrow_back
        </span>
        Все тикеты
      </Link>
      {!details ? (
        loadError ? (
          <div className={styles.section}>
            <p className={styles.error} role="alert">
              {loadError}
            </p>
            {githubAccessRequired && (
              <Link className={styles.back} to="/profile#github">
                Проверить подключение GitHub
              </Link>
            )}
          </div>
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
              {fixUrl && (
                <a
                  className={styles.back}
                  href={fixUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Открыть исправление в GitHub
                </a>
              )}
            </div>
            {!editing && (actions.edit || actions.reopen) && (
              <div className={styles.actions}>
                {actions.verify && (
                  <>
                    <Button onClick={() => setTesterAction("accept")}>
                      Принять исправления
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setTesterAction("return")}
                    >
                      Вернуть на доработку
                    </Button>
                  </>
                )}
                {actions.acceptRejection && (
                  <Button onClick={() => setTesterAction("acceptRejection")}>
                    Принять отклонение
                  </Button>
                )}
                {actions.reopen && (
                  <Button
                    variant={actions.acceptRejection ? "secondary" : "primary"}
                    onClick={() => setTesterAction("reopen")}
                  >
                    Переоткрыть тикет
                  </Button>
                )}
                {actions.publish && (
                  <Button
                    onClick={() => void publish()}
                    disabled={publishing || incompleteDraft}
                  >
                    {publishing ? "Публикация…" : "Опубликовать тикет"}
                  </Button>
                )}
                {actions.edit && (
                  <details
                    ref={menuRef}
                    className={styles.ticketMenu}
                    onKeyDown={(event) => {
                      if (event.key === "Escape" && event.currentTarget.open) {
                        event.preventDefault();
                        event.currentTarget.open = false;
                        event.currentTarget.querySelector("summary")?.focus();
                      }
                    }}
                  >
                    <summary aria-label="Действия с тикетом">
                      <span
                        className="material-symbols-outlined"
                        aria-hidden="true"
                      >
                        more_vert
                      </span>
                    </summary>
                    <div className={styles.ticketMenuOptions}>
                      <button
                        type="button"
                        disabled={publishing}
                        onClick={() => {
                          setPublishError("");
                          setEditing(true);
                        }}
                      >
                        <span
                          className="material-symbols-outlined"
                          aria-hidden="true"
                        >
                          edit
                        </span>
                        Редактировать
                      </button>
                      {actions.delete && (
                        <button
                          type="button"
                          disabled={publishing}
                          onClick={() => {
                            const menu = menuRef.current;
                            if (menu) {
                              menu.open = false;
                              menu.querySelector("summary")?.focus();
                            }
                            setDeleteError("");
                            setConfirmDelete(true);
                          }}
                        >
                          <span
                            className="material-symbols-outlined"
                            aria-hidden="true"
                          >
                            delete
                          </span>
                          Удалить
                        </button>
                      )}
                    </div>
                  </details>
                )}
              </div>
            )}
            {(actions.take ||
              actions.submitFix ||
              actions.reject ||
              actions.returnToWork) && (
              <div className={styles.actions}>
                {actions.take && (
                  <Button
                    disabled={taking}
                    onClick={() => {
                      if (reassign) {
                        setTakeError("");
                        setConfirmTake(true);
                      } else {
                        void takeInWork();
                      }
                    }}
                  >
                    {taking
                      ? "Переводим в работу…"
                      : reassign
                        ? "Переназначить на себя"
                        : "Взять в работу"}
                  </Button>
                )}
                {actions.submitFix && (
                  <Button onClick={() => setDeveloperAction("review")}>
                    Отправить на проверку
                  </Button>
                )}
                {actions.reject && (
                  <Button
                    disabled={taking}
                    variant="secondary"
                    onClick={() => setDeveloperAction("reject")}
                  >
                    Отклонить
                  </Button>
                )}
                {actions.returnToWork && (
                  <Button onClick={() => void takeInWork()} disabled={taking}>
                    {taking ? "Возвращаем…" : "Вернуть в работу"}
                  </Button>
                )}
              </div>
            )}
          </header>
          {incompleteDraft && !editing && (
            <p className={styles.muted}>
              Для публикации заполните название, описание и шаги воспроизведения
              в редакторе тикета.
            </p>
          )}
          {details.rejection_reason && (
            <section className={styles.card}>
              <h2>Причина отклонения</h2>
              <p>{rejectionLabels[details.rejection_reason]}</p>
              {details.status_reason_text && (
                <p className={styles.readout}>{details.status_reason_text}</p>
              )}
              {details.duplicate_of_id && (
                <Link
                  className={styles.back}
                  to={`/tickets/${projectId}/${details.duplicate_of_id}`}
                  state={state}
                >
                  Исходный тикет:{" "}
                  {details.duplicate_of_title || details.duplicate_of_id}
                </Link>
              )}
            </section>
          )}
          {details.status === "REOPENED" && details.status_reason_text && (
            <section className={styles.card}>
              <h2>Причина возврата</h2>
              <p className={styles.readout}>{details.status_reason_text}</p>
            </section>
          )}
          {publishError && (
            <p className={styles.error} role="alert">
              {publishError}
            </p>
          )}
          {takeError && !confirmTake && (
            <p className={styles.error} role="alert">
              {takeError}
            </p>
          )}
          {confirmTake && (
            <Modal
              title="Взять тикет в работу?"
              onClose={() => setConfirmTake(false)}
              onCancel={(event) => {
                if (taking) event.preventDefault();
              }}
            >
              <p>
                Сейчас тикет назначен на{" "}
                {details.assignee_name || "другого разработчика"}. Вы станете
                ответственным за тикет.
              </p>
              {takeError && (
                <p className={styles.error} role="alert">
                  {takeError}
                </p>
              )}
              <div className={styles.actions}>
                <Button
                  autoFocus
                  variant="secondary"
                  disabled={taking}
                  onClick={() => {
                    setTakeError("");
                    setConfirmTake(false);
                  }}
                >
                  Отмена
                </Button>
                <Button disabled={taking} onClick={() => void takeInWork()}>
                  {taking ? "Переводим в работу…" : "Взять в работу"}
                </Button>
              </div>
            </Modal>
          )}
          {confirmDelete && (
            <Modal
              title="Удалить тикет?"
              onClose={() => setConfirmDelete(false)}
              onCancel={(event) => {
                if (deleting) event.preventDefault();
                else setConfirmDelete(false);
              }}
            >
              <p>Тикет «{details.title}» будет удалён.</p>
              {deleteError && (
                <p className={styles.error} role="alert">
                  {deleteError}
                </p>
              )}
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                >
                  Отмена
                </Button>
                <Button disabled={deleting} onClick={() => void deleteTicket()}>
                  {deleting ? "Удаляем…" : "Удалить"}
                </Button>
              </div>
            </Modal>
          )}
          {testerAction && (
            <TesterTicketActionModal
              action={testerAction}
              details={details}
              onAttachmentsAdded={addAttachments}
              onClose={() => setTesterAction(undefined)}
              onUpdated={(updated) => {
                applyUpdate(updated);
                setTesterAction(undefined);
              }}
            />
          )}
          {developerAction && (
            <DeveloperTicketActionModal
              action={developerAction}
              details={details}
              onAttachmentsAdded={addAttachments}
              onClose={() => setDeveloperAction(undefined)}
              onUpdated={(updated) => {
                applyUpdate(updated);
                setDeveloperAction(undefined);
              }}
            />
          )}
          {editing ? (
            <TicketEditor
              details={details}
              onCancel={() => setEditing(false)}
              onSaved={(updated) => {
                applyUpdate(updated);
                setEditing(false);
              }}
            />
          ) : (
            <>
              <nav className={styles.sections} aria-label="Разделы тикета">
                <a href="#ticket-description">Описание проблемы</a>
                <a
                  href="#ticket-logs"
                  onClick={() => setEvidenceExpanded(true)}
                >
                  Логи и вложения
                  {details.attachments.length
                    ? ` (${details.attachments.length})`
                    : ""}
                </a>
                <a href="#ticket-history">История изменений</a>
                <a
                  href="#ticket-discussion"
                  className={styles.mobileSectionLink}
                >
                  Обсуждение
                </a>
              </nav>
              <div className={styles.columns}>
                <aside
                  className={`${styles.card} ${styles.metadataCard}`}
                  aria-labelledby="ticket-meta-title"
                >
                  <MobileDisclosure
                    title="Описание тикета"
                    titleId="ticket-meta-title"
                    expanded={metadataExpanded}
                    onToggle={() => setMetadataExpanded(!metadataExpanded)}
                  >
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
                      {details.fixed_in_release_tag && (
                        <div>
                          <dt>Релиз исправления</dt>
                          <dd>{details.fixed_in_release_tag}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Окружение</dt>
                        <dd>{details.environment_name || "—"}</dd>
                      </div>
                      <div>
                        <dt>Автор ({roleLabels.Tester})</dt>
                        <dd>{details.reporter_name || "—"}</dd>
                      </div>
                      <div>
                        <dt>Ответственный ({roleLabels.Developer})</dt>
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
                  </MobileDisclosure>
                </aside>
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
                    <TicketEvidence
                      details={details}
                      expanded={evidenceExpanded}
                      onToggle={() => setEvidenceExpanded(!evidenceExpanded)}
                    />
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
      <div className={`${shell.container} ${navigation.withNavigation}`}>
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
