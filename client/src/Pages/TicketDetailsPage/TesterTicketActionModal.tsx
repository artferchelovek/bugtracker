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

const titles = {
  accept: "Принять исправления",
  return: "Вернуть на доработку",
  acceptRejection: "Принять отклонение",
  reopen: "Переоткрыть тикет",
};

export type TesterTicketAction = keyof typeof titles;

export default function TesterTicketActionModal({
  action,
  details,
  onAttachmentsAdded,
  onUpdated,
  onClose,
}: {
  action: TesterTicketAction;
  details: TicketDetails;
  onAttachmentsAdded: (attachments: TicketAttachment[]) => void;
  onUpdated: (updated: TicketDetails) => void;
  onClose: () => void;
}) {
  const acceptingFix = action === "accept";
  const needsReason = action === "return" || action === "reopen";
  const { software_id: projectId, id: ticketId } = details;
  const title = titles[action];
  const [releases, setReleases] = useState<TicketOptions["releases"]>();
  const [releaseError, setReleaseError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!acceptingFix) return;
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
  }, [acceptingFix, projectId, loadAttempt]);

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
    if (acceptingFix && !releases?.some(({ id }) => id === releaseId)) {
      setError("Выберите релиз исправления.");
      return;
    }
    if (needsReason && !reason) {
      setError(
        action === "reopen"
          ? "Укажите причину переоткрытия."
          : "Опишите, что нужно доработать.",
      );
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (action === "return" && files.length) {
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

      switch (action) {
        case "accept":
          onUpdated(await ticket.acceptFix(projectId, ticketId, releaseId));
          break;
        case "return":
          onUpdated(await ticket.returnForRework(projectId, ticketId, reason));
          break;
        case "acceptRejection":
          onUpdated(await ticket.acceptRejection(projectId, ticketId));
          break;
        case "reopen":
          onUpdated(await ticket.reopen(projectId, ticketId, reason));
          break;
      }
    } catch (error) {
      setError(ticketDetailsError(error, "Не удалось изменить статус тикета."));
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
        className={`${styles.developerForm}${action === "return" ? ` ${styles.rejectionForm}` : ""}`}
        onSubmit={submit}
      >
        <fieldset disabled={saving}>
          {acceptingFix && (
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
          )}
          {action === "acceptRejection" && (
            <p>Тикет «{details.title}» будет закрыт.</p>
          )}
          {needsReason && (
            <label>
              {action === "reopen"
                ? "Причина переоткрытия"
                : "Причина возврата"}
              <textarea
                name="reason"
                placeholder={
                  action === "reopen"
                    ? "Почему тикет нужно открыть снова?"
                    : "Что нужно доработать? Укажите шаги проверки."
                }
                rows={3}
                required
                autoFocus
              />
            </label>
          )}
          {action === "return" && (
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
            disabled={saving || (acceptingFix && !releases?.length)}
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
