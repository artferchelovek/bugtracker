import { api } from "./api.ts";

export interface TicketComment {
  id: string;
  author_id: string;
  author_name: string;
  author_role: "Tester" | "Developer" | "";
  text: string;
  reactions: Record<string, number>;
  created_at: string;
  updated_at: string | null;
}

const commentsPath = (projectId: string, ticketId: string) =>
  `/software/${projectId}/tickets/${ticketId}/comments`;

export const ticketComments = {
  async add(projectId: string, ticketId: string, text: string) {
    const response = await api.post<TicketComment>(
      commentsPath(projectId, ticketId),
      { text },
    );
    return response.data;
  },
  async edit(projectId: string, ticketId: string, id: string, text: string) {
    const response = await api.put<TicketComment>(
      `${commentsPath(projectId, ticketId)}/${id}`,
      { text },
    );
    return response.data;
  },
  async remove(projectId: string, ticketId: string, id: string) {
    await api.delete(`${commentsPath(projectId, ticketId)}/${id}`);
  },
  async react(
    projectId: string,
    ticketId: string,
    id: string,
    emoji: string,
    remove: boolean,
  ) {
    const response = await api.post<TicketComment>(
      `${commentsPath(projectId, ticketId)}/${id}/reactions`,
      {
        emoji,
        remove,
      },
    );
    return response.data;
  },
};
