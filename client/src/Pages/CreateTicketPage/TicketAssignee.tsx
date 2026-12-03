import { useState } from "react";
import type { TicketOptions } from "../../logic/ticket.ts";
import Button from "../../Components/Button/Button.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import styles from "./CreateTicketPage.module.css";

interface TicketAssigneeProps {
  developers: TicketOptions["developers"] | undefined;
  value: string;
  onChange: (id: string) => void;
}

export default function TicketAssignee({
  developers,
  value,
  onChange,
}: TicketAssigneeProps) {
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const assignee = developers?.find(({ id }) => id === value);

  return (
    <>
      <section className={styles.card}>
        <div className={styles.row}>
          <h2>НАЗНАЧИТЬ ОТВЕТСТВЕННОГО</h2>
        </div>
        <div className={styles.assignee}>
          <span className="material-symbols-outlined" aria-hidden="true">
            account_circle
          </span>
          <div>
            <p>{assignee?.full_name ?? "Не назначен"}</p>
            {assignee?.position && <small>{assignee.position}</small>}
          </div>
          {assignee && (
            <button
              className={styles.iconButton}
              type="button"
              aria-label="Снять назначение"
              onClick={() => onChange("")}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>
        <div className={styles.actions}>
          <Button
            disabled={!developers?.length}
            onClick={() => setAssigneeOpen(true)}
          >
            {assignee ? "Изменить" : "Назначить"}
          </Button>
        </div>
      </section>
      {assigneeOpen && (
        <Modal
          title="Назначить ответственного"
          onClose={() => setAssigneeOpen(false)}
        >
          <div className={styles.assigneeOptions}>
            {developers?.map((developer) => (
              <Button
                key={developer.id}
                variant="secondary"
                onClick={() => {
                  onChange(developer.id);
                  setAssigneeOpen(false);
                }}
              >
                {developer.full_name}
              </Button>
            ))}
          </div>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setAssigneeOpen(false)}>
              Закрыть
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
