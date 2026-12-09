import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import { useAuth } from "../../logic/authContext.ts";
import { isAdmin } from "../../logic/auth.ts";
import { accountErrorMessage } from "../../logic/accountError.ts";
import AccountLayout from "./AccountLayout.tsx";
import styles from "./AuthPage.module.css";

export default function AuthPage() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      const user = await signIn(
        String(fields.get("login")).trim(),
        String(fields.get("password")),
      );
      navigate(isAdmin(user) ? "/admin" : "/", { replace: true });
    } catch (error) {
      setError(
        accountErrorMessage(
          error,
          "Не удалось войти. Проверьте логин и пароль.",
        ),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AccountLayout title="Вход">
      <form className={styles.stack} onSubmit={handleLogin}>
        <div className={styles.field}>
          <label htmlFor="login">Имя пользователя</label>
          <input
            id="login"
            name="login"
            autoComplete="username"
            placeholder="ivanov"
            required
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Входим…" : "Войти"}
        </Button>
      </form>
      <p className={styles.footer}>
        <Link className={styles.link} to="/forgot-password">
          Забыли пароль?
        </Link>
      </p>
    </AccountLayout>
  );
}
