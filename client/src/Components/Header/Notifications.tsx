import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { Link } from "react-router";
import { isAxiosError } from "axios";
import {
  notifications,
  type NotificationInbox,
  type TicketNotification,
} from "../../logic/notifications.ts";
import Button from "../Button/Button.tsx";
import Modal from "../Modal/Modal.tsx";
import styles from "./Notifications.module.css";

const mobile = window.matchMedia("(max-width: 800px)");
const dateTime = new Intl.DateTimeFormat("ru", {
  dateStyle: "short",
  timeStyle: "short",
});

function subscribeToWidth(update: () => void) {
  mobile.addEventListener("change", update);
  return () => mobile.removeEventListener("change", update);
}

function loadError(error: unknown) {
  if (
    isAxiosError<{ code?: string }>(error) &&
    error.response?.data?.code === "notification_access_check_unavailable"
  ) {
    return "Не удалось проверить доступ к репозиториям GitHub.";
  }
  return "Не удалось загрузить уведомления.";
}

export default function Notifications() {
  const isMobile = useSyncExternalStore(subscribeToWidth, () => mobile.matches);
  const [open, setOpen] = useState(false);
  const [inbox, setInbox] = useState<NotificationInbox & { offset: number }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const load = useCallback(async (offset = 0, countOnly = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");

    try {
      const page = await notifications.getInbox(offset, controller.signal);
      if (controller.signal.aborted) return;
      setInbox((previous) => {
        if (countOnly && previous) {
          return { ...previous, unread_count: page.unread_count };
        }
        if (offset === 0 || !previous) return { ...page, offset };
        const ids = new Set(previous.items.map((item) => item.id));
        return {
          ...page,
          offset,
          items: [
            ...previous.items,
            ...page.items.filter((item) => !ids.has(item.id)),
          ],
        };
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        if (offset === 0) setInbox(undefined);
        setError(loadError(error));
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setLoading(false);
      }
    }
  }, []);

  const refresh = useEffectEvent(() => {
    if (!document.hidden && !request.current) {
      // Keep the user's place while they are reading older pages.
      void load(0, open && !!inbox?.offset);
    }
  });

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      request.current?.abort();
      request.current = null;
    };
  }, [load]);

  useEffect(() => {
    if (!open || isMobile) return;
    function closeOutside(event: Event) {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open, isMobile]);

  function close() {
    setOpen(false);
    toggle.current?.focus();
  }

  async function openTicket(event: MouseEvent, item: TicketNotification) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    setOpen(false);
    if (item.read_at) return;

    request.current?.abort();
    request.current = null;
    setLoading(false);

    try {
      await notifications.markRead(item.id);
      const readAt = new Date().toISOString();
      setInbox((current) => {
        if (
          !current ||
          !current.items.some((entry) => entry.id === item.id && !entry.read_at)
        ) {
          return current;
        }
        return {
          ...current,
          unread_count:
            current.unread_count === null
              ? null
              : Math.max(0, current.unread_count - 1),
          items: current.items.map((entry) =>
            entry.id === item.id ? { ...entry, read_at: readAt } : entry,
          ),
        };
      });
    } catch {
      // The ticket link still works. Keep the notification unread for a retry.
    }
  }

  const count = inbox?.unread_count;
  const hasUnread =
    count == null ? inbox?.items.some((item) => !item.read_at) : count > 0;
  const label = hasUnread
    ? count == null
      ? "Есть непрочитанные уведомления"
      : `Уведомления, непрочитанных: ${count}`
    : "Уведомления";
  const nextOffset = inbox?.next_offset;
  const content = (
    <div className={styles.inbox} aria-busy={loading}>
      {inbox?.items.map((item) => (
        <Link
          key={item.id}
          className={styles.item}
          to={`/tickets/${item.software_id}/${item.ticket_id}`}
          onClick={(event) => void openTicket(event, item)}
        >
          <span className={styles.event}>
            {!item.read_at && (
              <span
                className={styles.dot}
                aria-label="Не прочитано"
                role="img"
              />
            )}
            {item.type === "ticket_assigned"
              ? "Вам назначен тикет"
              : "Новый тикет"}
          </span>
          <strong>{item.ticket_title}</strong>
          <span className={styles.details}>
            {item.project_name}
            <time dateTime={item.created_at}>
              {dateTime.format(new Date(item.created_at))}
            </time>
          </span>
        </Link>
      ))}
      {error && <p role="alert">{error}</p>}
      {loading && !inbox?.items.length && <p role="status">Загрузка…</p>}
      {!loading && !error && !inbox?.items.length && nextOffset === null && (
        <p>Пока нет уведомлений.</p>
      )}
      {(error || nextOffset != null) && (
        <Button
          variant="secondary"
          disabled={loading}
          onClick={() => void load(nextOffset ?? 0)}
        >
          {error ? "Повторить" : "Показать ещё"}
        </Button>
      )}
    </div>
  );

  return (
    <div
      className={styles.container}
      ref={container}
      onKeyDown={(event) => {
        if (open && !isMobile && event.key === "Escape") close();
      }}
    >
      <button
        ref={toggle}
        type="button"
        className={styles.toggle}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open && !isMobile ? panelId : undefined}
        onClick={() => {
          setOpen(!open);
          if (!open) void load();
        }}
      >
        <span className="material-symbols-outlined" aria-hidden="true">
          notifications
        </span>
        {hasUnread && (
          <span className={styles.badge} aria-hidden="true">
            {count == null ? null : count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      {open &&
        (isMobile ? (
          <Modal title="Уведомления" onClose={close}>
            {content}
            <Button variant="secondary" onClick={close}>
              Закрыть
            </Button>
          </Modal>
        ) : (
          <section
            className={styles.panel}
            id={panelId}
            aria-label="Уведомления"
          >
            <h2>Уведомления</h2>
            {content}
          </section>
        ))}
    </div>
  );
}
