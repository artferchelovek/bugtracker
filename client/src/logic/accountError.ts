import { isAxiosError } from "axios";

const messages: Record<string, string> = {
  email_taken: "Этот email уже используется.",
  login_taken: "Этот логин уже используется.",
  invalid_password: "Проверьте длину пароля.",
  invalid_profile: "Проверьте имя, фамилию, логин и должность.",
  invalid_role: "Выберите допустимую роль.",
  invitation_unavailable: "Не удалось отправить письмо. Попробуйте позже.",
};

export function accountErrorCode(error: unknown) {
  return isAxiosError<{ code?: string }>(error)
    ? error.response?.data?.code
    : undefined;
}

export function accountErrorMessage(error: unknown, fallback: string) {
  if (isAxiosError(error) && error.response?.status === 429) {
    return "Слишком много попыток. Попробуйте позже.";
  }

  const code = accountErrorCode(error);
  return code && Object.hasOwn(messages, code) ? messages[code] : fallback;
}
