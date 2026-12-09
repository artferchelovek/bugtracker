import type { TicketStatus } from "../../logic/ticket.ts";
import styles from "./TicketStatusBadge.module.css";
import { ticketStatusLabels } from "./ticketStatusLabels.ts";

export default function TicketStatusBadge({
  status,
}: {
  status: TicketStatus;
}) {
  return (
    <span className={styles.badge} data-status={status}>
      {ticketStatusLabels[status]}
    </span>
  );
}
