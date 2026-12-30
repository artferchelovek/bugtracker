import { api } from "./api.ts";

export interface TicketNotification {
  id: string;
  ticket_id: string;
  software_id: string;
  ticket_title: string;
  project_name: string;
  type: "ticket_assigned" | "ticket_created";
  created_at: string;
  read_at: string | null;
}

export interface NotificationInbox {
  unread_count: number | null;
  items: TicketNotification[];
  next_offset: number | null;
}

// A ticket link can remount the header before the read request finishes.
const pendingReads = new Map<string, Promise<void>>();

export const notifications = {
  async getInbox(offset: number, signal: AbortSignal) {
    await Promise.allSettled(pendingReads.values());
    const { data } = await api.get<NotificationInbox>("/notifications", {
      params: { offset, limit: 20 },
      signal,
    });
    return data;
  },

  markRead(id: string) {
    const pending = pendingReads.get(id);
    if (pending) return pending;

    const request = api
      .put(`/notifications/${id}/read`)
      .then(() => undefined)
      .finally(() => pendingReads.delete(id));
    pendingReads.set(id, request);
    return request;
  },
};
