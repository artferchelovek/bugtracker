import type { TicketPriority } from "../../logic/ticket.ts";
import styles from "./CreateTicketPage.module.css";

const priorities = [
  ["P0_BLOCKER", "Блокирующий", "vertical_align_top"],
  ["P1_CRITICAL", "Критический", "expand_less"],
  ["P2_HIGH", "Высокий", "remove"],
  ["P3_MEDIUM", "Средний", "expand_more"],
  ["P4_LOW", "Низкий", "vertical_align_bottom"],
] as const;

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
      {priorities.map(([value, name, icon], index) => (
        <label key={value} className={styles.priority}>
          <input
            type="radio"
            name="priority"
            value={value}
            checked={priority === value}
            onChange={() => onChange(value)}
          />
          <span>{name}</span>
          <span className={styles.badge} data-priority={index}>
            <span className="material-symbols-outlined" aria-hidden="true">
              {icon}
            </span>
            P{index}
          </span>
        </label>
      ))}
    </section>
  );
}
