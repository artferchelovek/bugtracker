import { Link } from "react-router";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import type { TicketListItem } from "../../logic/ticket.ts";
import { ticketHref, type TicketView } from "./ticketList.ts";
import styles from "./TicketsPage.module.css";

const date = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short" });

export default function TicketCards({
  tickets,
  view,
}: {
  tickets: TicketListItem[];
  view?: TicketView;
}) {
  return (
    <ul className={styles.mobileCards} aria-label="Тикеты проекта">
      {tickets.map((ticket) => {
        const deadline = ticket.deadline ? new Date(ticket.deadline) : null;
        return (
          <li key={ticket.id}>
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
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
