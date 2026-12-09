import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import {
  accountErrorCode,
  accountErrorMessage,
} from "../../logic/accountError.ts";
import { auth } from "../../logic/auth.ts";
import AccountLayout from "./AccountLayout.tsx";
import styles from "./AuthPage.module.css";

export default function RegistrationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token");
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [invalidToken, setInvalidToken] = useState<string>();
  const [error, setError] = useState("");

  async function completeRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || pending) return;
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      await auth.completeRegistration({
        token,
        first_name: String(fields.get("first_name")).trim(),
        last_name: String(fields.get("last_name")).trim(),
        login: String(fields.get("login")).trim(),
        position: String(fields.get("position")).trim(),
        password: String(fields.get("password")),
      });
      setCompleted(true);
      navigate("/registration", { replace: true });
    } catch (error) {
      if (accountErrorCode(error) === "invalid_token") {
        setInvalidToken(token);
      } else {
        setError(
          accountErrorMessage(
            error,
            "Не удалось создать аккаунт. Проверьте поля и попробуйте ещё раз.",
          ),
        );
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <AccountLayout title="Завершение регистрации">
      {completed ? (
        <>
          <p className={styles.notice} role="status">
            Аккаунт создан. Войдите с новым логином и паролем.
          </p>
          <Link className={styles.primaryLink} to="/login" replace>
            Войти
          </Link>
        </>
      ) : (
        <>
          {!token || invalidToken === token ? (
            <p className={styles.error} role="alert">
              Ссылка недействительна. Попросите администратора отправить новое
              приглашение.
            </p>
          ) : (
            <form
              key={token}
              className={styles.stack}
              onSubmit={completeRegistration}
            >
              <div className={styles.pair}>
                <div className={styles.field}>
                  <label htmlFor="last-name">Фамилия</label>
                  <input
                    id="last-name"
                    name="last_name"
                    autoComplete="family-name"
                    maxLength={100}
                    required
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="first-name">Имя</label>
                  <input
                    id="first-name"
                    name="first_name"
                    autoComplete="given-name"
                    maxLength={100}
                    required
                  />
                </div>
              </div>
              <div className={styles.field}>
                <label htmlFor="login">Логин</label>
                <input
                  id="login"
                  name="login"
                  autoComplete="username"
                  minLength={3}
                  maxLength={100}
                  required
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="position">Должность</label>
                <input
                  id="position"
                  name="position"
                  autoComplete="organization-title"
                  maxLength={150}
                  required
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="password">Пароль</label>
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
                {pending ? "Создаём аккаунт…" : "Создать аккаунт"}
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
