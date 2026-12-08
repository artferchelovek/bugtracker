import type { TicketPriority } from "../../logic/ticket.ts";
import styles from "./TicketPriorityBadge.module.css";
import { ticketPriorities } from "./ticketPriorities.ts";

export default function TicketPriorityBadge({
  priority,
}: {
  priority: TicketPriority;
}) {
  const { label, icon } = ticketPriorities[priority];
  const code = priority.split("_")[0];

  return (
    <span className={styles.badge} data-priority={code} title={label}>
      <span className="material-symbols-outlined" aria-hidden="true">
        {icon}
      </span>
      {code}
    </span>
  );
}
