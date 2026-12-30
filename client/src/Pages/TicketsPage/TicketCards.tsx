import { Link } from "react-router";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import type { TicketListItem } from "../../logic/ticket.ts";
import { ticketHref, type TicketView } from "./ticketList.ts";
import styles from "./TicketsPage.module.css";

const date = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short" });

export interface TicketSelection {
  ids: ReadonlySet<string>;
  messages: ReadonlyMap<string, string>;
  toggle: (id: string) => void;
}

export function TicketCheckbox({
  row,
  selection,
}: {
  row: TicketListItem;
  selection: TicketSelection;
}) {
  return (
    <input
      type="checkbox"
      aria-label={`Выбрать тикет «${row.title}»`}
      checked={selection.ids.has(row.id)}
      onChange={() => selection.toggle(row.id)}
    />
  );
}

export default function TicketCards({
  tickets,
  view,
  selection,
}: {
  tickets: TicketListItem[];
  view?: TicketView;
  selection?: TicketSelection;
}) {
  return (
    <ul className={styles.mobileCards} aria-label="Тикеты проекта">
      {tickets.map((ticket) => {
        const deadline = ticket.deadline ? new Date(ticket.deadline) : null;
        return (
          <li
            key={ticket.id}
            className={selection ? styles.selectableCard : undefined}
          >
            {selection && (
              <label className={styles.cardCheckbox}>
                <TicketCheckbox row={ticket} selection={selection} />
              </label>
            )}
            <Link
              className={styles.ticketCard}
              to={ticketHref(ticket)}
              state={view ? { ticketView: view } : undefined}
            >
              <strong>{ticket.title}</strong>
              <span className={styles.cardRow}>
                <TicketPriorityBadge priority={ticket.priority} />
                <TicketStatusBadge status={ticket.status} />
              </span>
              <span className={styles.cardRow}>
                {ticket.component_name && (
                  <span className={styles.mobileComponent}>
                    {ticket.component_name}
                  </span>
                )}
                {ticket.assignee_name && (
                  <span className={styles.cardMeta}>
                    {ticket.assignee_name}
                  </span>
                )}
              </span>
              {deadline && !Number.isNaN(deadline.getTime()) && (
                <time
                  dateTime={ticket.deadline ?? undefined}
                  className={styles.cardMeta}
                >
                  Срок до {date.format(deadline)}
                </time>
              )}
              {selection?.messages.get(ticket.id) && (
                <span className={styles.deleteIssue}>
                  {selection.messages.get(ticket.id)}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
