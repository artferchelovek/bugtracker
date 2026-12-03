import { api } from "./api.ts";
import type { ProjectDetails } from "./project.ts";

export type TicketPriority =
  "P0_BLOCKER" | "P1_CRITICAL" | "P2_HIGH" | "P3_MEDIUM" | "P4_LOW";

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
    await api.post(
      `/software/${projectId}/tickets/${ticketId}/attachments`,
      body,
    );
  },
  async publish(projectId: string, ticketId: string) {
    await api.post(`/software/${projectId}/tickets/${ticketId}/publish`);
  },
};
