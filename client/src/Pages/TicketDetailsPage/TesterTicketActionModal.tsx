import { useEffect, useState, type FormEvent } from "react";
import Button from "../../Components/Button/Button.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import {
  ticket,
  type TicketAttachment,
  type TicketDetails,
  type TicketOptions,
} from "../../logic/ticket.ts";
import { isSupportedTicketAttachment } from "../../logic/ticketAttachmentFiles.ts";
import TicketAttachments from "../CreateTicketPage/TicketAttachments.tsx";
import { ticketDetailsError } from "./ticketDetailsError.ts";
import styles from "./TicketDetailsPage.module.css";

export default function TesterTicketActionModal({
  action,
  details,
  onAttachmentsAdded,
  onUpdated,
  onClose,
}: {
  action: "accept" | "return";
  details: TicketDetails;
  onAttachmentsAdded: (attachments: TicketAttachment[]) => void;
  onUpdated: (updated: TicketDetails) => void;
  onClose: () => void;
}) {
  const accepting = action === "accept";
  const { software_id: projectId, id: ticketId } = details;
  const title = accepting ? "Принять исправления" : "Вернуть на доработку";
  const [releases, setReleases] = useState<TicketOptions["releases"]>();
  const [releaseError, setReleaseError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!accepting) return;
    const controller = new AbortController();
    ticket
      .getOptions(projectId, controller.signal)
      .then(({ releases }) => {
        if (!controller.signal.aborted) setReleases(releases);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setReleaseError("Не удалось загрузить список релизов.");
      });
    return () => controller.abort();
  }, [accepting, projectId, loadAttempt]);

  function addFiles(list: FileList | null) {
    if (!list || saving) return;
    const incoming = Array.from(list);
    const valid = incoming.filter(
      (file) => file.size > 0 && isSupportedTicketAttachment(file),
    );
    setFiles((current) => [...current, ...valid]);
    setFileError(
      valid.length < incoming.length
        ? "Проверьте формат и размер файлов. Максимум 25 МБ на файл."
        : "",
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const fields = new FormData(event.currentTarget);
    const releaseId = String(fields.get("release") ?? "");
    const reason = String(fields.get("reason") ?? "").trim();
    if (accepting ? !releases?.some(({ id }) => id === releaseId) : !reason) {
      setError(
        accepting
          ? "Выберите релиз исправления."
          : "Опишите, что нужно доработать.",
      );
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (!accepting && files.length) {
        try {
          const attachments = await ticket.attach(projectId, ticketId, files);
          setFiles([]);
          setUploadedFiles(true);
          onAttachmentsAdded(attachments);
        } catch (error) {
          setError(ticketDetailsError(error, "Не удалось прикрепить файлы."));
          return;
        }
      }

      const updated = accepting
        ? await ticket.acceptFix(projectId, ticketId, releaseId)
        : await ticket.returnForRework(projectId, ticketId, reason);
      onUpdated(updated);
    } catch (error) {
      setError(
        ticketDetailsError(
          error,
          accepting
            ? "Не удалось принять исправления."
            : "Не удалось вернуть тикет на доработку.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      onCancel={(event) => {
        if (saving) event.preventDefault();
        else onClose();
      }}
    >
      <form
        className={`${styles.developerForm}${accepting ? "" : ` ${styles.rejectionForm}`}`}
        onSubmit={submit}
      >
        <fieldset disabled={saving}>
          {accepting ? (
            <>
              <label>
                Релиз исправления
                <select
                  name="release"
                  required
                  disabled={!releases?.length}
                  autoFocus
                >
                  <option value="">Выберите релиз</option>
                  {releases?.map(({ id, version_tag }) => (
                    <option key={id} value={id}>
                      {version_tag}
                    </option>
                  ))}
                </select>
              </label>
              {releaseError && (
                <div className={styles.actions}>
                  <p className={styles.error} role="alert">
                    {releaseError}
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setReleaseError("");
                      setLoadAttempt((attempt) => attempt + 1);
                    }}
                  >
                    Повторить
                  </Button>
                </div>
              )}
              {!releases && !releaseError && (
                <p role="status">Загружаем релизы…</p>
              )}
              {releases?.length === 0 && (
                <p role="status">В проекте пока нет релизов.</p>
              )}
            </>
          ) : (
            <>
              <label>
                Причина возврата
                <textarea
                  name="reason"
                  placeholder="Что нужно доработать? Укажите шаги проверки."
                  rows={3}
                  required
                  autoFocus
                />
              </label>
              <TicketAttachments
                files={files}
                fileError={fileError}
                onAddFiles={addFiles}
                onRemoveFile={(index) => {
                  setFiles((current) =>
                    current.filter((_, position) => position !== index),
                  );
                  setFileError("");
                }}
              />
            </>
          )}
        </fieldset>
        {uploadedFiles && (
          <p className={styles.muted} role="status">
            Файлы уже прикреплены к тикету.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button
            type="submit"
            disabled={saving || (accepting && !releases?.length)}
          >
            {saving ? "Сохранение…" : title}
          </Button>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            Отменить
          </Button>
        </div>
      </form>
    </Modal>
  );
}
