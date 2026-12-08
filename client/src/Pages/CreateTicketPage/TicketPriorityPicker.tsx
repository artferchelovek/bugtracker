import type { TicketPriority } from "../../logic/ticket.ts";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import { ticketPriorities } from "../../Components/TicketPriorityBadge/ticketPriorities.ts";
import styles from "./CreateTicketPage.module.css";

const priorities = Object.keys(ticketPriorities) as TicketPriority[];

interface TicketPriorityPickerProps {
  priority: TicketPriority;
  onChange: (priority: TicketPriority) => void;
}

export default function TicketPriorityPicker({
  priority,
  onChange,
}: TicketPriorityPickerProps) {
  return (
    <section className={styles.card} aria-labelledby="ticket-priority">
      <div className={styles.row}>
        <h2 id="ticket-priority">ПРИОРИТЕТ</h2>
      </div>
      {priorities.map((value) => (
        <label key={value} className={styles.priority}>
          <input
            type="radio"
            name="priority"
            value={value}
            checked={priority === value}
            onChange={() => onChange(value)}
          />
          <span>{ticketPriorities[value].label}</span>
          <TicketPriorityBadge priority={value} />
        </label>
      ))}
    </section>
  );
}
