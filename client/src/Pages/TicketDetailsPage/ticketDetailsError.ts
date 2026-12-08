import { isAxiosError } from "axios";

export function ticketDetailsError(error: unknown, fallback: string) {
  if (!isAxiosError<{ detail?: string; message?: string }>(error))
    return fallback;

  return (
    error.response?.data?.detail || error.response?.data?.message || fallback
  );
}
