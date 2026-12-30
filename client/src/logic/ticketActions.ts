import type { User } from "./auth.ts";
import type { TicketListItem, TicketRejectionReason } from "./ticket.ts";

export const rejectionLabels: Record<TicketRejectionReason, string> = {
  NOT_A_BUG: "Не баг",
  CANNOT_REPRODUCE: "Баг не воспроизводится",
  DUPLICATE: "Дубликат",
  OUT_OF_SCOPE: "Вне рамок проекта",
};

export function ticketActions(
  user: User,
  details?: Pick<TicketListItem, "status" | "reporter_id" | "assignee_id">,
) {
  const status = details?.status;
  const tester = user.role === "Tester" && user.is_active;
  const developer = user.role === "Developer" && user.is_active;
  const ownDraft = status === "DRAFT" && details?.reporter_id === user.id;
  const editable =
    tester &&
    !!status &&
    status !== "CLOSED" &&
    (status !== "DRAFT" || ownDraft);
  const assignedToMe = details?.assignee_id === user.id;
  const open = status === "OPEN" || status === "REOPENED";
  const working =
    status === "IN_PROGRESS" && (!details?.assignee_id || assignedToMe);

  return {
    edit: editable,
    delete: editable && status !== "IN_PROGRESS",
    publish: tester && ownDraft,
    verify: tester && status === "READY_FOR_TEST",
    acceptRejection: tester && status === "REJECTED",
    reopen: tester && (status === "REJECTED" || status === "CLOSED"),
    take: developer && open,
    returnToWork: developer && status === "READY_FOR_TEST" && assignedToMe,
    submitFix: developer && working,
    reject: developer && (open || working),
  };
}
