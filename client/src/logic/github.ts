import { isAxiosError } from "axios";
import { api } from "./api.ts";

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  private: boolean;
}

export interface GitHubPullRequest {
  number: number;
  title: string;
  html_url: string;
  state: string;
  user: { id: number; login: string } | null;
}

export interface AttachedGitHubPullRequest {
  ticket_id: string;
  fix_id: string;
  url: string;
}

interface GitHubProjectPreview {
  repository: GitHubRepository;
  tech_stack: string;
}

export function githubErrorCode(error: unknown) {
  return isAxiosError<{ code?: string }>(error)
    ? error.response?.data?.code
    : undefined;
}

export function githubError(error: unknown, fallback: string) {
  switch (githubErrorCode(error)) {
    case "github_repository_access_required":
      return "Для этого проекта нужен доступ к репозиторию GitHub. Проверьте подключение аккаунта и права в GitHub.";
    case "github_relink_required":
      return "Подключите GitHub повторно в своём профиле.";
    case "github_not_configured":
      return "Интеграция GitHub пока не настроена на сервере.";
    case "github_unavailable":
      return "GitHub временно недоступен. Попробуйте позже.";
    default:
      return fallback;
  }
}

export function githubUrl(value: string) {
  if (!URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.origin === "https://github.com" && !url.username && !url.password
    ? url.href
    : undefined;
}

export const github = {
  async beginLink() {
    const { data } = await api.post<{ authorization_url: string }>(
      "/auth/github/link",
      undefined,
      {
        withCredentials: true,
      },
    );
    const authorization = githubUrl(data.authorization_url);
    if (
      !authorization ||
      new URL(authorization).pathname !== "/login/oauth/authorize"
    ) {
      throw new Error("Сервер вернул некорректный адрес авторизации GitHub.");
    }
    return authorization;
  },
  async unlink() {
    await api.delete("/auth/github/link");
  },
  async getRepositories(signal: AbortSignal) {
    const { data } = await api.get<GitHubRepository[]>("/github/repositories", {
      signal,
    });
    return data;
  },
  async getPreview(id: number, signal: AbortSignal) {
    const { data } = await api.get<GitHubProjectPreview>(
      `/github/repositories/${id}/project-preview`,
      { signal },
    );
    return data;
  },
  async bindRepository(projectId: string, repositoryId: number) {
    await api.put(`/software/${projectId}/github/repository`, {
      repository_id: repositoryId,
    });
  },
  async getPullRequests(projectId: string, page: number, signal: AbortSignal) {
    const { data } = await api.get<GitHubPullRequest[]>(
      `/software/${projectId}/github/pull-requests`,
      { params: { page }, signal },
    );
    return data;
  },
  async getMyPullRequests(projectId: string, signal: AbortSignal) {
    const { data } = await api.get<AttachedGitHubPullRequest[]>(
      `/software/${projectId}/github/my-pull-requests`,
      { signal },
    );
    return data;
  },
};
