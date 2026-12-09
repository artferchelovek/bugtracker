import { isAxiosError } from "axios";
import { githubError } from "../../logic/github.ts";

export function ticketDetailsError(error: unknown, fallback: string) {
  if (!isAxiosError<{ detail?: string; message?: string }>(error))
    return fallback;

  return githubError(
    error,
    error.response?.data?.detail || error.response?.data?.message || fallback,
  );
}
