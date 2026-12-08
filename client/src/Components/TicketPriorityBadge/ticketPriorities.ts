import type { TicketPriority } from "../../logic/ticket.ts";

export const ticketPriorities: Record<
  TicketPriority,
  { label: string; icon: string }
> = {
  P0_BLOCKER: { label: "Блокирующий", icon: "vertical_align_top" },
  P1_CRITICAL: { label: "Критический", icon: "expand_less" },
  P2_HIGH: { label: "Высокий", icon: "remove" },
  P3_MEDIUM: { label: "Средний", icon: "expand_more" },
  P4_LOW: { label: "Низкий", icon: "vertical_align_bottom" },
};
