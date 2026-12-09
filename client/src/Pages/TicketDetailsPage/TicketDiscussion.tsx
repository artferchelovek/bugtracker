import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Button from "../../Components/Button/Button.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import type { User } from "../../logic/auth.ts";
import type { TicketDetails } from "../../logic/ticket.ts";
import {
  ticketComments,
  type TicketComment,
} from "../../logic/ticketComments.ts";
import { ticketDetailsError } from "./ticketDetailsError.ts";
import styles from "./TicketDiscussion.module.css";

const heart = "❤️";
const textLimit = 4000;
const dateTime = new Intl.DateTimeFormat("ru", {
  dateStyle: "short",
  timeStyle: "short",
});
const roleLabels = { Tester: "Тестировщик", Developer: "Разработчик", "": "" };

function quoteComment(comment: TicketComment) {
  const { body } = readComment(comment.text);
  const excerpt = body.replace(/\s+/g, " ").trim();
  const author = comment.author_name.replace(/\s+/g, " ").trim() || "Участник";
  return `> ${author.slice(0, 100)}\n> ${excerpt.slice(0, 200)}${excerpt.length > 200 ? "…" : ""}\n\n`;
}

function readComment(text: string) {
  const [quoted, ...body] = text.split("\n\n");
  if (
    !body.length ||
    !quoted.split("\n").every((line) => line.startsWith("> "))
  ) {
    return { body: text };
  }
  return { quote: quoted.replace(/^> /gm, ""), body: body.join("\n\n") };
}

function readLikedComments(key: string) {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(stored)) {
      return new Set(
        stored.filter((value): value is string => typeof value === "string"),
      );
    }
  } catch {
    // Reactions still work for the current page when storage is unavailable.
  }
  return new Set<string>();
}

function Icon({ name }: { name: string }) {
  return (
    <span className="material-symbols-outlined" aria-hidden="true">
      {name}
    </span>
  );
}

export default function TicketDiscussion({
  details,
  user,
  onCommentsChange,
}: {
  details: TicketDetails;
  user: User;
  onCommentsChange: (
    update: (comments: TicketComment[]) => TicketComment[],
  ) => void;
}) {
  const [sortNewest, setSortNewest] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<TicketComment>();
  const [editing, setEditing] = useState<{ id: string; text: string }>();
  const [deleting, setDeleting] = useState<TicketComment>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ id?: string; message: string }>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const canWrite = user.role === "Tester" || user.role === "Developer";
  const { id: ticketId, software_id: projectId, comments } = details;
  const likesKey = `ticketCommentLikes:${user.id}:${projectId}:${ticketId}`;
  const [likedComments, setLikedComments] = useState(() =>
    readLikedComments(likesKey),
  );
  const quote = replyTo ? quoteComment(replyTo) : "";
  const availableLength = textLimit - quote.length;
  const tooLong = text.trim().length > availableLength;
  const ordered = comments.toSorted((left, right) => {
    const difference =
      Date.parse(left.created_at) - Date.parse(right.created_at);
    return sortNewest ? -difference : difference;
  });

  function rememberReaction(commentId: string, liked: boolean) {
    const updated = new Set(likedComments);
    if (liked) updated.add(commentId);
    else updated.delete(commentId);
    setLikedComments(updated);
    try {
      localStorage.setItem(likesKey, JSON.stringify([...updated]));
    } catch {
      // The local state still preserves the toggle until the discussion closes.
    }
  }

  async function mutate(
    action: () => Promise<void>,
    fallback: string,
    id?: string,
  ) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (error) {
      setError({ id, message: ticketDetailsError(error, fallback) });
    } finally {
      setBusy(false);
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || tooLong) return;
    void mutate(async () => {
      const created = await ticketComments.add(
        projectId,
        ticketId,
        quote + text.trim(),
      );
      onCommentsChange((current) => [...current, created]);
      setText("");
      setReplyTo(undefined);
    }, "Не удалось отправить комментарий.");
  }

  function replace(updated: TicketComment) {
    onCommentsChange((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing?.text.trim()) return;
    void mutate(
      async () => {
        replace(
          await ticketComments.edit(
            projectId,
            ticketId,
            editing.id,
            editing.text.trim(),
          ),
        );
        setEditing(undefined);
      },
      "Не удалось сохранить комментарий.",
      editing.id,
    );
  }

  function remove() {
    if (!deleting) return;
    const { id } = deleting;
    setDeleting(undefined);
    void mutate(
      async () => {
        await ticketComments.remove(projectId, ticketId, id);
        onCommentsChange((current) => current.filter((item) => item.id !== id));
        rememberReaction(id, false);
        setEditing((current) => (current?.id === id ? undefined : current));
        setReplyTo((current) => (current?.id === id ? undefined : current));
      },
      "Не удалось удалить комментарий.",
      id,
    );
  }

  function renderComment(comment: TicketComment): ReactNode {
    const own = comment.author_id === user.id;
    const likes = comment.reactions[heart] ?? 0;
    const liked = likes > 0 && likedComments.has(comment.id);
    const { quote, body } = readComment(comment.text);
    const isEditing = editing?.id === comment.id;

    return (
      <li key={comment.id}>
        <article className={quote ? styles.reply : styles.comment}>
          {quote && (
            <span className={styles.replyArrow}>
              <Icon name="reply" />
            </span>
          )}
          <div className={styles.commentHeader}>
            <div className={styles.author}>
              <span className={styles.avatar}>
                <Icon name="account_circle" />
              </span>
              <div>
                <strong>{comment.author_name || "Участник"}</strong>
                {own && <span className={styles.selfBadge}>Вы</span>}
                <time dateTime={comment.created_at}>
                  {dateTime.format(new Date(comment.created_at))}
                  {comment.updated_at && " · изменено"}
                </time>
              </div>
            </div>
            {comment.author_role && (
              <span className={styles.role}>
                {roleLabels[comment.author_role]}
              </span>
            )}
          </div>
          <div className={styles.message}>
            {isEditing ? (
              <form className={styles.editForm} onSubmit={saveEdit}>
                <textarea
                  aria-label="Текст комментария"
                  maxLength={textLimit}
                  rows={3}
                  value={editing.text}
                  disabled={busy}
                  onChange={(event) =>
                    setEditing({ id: comment.id, text: event.target.value })
                  }
                />
                <div className={styles.actions}>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setEditing(undefined);
                      setError(undefined);
                    }}
                  >
                    Отмена
                  </Button>
                  <Button type="submit" disabled={busy || !editing.text.trim()}>
                    Сохранить
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <div className={styles.bubble}>
                  {quote && (
                    <blockquote className={styles.quote}>{quote}</blockquote>
                  )}
                  <p>{body}</p>
                </div>
                <div className={styles.actions}>
                  {canWrite && (
                    <button
                      type="button"
                      title="Ответить"
                      aria-label="Ответить"
                      disabled={busy}
                      onClick={() => {
                        setReplyTo(comment);
                        inputRef.current?.focus();
                      }}
                    >
                      <Icon name="reply" />
                    </button>
                  )}
                  {(canWrite || likes > 0) && (
                    <button
                      type="button"
                      className={styles.heart}
                      aria-pressed={liked}
                      aria-label={`Нравится: ${likes}`}
                      disabled={busy || !canWrite}
                      onClick={() =>
                        void mutate(
                          async () => {
                            replace(
                              await ticketComments.react(
                                projectId,
                                ticketId,
                                comment.id,
                                heart,
                                liked,
                              ),
                            );
                            rememberReaction(comment.id, !liked);
                          },
                          "Не удалось обновить реакцию.",
                          comment.id,
                        )
                      }
                    >
                      <Icon name="favorite" />
                      {likes > 0 && <span>{likes}</span>}
                    </button>
                  )}
                  {own && canWrite && (
                    <>
                      <button
                        type="button"
                        className={styles.pencil}
                        title="Редактировать"
                        aria-label="Редактировать комментарий"
                        disabled={busy}
                        onClick={() => {
                          setError(undefined);
                          setEditing({ id: comment.id, text: comment.text });
                        }}
                      >
                        <Icon name="edit" />
                      </button>
                      <button
                        type="button"
                        title="Удалить"
                        aria-label="Удалить комментарий"
                        disabled={busy}
                        onClick={() => setDeleting(comment)}
                      >
                        <Icon name="delete" />
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
            {error?.id === comment.id && (
              <p className={styles.error} role="alert">
                {error.message}
              </p>
            )}
          </div>
        </article>
      </li>
    );
  }

  return (
    <section
      id="ticket-discussion"
      className={styles.discussion}
      aria-labelledby="discussion-title"
    >
      <div className={styles.heading}>
        <h2 id="discussion-title">Обсуждение</h2>
        <label className={styles.sort}>
          Сортировка:
          <select
            value={sortNewest ? "new" : "old"}
            onChange={(event) => setSortNewest(event.target.value === "new")}
          >
            <option value="old">сначала старые</option>
            <option value="new">сначала новые</option>
          </select>
        </label>
      </div>
      {canWrite && (
        <form className={styles.form} onSubmit={add}>
          <label htmlFor="ticket-comment" className={styles.author}>
            <span className={styles.avatar}>
              <Icon name={replyTo ? "reply" : "account_circle"} />
            </span>
            {replyTo
              ? `Ответ для: ${replyTo.author_name || "участник"}`
              : "Оставить комментарий"}
          </label>
          <textarea
            id="ticket-comment"
            ref={inputRef}
            placeholder="Введите комментарий"
            maxLength={availableLength}
            value={text}
            disabled={busy}
            onChange={(event) => setText(event.target.value)}
          />
          {tooLong && (
            <p className={styles.error} role="status">
              Сократите ответ до {availableLength} символов, чтобы он поместился
              вместе с цитатой.
            </p>
          )}
          {error && !error.id && (
            <p className={styles.error} role="alert">
              {error.message}
            </p>
          )}
          <div className={styles.actions}>
            {replyTo && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setReplyTo(undefined)}
              >
                Отменить ответ
              </Button>
            )}
            <Button type="submit" disabled={busy || !text.trim() || tooLong}>
              {replyTo ? "Ответить" : "Отправить"}
            </Button>
          </div>
        </form>
      )}
      {!comments.length ? (
        <p className={styles.empty}>Комментариев пока нет.</p>
      ) : (
        <ul className={styles.list}>{ordered.map(renderComment)}</ul>
      )}
      {deleting && (
        <Modal
          title="Удалить комментарий?"
          onClose={() => setDeleting(undefined)}
          onCancel={() => setDeleting(undefined)}
        >
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setDeleting(undefined)}>
              Отмена
            </Button>
            <Button onClick={remove}>Удалить</Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
