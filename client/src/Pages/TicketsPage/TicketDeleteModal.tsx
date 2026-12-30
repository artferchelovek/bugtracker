import { useEffect, useRef, useState } from "react";
import Button from "../../Components/Button/Button.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import { ticket, type TicketListItem } from "../../logic/ticket.ts";
import { ticketDetailsError } from "../TicketDetailsPage/ticketDetailsError.ts";
import styles from "./TicketsPage.module.css";

export default function TicketDeleteModal({
  eligible,
  skipped,
  onClose,
  onComplete,
}: {
  eligible: TicketListItem[];
  skipped: { row: TicketListItem; reason: string }[];
  onClose: () => void;
  onComplete: (removed: Set<string>, errors: Map<string, string>) => void;
}) {
  const [processed, setProcessed] = useState<number>();
  const deleting = processed !== undefined;
  const operation = useRef<AbortController | null>(null);

  useEffect(() => () => operation.current?.abort(), []);

  async function removeTickets() {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setProcessed(0);
    const removed = new Set<string>();
    const errors = new Map<string, string>();
    for (const row of eligible) {
      try {
        await ticket.remove(row.software_id, row.id);
        removed.add(row.id);
      } catch (error) {
        errors.set(
          row.id,
          ticketDetailsError(error, "Не удалось удалить тикет."),
        );
      }
      if (controller.signal.aborted) return;
      setProcessed(removed.size + errors.size);
    }
    onComplete(removed, errors);
  }

  return (
    <Modal
      title="Удалить выбранные тикеты?"
      onClose={onClose}
      onCancel={(event) => {
        if (deleting) event.preventDefault();
      }}
    >
      <p>Тикеты и их вложения будут удалены без возможности восстановления.</p>
      <div className={styles.deleteList}>
        <h3>Будут удалены ({eligible.length})</h3>
        <ul>
          {eligible.map((row) => (
            <li key={row.id}>
              #{row.id.slice(0, 8).toUpperCase()} · {row.title}
            </li>
          ))}
        </ul>
        {skipped.length > 0 && (
          <>
            <h3>Будут пропущены ({skipped.length})</h3>
            <ul>
              {skipped.map(({ row, reason }) => (
                <li key={row.id}>
                  #{row.id.slice(0, 8).toUpperCase()} · {row.title}
                  <small>{reason}</small>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className={styles.selectionActions}>
        <Button
          autoFocus
          variant="secondary"
          disabled={deleting}
          onClick={onClose}
        >
          Отмена
        </Button>
        <Button data-delete disabled={deleting} onClick={removeTickets}>
          {deleting
            ? `Обработано ${processed} из ${eligible.length}`
            : `Удалить (${eligible.length})`}
        </Button>
      </div>
    </Modal>
  );
}
