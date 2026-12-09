import { useState, type FormEvent } from "react";
import Button from "../../Components/Button/Button.tsx";
import { accountErrorMessage } from "../../logic/accountError.ts";
import { admin, roleLabels } from "../../logic/admin.ts";
import type { User } from "../../logic/auth.ts";
import fields from "../AuthPage/AuthPage.module.css";
import styles from "./AdminPage.module.css";

function RoleField({
  id,
  includeAdmin = false,
}: {
  id: string;
  includeAdmin?: boolean;
}) {
  return (
    <div className={fields.field}>
      <label htmlFor={id}>Роль</label>
      <select id={id} name="role" defaultValue="" required>
        <option value="" disabled>
          Выберите роль
        </option>
        <option value="Tester">{roleLabels.Tester}</option>
        <option value="Developer">{roleLabels.Developer}</option>
        {includeAdmin && <option value="Admin">{roleLabels.Admin}</option>}
      </select>
    </div>
  );
}

export function InviteUserForm() {
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");

  async function sendInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email")).trim();
    const role = data.get("role");
    if (role !== "Tester" && role !== "Developer" && role !== "Admin") return;

    setPending(true);
    setError("");
    setSentTo("");
    try {
      await admin.inviteUser(email, role);
      setSentTo(email);
      form.reset();
    } catch (error) {
      setError(accountErrorMessage(error, "Не удалось отправить приглашение."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className={`${styles.panel} ${fields.stack}`}
      aria-labelledby="invite-title"
    >
      <h2 id="invite-title">Пригласить пользователя</h2>
      <form className={fields.stack} onSubmit={sendInvitation}>
        <div className={fields.field}>
          <label htmlFor="invite-email">Email</label>
          <input
            id="invite-email"
            name="email"
            type="email"
            placeholder="name@example.com"
            maxLength={200}
            required
          />
        </div>
        <RoleField id="invite-role" includeAdmin />
        <Button type="submit" disabled={pending}>
          {pending ? "Отправляем…" : "Отправить приглашение"}
        </Button>
        {error && (
          <p className={fields.error} role="alert">
            {error}
          </p>
        )}
      </form>
      {sentTo && (
        <p className={fields.notice} role="status">
          Приглашение отправлено на <strong>{sentTo}</strong>. Ссылка действует
          24 часа.
        </p>
      )}
    </section>
  );
}

export function ManualUserForm({
  onCreated,
}: {
  onCreated: (user: User) => void;
}) {
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState("");

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const role = data.get("role");
    if (role !== "Tester" && role !== "Developer") return;

    setPending(true);
    setError("");
    setCreated(false);
    try {
      const { data: user } = await admin.createUser({
        full_name: String(data.get("full_name")).trim(),
        login: String(data.get("login")).trim(),
        password: String(data.get("password")),
        role,
      });
      onCreated(user);
      setCreated(true);
      form.reset();
    } catch (error) {
      setError(accountErrorMessage(error, "Не удалось создать пользователя."));
    } finally {
      setPending(false);
    }
  }

  return (
    <details className={styles.panel}>
      <summary>Создать вручную для тестов</summary>
      <form className={fields.stack} onSubmit={createUser}>
        <div className={fields.field}>
          <label htmlFor="manual-name">ФИО</label>
          <input
            id="manual-name"
            name="full_name"
            minLength={2}
            maxLength={200}
            required
          />
        </div>
        <div className={fields.field}>
          <label htmlFor="manual-login">Логин</label>
          <input
            id="manual-login"
            name="login"
            minLength={3}
            maxLength={100}
            required
          />
        </div>
        <div className={fields.field}>
          <label htmlFor="manual-password">Пароль</label>
          <input
            id="manual-password"
            name="password"
            type="password"
            minLength={6}
            autoComplete="new-password"
            required
          />
        </div>
        <RoleField id="manual-role" />
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Создаём…" : "Создать пользователя"}
        </Button>
        {error && (
          <p className={fields.error} role="alert">
            {error}
          </p>
        )}
        {created && (
          <p className={fields.notice} role="status">
            Тестовый пользователь создан.
          </p>
        )}
      </form>
    </details>
  );
}
