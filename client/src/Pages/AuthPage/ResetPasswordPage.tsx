import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import {
  accountErrorCode,
  accountErrorMessage,
} from "../../logic/accountError.ts";
import { auth } from "../../logic/auth.ts";
import { useAuth } from "../../logic/authContext.ts";
import AccountLayout from "./AccountLayout.tsx";
import styles from "./AuthPage.module.css";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const token = params.get("token");
  const [pending, setPending] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [invalidToken, setInvalidToken] = useState<string>();
  const [error, setError] = useState("");

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || pending) return;
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      await auth.resetPassword(token, String(fields.get("password")));
      signOut();
      setUpdated(true);
      navigate("/reset-password", { replace: true });
    } catch (error) {
      if (accountErrorCode(error) === "invalid_token") {
        setInvalidToken(token);
      } else {
        setError(
          accountErrorMessage(
            error,
            "Не удалось сохранить пароль. Попробуйте ещё раз.",
          ),
        );
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <AccountLayout title="Новый пароль">
      {updated ? (
        <>
          <p className={styles.notice} role="status">
            Пароль обновлён. Войдите с новым паролем.
          </p>
          <Link className={styles.primaryLink} to="/login" replace>
            Войти
          </Link>
        </>
      ) : (
        <>
          {!token || invalidToken === token ? (
            <>
              <p className={styles.error} role="alert">
                Ссылка недействительна или её уже использовали.
              </p>
              <Link
                className={styles.primaryLink}
                to="/forgot-password"
                replace
              >
                Запросить новую ссылку
              </Link>
            </>
          ) : (
            <form
              key={token}
              className={styles.stack}
              onSubmit={updatePassword}
            >
              <div className={styles.field}>
                <label htmlFor="password">Новый пароль</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  maxLength={72}
                  aria-describedby="password-hint"
                  required
                />
                <p id="password-hint" className={styles.hint}>
                  Минимум 6 символов.
                </p>
              </div>
              {error && (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={pending}>
                {pending ? "Сохраняем…" : "Сохранить пароль"}
              </Button>
            </form>
          )}
          <p className={styles.footer}>
            <Link className={styles.link} to="/login">
              Ко входу
            </Link>
          </p>
        </>
      )}
    </AccountLayout>
  );
}
