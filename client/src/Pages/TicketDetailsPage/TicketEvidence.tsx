import { useState } from "react";
import MobileDisclosure from "../../Components/MobileDisclosure/MobileDisclosure.tsx";
import {
  ticket,
  type TicketAttachment,
  type TicketDetails,
} from "../../logic/ticket.ts";
import styles from "./TicketDetailsPage.module.css";

const previewLimit = 64 * 1024;
const sizeFormat = new Intl.NumberFormat("ru", { maximumFractionDigits: 1 });
const isLog = (file: TicketAttachment) =>
  /\.(log|txt|har)$/i.test(file.file_name);

export default function TicketEvidence({
  details,
  expanded,
  onToggle,
}: {
  details: TicketDetails;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [preview, setPreview] = useState<{
    fileId: string;
    text: string;
    truncated: boolean;
  }>();
  const [pendingId, setPendingId] = useState<string>();
  const [error, setError] = useState("");
  const { software_id: projectId, id: ticketId, attachments } = details;
  const logs = attachments.filter(isLog);

  async function openFile(file: TicketAttachment, showPreview: boolean) {
    setPendingId(file.id);
    setError("");
    try {
      const blob = await ticket.getAttachment(projectId, ticketId, file.id);
      if (showPreview) {
        setPreview({
          fileId: file.id,
          text: await blob.slice(0, previewLimit).text(),
          truncated: blob.size > previewLimit,
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.file_name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setError(`Не удалось открыть «${file.file_name}».`);
    } finally {
      setPendingId(undefined);
    }
  }

  return (
    <section
      id="ticket-logs"
      className={styles.section}
      aria-labelledby="logs-title"
    >
      <MobileDisclosure
        title="Логи и вложения"
        titleId="logs-title"
        expanded={expanded}
        onToggle={onToggle}
      >
        {!attachments.length && (
          <p className={styles.muted}>Вложений пока нет.</p>
        )}
        {logs.map((file) => (
          <div className={styles.log} key={file.id}>
            <button
              type="button"
              className={styles.logButton}
              disabled={!!pendingId}
              aria-expanded={preview?.fileId === file.id}
              onClick={() =>
                preview?.fileId === file.id
                  ? setPreview(undefined)
                  : void openFile(file, true)
              }
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                description
              </span>
              {file.file_name}
              <span className="material-symbols-outlined" aria-hidden="true">
                {preview?.fileId === file.id ? "expand_less" : "expand_more"}
              </span>
            </button>
            {preview?.fileId === file.id && (
              <>
                <pre>{preview.text || "Файл пуст."}</pre>
                {preview.truncated && (
                  <p>Показано начало файла. Полный лог можно скачать.</p>
                )}
              </>
            )}
          </div>
        ))}
        {!!attachments.length && (
          <ul className={styles.files}>
            {attachments.map((file) => (
              <li key={file.id}>
                <button
                  type="button"
                  className={styles.file}
                  aria-label={`Скачать ${file.file_name}`}
                  disabled={!!pendingId}
                  onClick={() => void openFile(file, false)}
                >
                  <span
                    className={`material-symbols-outlined ${styles.filePreview}`}
                    aria-hidden="true"
                  >
                    {/\.(png|jpe?g)$/i.test(file.file_name)
                      ? "image"
                      : "attach_file"}
                  </span>
                  <span className={styles.fileInfo}>
                    <strong>{file.file_name}</strong>
                    <small>
                      {file.file_size < 1024
                        ? `${file.file_size} Б`
                        : `${sizeFormat.format(file.file_size / 1024)} КБ`}
                    </small>
                  </span>
                  <span
                    className="material-symbols-outlined"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {pendingId && <p role="status">Загрузка файла…</p>}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </MobileDisclosure>
    </section>
  );
}
