import { api } from "./api.ts";
import type { ProjectDetails } from "./project.ts";
import type { TicketComment } from "./ticketComments.ts";

export type TicketPriority =
  "P0_BLOCKER" | "P1_CRITICAL" | "P2_HIGH" | "P3_MEDIUM" | "P4_LOW";

export type TicketStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "READY_FOR_TEST"
  | "REJECTED"
  | "REOPENED"
  | "CLOSED"
  | "DRAFT";

export type TicketRejectionReason =
  | "NOT_A_BUG"
  | "CANNOT_REPRODUCE"
  | "DUPLICATE"
  | "OUT_OF_SCOPE";

export interface TicketListItem {
  id: string;
  title: string;
  steps_to_reproduce: string;
  status: TicketStatus;
  priority: TicketPriority;
  deadline: string | null;
  rejection_reason: TicketRejectionReason | null;
  status_reason_text: string | null;
  software_id: string;
  component_id: string;
  component_name: string;
  environment_id: string;
  environment_name: string;
  found_in_release_id: string;
  found_in_release_tag: string;
  fixed_in_release_id: string | null;
  fixed_in_release_tag: string | null;
  reporter_id: string;
  reporter_name: string;
  assignee_id: string | null;
  assignee_name: string | null;
  latest_fix_url: string | null;
  latest_verified_env_name: string | null;
  created_at: string;
  updated_at: string;
  fixes_count: number;
  comments_count: number;
  attachments_count: number;
}

export interface TicketListFilters {
  status?: TicketStatus;
  priority?: TicketPriority;
  component_id?: string;
  assignee_id?: string;
  reporter_id?: string;
  active_only?: boolean;
  overdue?: boolean;
  assigned_to_me?: boolean;
  created_by_me?: boolean;
  search?: string;
}

export interface TicketAttachment {
  id: string;
  file_name: string;
  file_size: number;
}

export interface TicketHistoryEntry {
  id: string;
  changed_by_id: string | null;
  changed_by_name: string | null;
  field_changed: string;
  old_value: string | null;
  new_value: string | null;
  changed_at: string;
}

export interface TicketDetails extends Omit<
  TicketListItem,
  "latest_fix_url" | "latest_verified_env_name" | "fixes_count" | "comments_count" | "attachments_count"
> {
  description: string;
  software_name: string;
  duplicate_of_id: string | null;
  duplicate_of_title: string | null;
  fixes: {
    id: string;
    developer_id: string;
    developer_name: string;
    mr_commit_url: string;
  }[];
  history: TicketHistoryEntry[];
  attachments: TicketAttachment[];
  comments: TicketComment[];
}

export interface TicketInput {
  title: string;
  description: string | null;
  steps_to_reproduce: string | null;
  component_id: string;
  environment_id: string;
  found_in_release_id: string;
  priority: TicketPriority;
  deadline: string | null;
  assignee_id: string | null;
  is_draft: boolean;
}

export type TicketUpdate = Omit<TicketInput, "is_draft">;

export type TicketFixInput = {
  verified_on_env_id: string;
} & (
  | { mr_commit_url: string; github_pull_request_number?: never }
  | { github_pull_request_number: number; mr_commit_url?: never }
);

export interface TicketRejectionInput {
  rejection_reason: TicketRejectionReason;
  reason_text: string;
  duplicate_of_id?: string;
}

export type TicketOptions = Pick<
  ProjectDetails,
  "components" | "environments" | "releases" | "developers"
>;

export const ticket = {
  async getOptions(projectId: string, signal: AbortSignal) {
    const response = await api.get<TicketOptions>(
      `/software/${projectId}/params`,
      { signal },
    );
    return response.data;
  },
  async create(projectId: string, input: TicketInput) {
    const response = await api.post<{ id: string }>(
      `/software/${projectId}/tickets`,
      input,
    );
    return response.data;
  },
  async attach(projectId: string, ticketId: string, files: File[]) {
    const body = new FormData();
    for (const file of files) body.append("Files", file);
    const response = await api.post<TicketAttachment[]>(
      `/software/${projectId}/tickets/${ticketId}/attachments`,
      body,
    );
    return response.data;
  },
  async publish(projectId: string, ticketId: string) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/publish`,
    );
    return response.data;
  },
  async takeInWork(projectId: string, ticketId: string) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/take`,
    );
    return response.data;
  },
  async submitFix(projectId: string, ticketId: string, input: TicketFixInput) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/submit-fix`,
      input,
    );
    return response.data;
  },
  async reject(
    projectId: string,
    ticketId: string,
    input: TicketRejectionInput,
  ) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/reject`,
      input,
    );
    return response.data;
  },
  async acceptFix(projectId: string, ticketId: string, releaseId: string) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/verify/close`,
      { fixed_in_release_id: releaseId },
    );
    return response.data;
  },
  async returnForRework(projectId: string, ticketId: string, reason: string) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/verify/return`,
      { reason_text: reason },
    );
    return response.data;
  },
  async acceptRejection(projectId: string, ticketId: string) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/verify/accept-rejection`,
    );
    return response.data;
  },
  async reopen(projectId: string, ticketId: string, reason: string) {
    const response = await api.post<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}/verify/reopen`,
      { reason_text: reason },
    );
    return response.data;
  },
  async getAll(
    projectId: string,
    params?: TicketListFilters,
    signal?: AbortSignal,
  ) {
    const response = await api.get<TicketListItem[]>(
      `/software/${projectId}/tickets`,
      { params, signal },
    );
    return response.data;
  },
  async getById(projectId: string, ticketId: string, signal: AbortSignal) {
    const response = await api.get<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}`,
      { signal },
    );
    return response.data;
  },
  async update(projectId: string, ticketId: string, input: TicketUpdate) {
    const response = await api.put<TicketDetails>(
      `/software/${projectId}/tickets/${ticketId}`,
      input,
    );
    return response.data;
  },
  async remove(projectId: string, ticketId: string) {
    await api.delete(`/software/${projectId}/tickets/${ticketId}`);
  },
  async getAttachment(projectId: string, ticketId: string, attachmentId: string, signal?: AbortSignal) {
    const response = await api.get<Blob>(
      `/software/${projectId}/tickets/${ticketId}/attachments/${attachmentId}`,
      { responseType: "blob", signal },
    );
    return response.data;
  },
};
