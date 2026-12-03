import { api } from "./api.ts";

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

export const project = {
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
