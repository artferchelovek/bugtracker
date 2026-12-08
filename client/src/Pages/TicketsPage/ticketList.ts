import {
  ticket,
  type TicketListFilters,
  type TicketListItem,
} from "../../logic/ticket.ts";

const viewFilters = {
  created: { created_by_me: true },
  all: {},
  branches: {},
  assigned: { assigned_to_me: true },
  review: { status: "READY_FOR_TEST" },
  rejected: { status: "REJECTED" },
} satisfies Record<string, TicketListFilters>;

export type TicketView = keyof typeof viewFilters;

export async function loadTicketView(
  projectId: string,
  userId: string,
  view: TicketView,
  search: string,
  signal: AbortSignal,
) {
  const rows = await ticket.getAll(
    projectId,
    { ...viewFilters[view], search: search || undefined },
    signal,
  );

  if (view !== "branches" && view !== "rejected") return rows;

  const candidates =
    view === "branches" ? rows.filter((row) => row.fixes_count > 0) : rows;
  const matches: TicketListItem[] = [];

  for (let offset = 0; offset < candidates.length; offset += 6) {
    signal.throwIfAborted();
    const batch = candidates.slice(offset, offset + 6);
    const includesTicket = await Promise.all(
      batch.map(async (row) => {
        const { fixes, history } = await ticket.getActivity(
          projectId,
          row.id,
          signal,
        );

        if (view === "branches") {
          return fixes.some(
            (fix) => fix.developer_id === userId && fix.mr_commit_url,
          );
        }

        const latestRejection = history
          .filter(
            (entry) =>
              entry.field_changed === "status" &&
              entry.new_value === "REJECTED",
          )
          .sort(
            (left, right) =>
              Date.parse(right.changed_at) - Date.parse(left.changed_at),
          )[0];

        return latestRejection?.changed_by_id === userId;
      }),
    );

    matches.push(...batch.filter((_, index) => includesTicket[index]));
  }

  return matches;
}

function csvCell(value: string) {
  const safeValue = /^[\s\uFEFF]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value)
    ? `'${value}`
    : value;

  return `"${safeValue.replaceAll('"', '""')}"`;
}

export function ticketListCsv(rows: TicketListItem[]) {
  const cells = [
    [
      "ID",
      "Название",
      "Шаги воспроизведения",
      "Компонент",
      "Приоритет",
      "Статус",
      "Исполнитель",
    ],
    ...rows.map((row) => [
      row.id,
      row.title,
      row.steps_to_reproduce,
      row.component_name,
      row.priority,
      row.status,
      row.assignee_name ?? "",
    ]),
  ];

  return `\uFEFF${cells.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
