import { useState } from "react";
import MobileDisclosure from "../../Components/MobileDisclosure/MobileDisclosure.tsx";
import { ticketAttachmentAccept } from "../../logic/ticketAttachmentFiles.ts";
import styles from "./CreateTicketPage.module.css";

interface TicketAttachmentsProps {
  files: File[];
  fileError: string;
  onAddFiles: (files: FileList | null) => void;
  onRemoveFile: (index: number) => void;
  collapsible?: boolean;
}

export default function TicketAttachments({
  files,
  fileError,
  onAddFiles,
  onRemoveFile,
  collapsible = false,
}: TicketAttachmentsProps) {
  const [expanded, setExpanded] = useState(false);
  const content = (
    <>
      <div className={styles.note}>
        <p>Примечание</p>
        <p>
          Есть проблемы, которые тяжело объяснить скриншотами, поэтому
          прикрепление логов опционально
        </p>
      </div>
      <label
        className={styles.dropzone}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          onAddFiles(event.dataTransfer.files);
        }}
      >
        <input
          type="file"
          multiple
          accept={ticketAttachmentAccept}
          aria-label="Прикрепить файлы"
          onChange={(event) => {
            onAddFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <span className="material-symbols-outlined" aria-hidden="true">
          upload
        </span>
        <span>Поддерживаются .log, .txt, .har, .png, .jpg (макс. 25 МБ)</span>
      </label>
      {fileError && (
        <p className={styles.error} role="alert">
          {fileError}
        </p>
      )}
      <div className={styles.row}>
        <h3>ПРИКРЕПЛЁННЫЕ ФАЙЛЫ ({files.length})</h3>
      </div>
      {files.map((file, index) => (
        <div className={styles.file} key={`${file.name}-${index}`}>
          <span className="material-symbols-outlined" aria-hidden="true">
            image
          </span>
          <div>
            <p>{file.name}</p>
            <small>{(file.size / (1024 * 1024)).toFixed(2)} МБ</small>
          </div>
          <button
            className={styles.iconButton}
            type="button"
            aria-label={`Убрать ${file.name}`}
            onClick={() => onRemoveFile(index)}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      ))}
    </>
  );
  return (
    <section className={styles.card}>
      {collapsible ? (
        <MobileDisclosure
          title="ЛОГИ И ВЛОЖЕНИЯ"
          titleId="ticket-attachments-title"
          expanded={expanded}
          onToggle={() => setExpanded(!expanded)}
        >
          {content}
        </MobileDisclosure>
      ) : (
        <>
          <div className={styles.row}>
            <h2>ЛОГИ И ВЛОЖЕНИЯ</h2>
          </div>
          {content}
        </>
      )}
    </section>
  );
}
