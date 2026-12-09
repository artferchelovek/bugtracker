import type {
  TicketListFilters,
  TicketListItem,
  TicketOptions,
  TicketPriority,
  TicketStatus,
} from "../../logic/ticket.ts";

export interface TicketFilters {
  status?: TicketStatus | "active" | "";
  priority?: TicketPriority;
  componentId?: string;
  employee?: string;
  deadline?: "overdue" | "scheduled" | "none";
}

export interface TicketFilterOptions {
  components: TicketOptions["components"];
  assignees: { id: string; name: string }[];
  reporters: { id: string; name: string }[];
}

export function ticketFilterOptions(
  options: Pick<TicketOptions, "components" | "developers"> | undefined,
  rows: TicketListItem[],
): TicketFilterOptions {
  const components = new Map(
    options?.components.map(({ id, name }) => [id, name]),
  );
  const assignees = new Map(
    options?.developers.map(({ id, full_name }) => [id, full_name]),
  );
  const reporters = new Map<string, string>();

  for (const row of rows) {
    if (row.component_id && row.component_name)
      components.set(row.component_id, row.component_name);
    if (row.assignee_id && row.assignee_name)
      assignees.set(row.assignee_id, row.assignee_name);
    if (row.reporter_id && row.reporter_name)
      reporters.set(row.reporter_id, row.reporter_name);
  }

  const byName = (entries: Map<string, string>) =>
    Array.from(entries, ([id, name]) => ({ id, name })).sort((left, right) =>
      left.name.localeCompare(right.name, "ru"),
    );

  return {
    components: byName(components),
    assignees: byName(assignees),
    reporters: byName(reporters),
  };
}

export function buildTicketFilterParams(
  filters: TicketFilters,
): TicketListFilters {
  const [role, employeeId] = (filters.employee ?? "").split(":");
  return {
    status:
      filters.status && filters.status !== "active"
        ? filters.status
        : undefined,
    active_only: filters.status === "active" || undefined,
    priority: filters.priority,
    component_id: filters.componentId,
    assignee_id: role === "assignee" ? employeeId : undefined,
    reporter_id: role === "reporter" ? employeeId : undefined,
    overdue: filters.deadline === "overdue" || undefined,
  };
}

export function ticketOverview(rows: TicketListItem[], userId: string) {
  const counts = {
    active: 0,
    assigned: 0,
    inProgress: 0,
    review: 0,
    rejected: 0,
    blockers: 0,
  };

  for (const row of rows) {
    if (row.status === "CLOSED" || row.status === "DRAFT") continue;
    counts.active++;
    if (row.assignee_id === userId) {
      counts.assigned++;
      if (row.status === "IN_PROGRESS") counts.inProgress++;
    }
    if (row.status === "READY_FOR_TEST") counts.review++;
    if (row.status === "REJECTED") counts.rejected++;
    if (row.priority === "P0_BLOCKER") counts.blockers++;
  }

  return counts;
}
