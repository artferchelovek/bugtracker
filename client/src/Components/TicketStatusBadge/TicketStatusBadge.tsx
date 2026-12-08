import type { TicketStatus } from "../../logic/ticket.ts";
import styles from "./TicketStatusBadge.module.css";

const statusLabels: Record<TicketStatus, string> = {
  OPEN: "Открыт",
  IN_PROGRESS: "В работе",
  READY_FOR_TEST: "Готов к проверке",
  REJECTED: "Отклонён",
  REOPENED: "Переоткрыт",
  CLOSED: "Закрыт",
  DRAFT: "Черновик",
};

export default function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span className={styles.badge} data-status={status}>
      {statusLabels[status]}
    </span>
  );
}
