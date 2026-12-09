import { useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import Header from "../../Components/Header/Header.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import { accountErrorMessage } from "../../logic/accountError.ts";
import { admin, roleLabels, type UserUpdate } from "../../logic/admin.ts";
import type { User } from "../../logic/auth.ts";
import { useAuth } from "../../logic/authContext.ts";
import fields from "../AuthPage/AuthPage.module.css";
import { InviteUserForm, ManualUserForm } from "./AdminUserForms.tsx";
import styles from "./AdminPage.module.css";

const editableFields = [
  {
    name: "full_name",
    label: "ФИО",
    minLength: 2,
    maxLength: 200,
    type: "text",
  },
  { name: "login", label: "Логин", minLength: 3, maxLength: 100, type: "text" },
  {
    name: "email",
    label: "Email",
    minLength: undefined,
    maxLength: 200,
    type: "email",
  },
  {
    name: "position",
    label: "Должность",
    minLength: undefined,
    maxLength: 150,
    type: "text",
  },
] as const;

function UserEditor({
  user,
  onClose,
  onUpdated,
}: {
  user: User;
  onClose: () => void;
  onUpdated: (user: User) => void;
}) {
  const [draft, setDraft] = useState(() => ({
    full_name: user.full_name ?? "",
    login: user.login ?? "",
    email: user.email ?? "",
    position: user.position ?? "",
  }));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const changes: UserUpdate = {};
  for (const { name } of editableFields) {
    const value = draft[name].trim();
    if (value !== (user[name] ?? "").trim()) changes[name] = value;
  }
  const changed = Object.keys(changes).length > 0;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !changed) return;
    setPending(true);
    setError("");
    try {
      onUpdated(await admin.updateUser(user.id, changes));
    } catch (error) {
      const message = isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      setError(
        accountErrorMessage(
          error,
          message || "Не удалось сохранить пользователя.",
        ),
      );
      setPending(false);
    }
  }

  return (
    <Modal
      title="Редактировать пользователя"
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <form className={fields.stack} onSubmit={save}>
        {editableFields.map(({ name, label, type, maxLength, minLength }) => (
          <label className={fields.field} key={name}>
            {label}
            <input
              name={name}
              value={draft[name]}
              onChange={(event) =>
                setDraft({ ...draft, [name]: event.target.value })
              }
              type={type}
              maxLength={maxLength}
              minLength={minLength}
              required={
                name === "full_name" ||
                name === "login" ||
                (name === "email" && Boolean(user.email))
              }
              autoComplete="off"
              disabled={pending}
            />
          </label>
        ))}
        {error && (
          <p className={fields.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button type="submit" disabled={pending || !changed}>
            {pending ? "Сохраняем…" : "Сохранить"}
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Отменить
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminPage() {
  const { user: currentUser, signOut, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>();
  const [loadError, setLoadError] = useState(false);
  const [editingUser, setEditingUser] = useState<User>();

  useEffect(() => {
    let active = true;
    void admin.getUsers().then(
      ({ data }) => {
        if (!active) return;
        setUsers((current) =>
          current
            ? [
                ...data.filter(
                  (row) => !current.some(({ id }) => id === row.id),
                ),
                ...current,
              ]
            : data,
        );
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  function addUser(user: User) {
    setUsers((current) => [
      ...(current ?? []).filter(({ id }) => id !== user.id),
      user,
    ]);
  }

  return (
    <div className={styles.admin}>
      <Header
        showWorkspace={false}
        onSignOut={() => {
          signOut();
          navigate("/login", { replace: true });
        }}
      />
      <main className={styles.main}>
        <h1 className={fields.title}>Пользователи</h1>
        <div className={styles.dashboard}>
          <section
            className={`${styles.panel} ${styles.tablePanel}`}
            aria-label="Список пользователей"
          >
            {loadError && (
              <p className={styles.message} role="alert">
                Не удалось загрузить список пользователей.
              </p>
            )}
            {users?.length ? (
              <>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Имя</th>
                      <th scope="col">Логин</th>
                      <th scope="col">Роль</th>
                      <th scope="col">Должность</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td>{user.full_name}</td>
                        <td>{user.login}</td>
                        <td>
                          <span className={styles.role} data-role={user.role}>
                            {roleLabels[user.role] ?? user.role}
                          </span>
                        </td>
                        <td>
                          {user.position || "—"}{" "}
                          <button
                            className={styles.editLink}
                            type="button"
                            onClick={() => setEditingUser(user)}
                            aria-label={`Редактировать пользователя: ${user.full_name}`}
                          >
                            Изменить
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className={styles.userCards}>
                  {users.map((user) => (
                    <li className={styles.userCard} key={user.id}>
                      <div className={styles.userHeading}>
                        <strong>{user.full_name}</strong>
                        <span className={styles.role} data-role={user.role}>
                          {roleLabels[user.role] ?? user.role}
                        </span>
                      </div>
                      <p className={styles.userLogin}>
                        {user.login}
                        {user.position ? ` · ${user.position}` : ""}
                      </p>
                      <button
                        className={styles.editLink}
                        type="button"
                        onClick={() => setEditingUser(user)}
                        aria-label={`Редактировать пользователя: ${user.full_name}`}
                      >
                        Редактировать
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              !loadError && (
                <p className={styles.message} role="status">
                  {users
                    ? "Пользователей пока нет."
                    : "Загружаем пользователей…"}
                </p>
              )
            )}
          </section>
          <div className={`${styles.forms} ${fields.stack}`}>
            <InviteUserForm />
            <ManualUserForm onCreated={addUser} />
          </div>
        </div>
      </main>
      {editingUser && (
        <UserEditor
          key={editingUser.id}
          user={editingUser}
          onClose={() => setEditingUser(undefined)}
          onUpdated={(user) => {
            setUsers((current) =>
              current?.map((row) => (row.id === user.id ? user : row)),
            );
            setEditingUser(undefined);
            if (user.id === currentUser?.id)
              void refreshUser().catch(() => undefined);
          }}
        />
      )}
    </div>
  );
}
