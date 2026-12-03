import { api } from "./api.ts";
import type { User } from "./auth.ts";

export interface Project {
  id: string;
  name: string;
  contact_email: string | null;
  tech_stack: string | null;
  owner_id: string;
  owner_name: string;
  is_in_my_list: boolean;
  components_count: number;
  releases_count: number;
  environments_count: number;
  open_tickets_count: number;
}

export type ProjectDeveloper = Pick<User, "id" | "full_name">;

export const project = {
  create: async (
    data: {
      Name: string;
      ContactEmail: string | null;
      TechStack: string | null;
      DeveloperIds?: string[];
    },
  ) => {
    const response = await api.post<Project>("/software", data);
    return response.data;
  },

  getDevelopers: async (signal?: AbortSignal) => {
    const response = await api.get<ProjectDeveloper[]>("/software/developers", {
      signal,
    });
    return response.data;
  },

  getMyProjects: async () => {
    return await api
      .get<Project[]>("/software", {
        params: {
          myOnly: true,
        },
      })
      .then((res) => {
        return res.data;
      });
  },

  getAllProjects: async () => {
    return await api
      .get<Project[]>("/software", {
        params: {
          myOnly: false,
        },
      })
      .then((res) => {
        return res.data;
      });
  },
};
