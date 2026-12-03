import { api } from "./api.ts";
import type { User } from "./auth.ts";

export interface Project {
  Id: string;
  Name: string;
  ContactEmail: string | null;
  TechStack: string | null;
  OwnerId: string;
  OwnerName: string;
  IsInMyList: boolean;
  ComponentsCount: number;
  ReleasesCount: number;
  EnvironmentsCount: number;
  OpenTicketsCount: number;
}

export type ProjectDeveloper = Pick<User, "Id" | "FullName">;

export const project = {
  create: async (
    data: Pick<Project, "Name" | "ContactEmail" | "TechStack"> & {
      DeveloperIds?: string[];
    },
  ) => {
    const response = await api.post<Project>("/Software", data);
    return response.data;
  },

  getDevelopers: async (signal?: AbortSignal) => {
    const response = await api.get<ProjectDeveloper[]>("/Software/developers", {
      signal,
    });
    return response.data;
  },

  getMyProjects: async () => {
    return await api
      .get<Project[]>("/Software", {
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
      .get<Project[]>("/Software", {
        params: {
          myOnly: false,
        },
      })
      .then((res) => {
        return res.data;
      });
  },
};
