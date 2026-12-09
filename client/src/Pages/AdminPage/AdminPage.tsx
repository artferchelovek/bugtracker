import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import Button from "../../Components/Button/Button.tsx";
import Header from "../../Components/Header/Header.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import { accountErrorMessage } from "../../logic/accountError.ts";
import { admin, roleLabels } from "../../logic/admin.ts";
import type { User } from "../../logic/auth.ts";
import { useAuth } from "../../logic/authContext.ts";
import fields from "../AuthPage/AuthPage.module.css";
import { InviteUserForm, ManualUserForm } from "./AdminUserForms.tsx";
import styles from "./AdminPage.module.css";

function PositionEditor({
  user,
  onClose,
  onUpdated,
}: {
  user: User;
  onClose: () => void;
  onUpdated: (user: User) => void;
}) {
  const [position, setPosition] = useState(user.position ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const changed = position.trim() !== (user.position ?? "");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !changed) return;
    setPending(true);
    setError("");
    try {
      onUpdated(await admin.updatePosition(user.id, position.trim()));
    } catch (error) {
      setError(accountErrorMessage(error, "Не удалось сохранить должность."));
      setPending(false);
    }
  }

  return (
    <Modal
      title="Изменить должность"
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <form className={fields.stack} onSubmit={save}>
        <p>{user.full_name}</p>
        <div className={fields.field}>
          <label htmlFor="edit-position">Должность</label>
          <input
            id="edit-position"
            value={position}
            onChange={(event) => setPosition(event.target.value)}
            maxLength={150}
          />
        </div>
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
  const { signOut } = useAuth();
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
                            aria-label={`Изменить должность: ${user.full_name}`}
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
                        aria-label={`Изменить должность: ${user.full_name}`}
                      >
                        Изменить должность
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
        <PositionEditor
          user={editingUser}
          onClose={() => setEditingUser(undefined)}
          onUpdated={(user) => {
            setUsers((current) =>
              current?.map((row) => (row.id === user.id ? user : row)),
            );
            setEditingUser(undefined);
          }}
        />
      )}
    </div>
  );
}
