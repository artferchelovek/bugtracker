import { ticketPriorities } from "../../Components/TicketPriorityBadge/ticketPriorities.ts";
import { ticketStatusLabels } from "../../Components/TicketStatusBadge/ticketStatusLabels.ts";
import type { TicketFilters } from "./ticketFilters.ts";
import type { TicketView } from "./ticketList.ts";

interface SavedFilters {
  view: TicketView;
  search: string;
  filters: TicketFilters;
}

export function readTicketFilters(key: string, view: TicketView) {
  const filters: TicketFilters = {};
  let search = "";
  try {
    const saved: Partial<SavedFilters> | null = JSON.parse(
      sessionStorage.getItem(key) ?? "null",
    );
    if (typeof saved?.search === "string") search = saved.search;
    const values = saved?.filters;
    if (!values) return { search, filters };

    const { status, priority, componentId, employee, deadline } = values;
    if (
      saved.view === view &&
      typeof status === "string" &&
      (status === "" ||
        status === "active" ||
        Object.hasOwn(ticketStatusLabels, status))
    ) {
      filters.status = status;
    }
    if (
      typeof priority === "string" &&
      Object.hasOwn(ticketPriorities, priority)
    ) {
      filters.priority = priority;
    }
    if (typeof componentId === "string" && componentId) {
      filters.componentId = componentId;
    }
    if (
      typeof employee === "string" &&
      /^(assignee|reporter):[^:]+$/.test(employee)
    ) {
      filters.employee = employee;
    }
    if (
      deadline === "overdue" ||
      deadline === "scheduled" ||
      deadline === "none"
    ) {
      filters.deadline = deadline;
    }
  } catch {
    // Storage can be disabled or contain an invalid saved value.
  }
  return { search, filters };
}

export function saveTicketFilters(key: string, state: SavedFilters) {
  try {
    sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // The list remains usable when storage is unavailable.
  }
}
