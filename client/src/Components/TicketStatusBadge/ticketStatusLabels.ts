import type { TicketStatus } from "../../logic/ticket.ts";

export const ticketStatusLabels: Record<TicketStatus, string> = {
  OPEN: "Открыт",
  IN_PROGRESS: "В работе",
  READY_FOR_TEST: "Готов к проверке",
  REJECTED: "Отклонён",
  REOPENED: "Переоткрыт",
  CLOSED: "Закрыт",
  DRAFT: "Черновик",
};
