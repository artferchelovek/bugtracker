import { useState } from "react";
import { Link, useNavigate } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import { ticketStatusLabels } from "../../Components/TicketStatusBadge/ticketStatusLabels.ts";
import type { User } from "../../logic/auth.ts";
import type { TicketListItem } from "../../logic/ticket.ts";
import { ticketActions } from "../../logic/ticketActions.ts";
import TicketCards, {
  TicketCheckbox,
  type TicketSelection,
} from "./TicketCards.tsx";
import TicketDeleteModal from "./TicketDeleteModal.tsx";
import { ticketHref, type TicketView } from "./ticketList.ts";
import styles from "./TicketsPage.module.css";

export default function TicketResults({
  tickets,
  user,
  view,
  onRemoved,
}: {
  tickets: TicketListItem[];
  user: User;
  view: TicketView;
  onRemoved: (ids: ReadonlySet<string>) => void;
}) {
  const navigate = useNavigate();
  const [ids, setIds] = useState(new Set<string>());
  const [errors, setErrors] = useState(new Map<string, string>());
  const [confirming, setConfirming] = useState(false);
  const [summary, setSummary] = useState("");
  const canSelect = user.role === "Tester" && user.is_active;
  const selected = tickets.filter((row) => ids.has(row.id));
  const eligible: TicketListItem[] = [];
  const skipped: { row: TicketListItem; reason: string }[] = [];
  const messages = new Map(errors);

  for (const row of selected) {
    if (ticketActions(user, row).delete) {
      eligible.push(row);
    } else {
      const reason =
        row.status === "DRAFT"
          ? "Удалить черновик может только автор."
          : `Тикет в статусе «${ticketStatusLabels[row.status]}» удалить нельзя.`;
      skipped.push({ row, reason });
      messages.set(row.id, reason);
    }
  }

  function changeSelection(next: Set<string>) {
    setIds(next);
    setSummary("");
    setErrors(
      (previous) => new Map([...previous].filter(([id]) => next.has(id))),
    );
  }

  function toggle(id: string) {
    const next = new Set(ids);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    changeSelection(next);
  }

  const selection: TicketSelection | undefined = canSelect
    ? { ids, messages, toggle }
    : undefined;
  const allSelected = selected.length === tickets.length;

  return (
    <>
      {canSelect && tickets.length > 0 && (
        <div className={styles.selectionActions}>
          <label>
            <input
              type="checkbox"
              checked={allSelected}
              ref={(input) => {
                if (input)
                  input.indeterminate = !allSelected && selected.length > 0;
              }}
              onChange={() =>
                changeSelection(
                  new Set(allSelected ? [] : tickets.map(({ id }) => id)),
                )
              }
            />
            Выбрать все
          </label>
          {selected.length > 0 && (
            <>
              <span>Выбрано: {selected.length}</span>
              <Button
                data-delete
                disabled={!eligible.length}
                onClick={() => setConfirming(true)}
              >
                Удалить {eligible.length}
                {skipped.length > 0 && ` из ${selected.length}`}
              </Button>
              <Button
                variant="secondary"
                onClick={() => changeSelection(new Set())}
              >
                Снять выделение
              </Button>
            </>
          )}
        </div>
      )}
      {summary && <p role="status">{summary}</p>}
      {confirming && (
        <TicketDeleteModal
          eligible={eligible}
          skipped={skipped}
          onClose={() => setConfirming(false)}
          onComplete={(removed, failures) => {
            setConfirming(false);
            setErrors(failures);
            setIds(
              new Set(
                selected
                  .filter((row) => !removed.has(row.id))
                  .map(({ id }) => id),
              ),
            );
            setSummary(
              `Удалено: ${removed.size}. Не удалено: ${selected.length - removed.size}.`,
            );
            if (removed.size) onRemoved(removed);
          }}
        />
      )}
      {tickets.length === 0 && !summary && <p role="status">Тикеты не найдены.</p>}

      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <colgroup>
            {selection && <col className={styles.selectionColumn} />}
            <col className={styles.summaryColumn} />
            <col className={styles.componentColumn} />
            <col className={styles.priorityColumn} />
            <col className={styles.statusColumn} />
            <col />
          </colgroup>
          <tbody>
            {tickets.map((ticket) => (
              <tr
                key={ticket.id}
                data-selected={selection?.ids.has(ticket.id)}
                onClick={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest("a, input")
                  )
                    return;
                  navigate(ticketHref(ticket), {
                    state: { ticketView: view },
                  });
                }}
              >
                {selection && (
                  <td
                    className={styles.input}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <TicketCheckbox row={ticket} selection={selection} />
                  </td>
                )}
                <td>
                  <div className={styles.names}>
                    <Link to={ticketHref(ticket)} state={{ ticketView: view }}>
                      {`${ticket.title.slice(0, 50)}${ticket.title.length > 50 ? ".." : ""}`}
                    </Link>
                    <span>
                      {`${ticket.steps_to_reproduce
                        .replace(/\r?\n/g, " → ")
                        .slice(
                          0,
                          50,
                        )}${ticket.steps_to_reproduce.length > 50 ? ".." : ""}`}
                    </span>
                    {selection?.messages.get(ticket.id) && (
                      <p className={styles.deleteIssue}>
                        {selection.messages.get(ticket.id)}
                      </p>
                    )}
                  </div>
                </td>
                <td className={styles.componentName}>
                  <div>{ticket.component_name}</div>
                </td>
                <td>
                  <TicketPriorityBadge priority={ticket.priority} />
                </td>
                <td>
                  <TicketStatusBadge status={ticket.status} />
                </td>
                <td className={styles.asigneeName}>
                  {ticket.assignee_name ? (
                    <span>
                      {ticket.assignee_name
                        .trim()
                        .replace(/^(\S+)\s+(\S).*$/u, "$1 $2.")}
                    </span>
                  ) : (
                    ""
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!!tickets.length && (
        <TicketCards tickets={tickets} view={view} selection={selection} />
      )}
    </>
  );
}
