import { api } from "./api.ts";
import type { User } from "./auth.ts";
import type { GitHubRepository } from "./github.ts";

interface ProjectBase {
  id: string;
  name: string;
  contact_email: string | null;
  tech_stack: string | null;
  owner_id: string;
  owner_name: string;
  owner_login?: string | null;
  is_in_my_list: boolean;
  open_tickets_count: number;
  github_repository?: GitHubRepository | null;
}

export interface Project extends ProjectBase {
  can_access?: boolean;
  components_count: number;
  releases_count: number;
  environments_count: number;
}

interface NamedProjectItem {
  id: string;
  name: string;
}

interface ProjectRelease {
  id: string;
  version_tag: string;
  is_released: boolean;
}

interface ProjectDetailsDeveloper extends Omit<User, "role"> {
  role: string;
  active_tickets_count: number | string | null;
}

export interface ProjectDetails extends ProjectBase {
  components: NamedProjectItem[];
  releases: ProjectRelease[];
  environments: NamedProjectItem[];
  developers: ProjectDetailsDeveloper[];
}

export type ProjectSection = keyof Pick<
  ProjectDetails,
  "developers" | "components" | "environments" | "releases"
>;

export type ProjectDeveloper = Pick<User, "id" | "full_name" | "email">;

export const project = {
  addToMyList: async (id: string) => {
    await api.post(`/software/${id}/my-list`);
  },

  create: async (data: {
    name: string;
    contact_email: string | null;
    tech_stack: string | null;
    developer_ids?: string[];
    github_repository_id?: number;
  }) => {
    const response = await api.post<Project>("/software", data);
    return response.data;
  },

  getDevelopers: async (signal?: AbortSignal) => {
    const response = await api.get<ProjectDeveloper[]>("/software/developers", {
      signal,
    });
    return response.data;
  },

  updateDevelopers: async (id: string, developerIds: string[]) => {
    const response = await api.put<ProjectDetailsDeveloper[]>(
      `/software/${id}/developers`,
      { developer_ids: developerIds },
    );
    return response.data;
  },

  addComponent: async (id: string, name: string) => {
    const response = await api.post<NamedProjectItem>(
      `/software/${id}/components`,
      { name },
    );
    return response.data;
  },

  addEnvironment: async (id: string, name: string) => {
    const response = await api.post<NamedProjectItem>(
      `/software/${id}/environments`,
      { name },
    );
    return response.data;
  },

  addRelease: async (id: string, versionTag: string) => {
    const response = await api.post<ProjectRelease>(
      `/software/${id}/releases`,
      { version_tag: versionTag },
    );
    return response.data;
  },

  deleteItem: async (
    projectId: string,
    section: ProjectSection,
    itemId: string,
  ) => {
    await api.delete(`/software/${projectId}/${section}/${itemId}`);
  },

  getMyProjects: async () => {
    return await api
      .get<Project[]>("/software", {
        params: {
          my_only: true,
        },
      })
      .then((res) => {
        return res.data;
      });
  },

  getAllProjects: async (search?: string, signal?: AbortSignal) => {
    return await api
      .get<Project[]>("/software", {
        params: {
          my_only: false,
          search: search || undefined,
        },
        signal,
      })
      .then((res) => {
        return res.data;
      });
  },

  getProjectById: async (id: string, signal?: AbortSignal) => {
    return await api
      .get<ProjectDetails>(`/software/${id}`, { signal })
      .then((res) => res.data);
  },
};
