import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import { accountErrorMessage } from "../../logic/accountError.ts";
import { auth } from "../../logic/auth.ts";
import AccountLayout from "./AccountLayout.tsx";
import styles from "./AuthPage.module.css";

export default function ForgotPasswordPage() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      await auth.forgotPassword(String(fields.get("email")).trim());
      setSent(true);
    } catch (error) {
      setError(
        accountErrorMessage(
          error,
          "Не удалось отправить запрос. Попробуйте ещё раз.",
        ),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AccountLayout title="Восстановление пароля">
      {sent ? (
        <p className={styles.notice} role="status">
          Если аккаунт существует, мы отправили письмо со ссылкой для смены
          пароля.
        </p>
      ) : (
        <form className={styles.stack} onSubmit={sendLink}>
          <div className={styles.field}>
            <label htmlFor="email">Email аккаунта</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              maxLength={200}
              required
            />
          </div>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Отправляем…" : "Отправить ссылку"}
          </Button>
        </form>
      )}
      <p className={styles.footer}>
        <Link className={styles.link} to="/login">
          Ко входу
        </Link>
      </p>
    </AccountLayout>
  );
}
