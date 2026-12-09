import { useEffect, useState, type FormEvent } from "react";
import Button from "../../Components/Button/Button.tsx";
import Modal from "../../Components/Modal/Modal.tsx";
import GitHubPullRequestPicker from "../../Components/GitHub/GitHubPullRequestPicker.tsx";
import type { GitHubPullRequest } from "../../logic/github.ts";
import { project } from "../../logic/project.ts";
import {
  ticket,
  type TicketAttachment,
  type TicketDetails,
  type TicketOptions,
  type TicketRejectionReason,
} from "../../logic/ticket.ts";
import { isSupportedTicketAttachment } from "../../logic/ticketAttachmentFiles.ts";
import TicketAttachments from "../CreateTicketPage/TicketAttachments.tsx";
import { ticketDetailsError } from "./ticketDetailsError.ts";
import styles from "./TicketDetailsPage.module.css";

const reasons: Record<TicketRejectionReason, string> = {
  NOT_A_BUG: "Не баг",
  CANNOT_REPRODUCE: "Баг не воспроизводится",
  DUPLICATE: "Дубликат",
  OUT_OF_SCOPE: "Вне рамок проекта",
};

const duplicateIdPattern =
  /(?:^|\/)([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\/?(?:[?#].*)?$/i;

export default function DeveloperTicketActionModal({
  action,
  details,
  onAttachmentsAdded,
  onUpdated,
  onClose,
}: {
  action: "review" | "reject";
  details: TicketDetails;
  onAttachmentsAdded: (attachments: TicketAttachment[]) => void;
  onUpdated: (updated: TicketDetails) => void;
  onClose: () => void;
}) {
  const isReview = action === "review";
  const projectId = details.software_id;
  const [environments, setEnvironments] =
    useState<TicketOptions["environments"]>();
  const [environmentError, setEnvironmentError] = useState("");
  const [hasRepository, setHasRepository] = useState(false);
  const [manualLink, setManualLink] = useState(false);
  const [selectedPull, setSelectedPull] = useState<GitHubPullRequest | null>(
    null,
  );
  const [reason, setReason] =
    useState<TicketRejectionReason>("CANNOT_REPRODUCE");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isReview) return;
    const controller = new AbortController();
    ticket
      .getOptions(projectId, controller.signal)
      .then(({ environments }) => {
        if (!controller.signal.aborted) setEnvironments(environments);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setEnvironmentError("Не удалось загрузить список окружений.");
      });
    void project
      .getProjectById(projectId, controller.signal)
      .then(({ github_repository }) => {
        if (!controller.signal.aborted)
          setHasRepository(Boolean(github_repository));
      })
      .catch(() => {
        // The manual URL stays available if repository details could not load.
      });
    return () => controller.abort();
  }, [isReview, projectId]);

  const ticketEnvironment = details.environment_id
    ? [
        {
          id: details.environment_id,
          name: details.environment_name || "Окружение тикета",
        },
      ]
    : [];
  const environmentOptions = environments ?? ticketEnvironment;
  const defaultEnvironment = environmentOptions.some(
    ({ id }) => id === details.environment_id,
  )
    ? details.environment_id
    : "";
  const title = isReview ? "Отправить на проверку" : "Отклонить тикет";
  const isDuplicate = reason === "DUPLICATE";
  const choosePull = isReview && hasRepository && !manualLink;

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
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    const link = read("mr");
    const environment = read("environment");
    const reasonText = read("reasonText");
    const duplicateId = isDuplicate
      ? read("duplicate").match(duplicateIdPattern)?.[1]
      : undefined;

    if (choosePull && !selectedPull) {
      setError("Выберите PR.");
      return;
    }
    if (
      isReview &&
      !choosePull &&
      (!/^https?:\/\//i.test(link) || !URL.canParse(link))
    ) {
      setError(
        "Вставьте ссылку на MR или PR, начинающуюся с http:// или https://.",
      );
      return;
    }
    if (
      !isReview &&
      isDuplicate &&
      (!duplicateId || duplicateId.toLowerCase() === details.id.toLowerCase())
    ) {
      setError("Укажите UUID или ссылку на другой тикет этого проекта.");
      return;
    }
    if (!isReview && !isDuplicate && !reasonText) {
      setError("Опишите ход действий.");
      return;
    }
    if (isReview && !environment) {
      setError("Выберите окружение проверки.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (!isReview && !isDuplicate && files.length) {
        try {
          const attachments = await ticket.attach(projectId, details.id, files);
          setFiles([]);
          setUploadedFiles(true);
          onAttachmentsAdded(attachments);
        } catch (error) {
          setError(ticketDetailsError(error, "Не удалось прикрепить файлы."));
          return;
        }
      }

      const updated = isReview
        ? await ticket.submitFix(projectId, details.id, {
            ...(choosePull && selectedPull
              ? { github_pull_request_number: selectedPull.number }
              : { mr_commit_url: link }),
            verified_on_env_id: environment,
          })
        : await ticket.reject(projectId, details.id, {
            rejection_reason: reason,
            reason_text: isDuplicate ? "Дубликат тикета" : reasonText,
            duplicate_of_id: duplicateId,
          });
      onUpdated(updated);
    } catch (error) {
      setError(
        ticketDetailsError(
          error,
          isReview
            ? "Не удалось отправить тикет на проверку."
            : "Не удалось отклонить тикет.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  const cancel = (
    <Button variant="secondary" disabled={saving} onClick={onClose}>
      {isReview ? "Отмена" : "Отменить"}
    </Button>
  );

  return (
    <Modal
      title={isReview ? title : undefined}
      ariaLabel={isReview ? undefined : title}
      onClose={onClose}
      onCancel={(event) => {
        if (saving) event.preventDefault();
        else onClose();
      }}
    >
      <form
        className={`${styles.developerForm} ${isReview ? "" : styles.rejectionForm}`}
        onSubmit={submit}
      >
        <fieldset disabled={saving}>
          {isReview ? (
            <>
              {hasRepository && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setManualLink(!manualLink);
                    setError("");
                  }}
                >
                  {choosePull
                    ? "Ввести ссылку вручную"
                    : "Выбрать PR из репозитория"}
                </Button>
              )}
              {choosePull ? (
                <GitHubPullRequestPicker
                  projectId={projectId}
                  selected={selectedPull}
                  onChange={setSelectedPull}
                />
              ) : (
                <label>
                  Ссылка на MR / PR
                  <input
                    name="mr"
                    type="url"
                    maxLength={1000}
                    placeholder="https://…"
                    required
                    autoFocus
                  />
                </label>
              )}
              <label>
                Окружение проверки
                <select
                  name="environment"
                  defaultValue={defaultEnvironment}
                  required
                >
                  <option value="">Выберите окружение</option>
                  {environmentOptions.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {environmentError && (
                <p className={styles.muted} role="status">
                  {environmentError}
                </p>
              )}
            </>
          ) : (
            <>
              <label>
                Причина отклонения
                <select
                  value={reason}
                  onChange={(event) =>
                    setReason(event.target.value as TicketRejectionReason)
                  }
                  required
                  autoFocus
                >
                  {Object.entries(reasons).map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {isDuplicate ? (
                <input
                  name="duplicate"
                  aria-label="Ссылка на исходный тикет"
                  placeholder="Ссылка на исходный тикет"
                  required
                />
              ) : (
                <>
                  <textarea
                    name="reasonText"
                    aria-label="Ход действий"
                    placeholder="Ход действий"
                    rows={3}
                    required
                  />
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
          {isReview && cancel}
          <Button
            type="submit"
            disabled={saving || (isReview && environmentOptions.length === 0)}
          >
            {saving
              ? "Сохранение…"
              : isReview
                ? "Отправить на проверку"
                : "Отклонить"}
          </Button>
          {!isReview && cancel}
        </div>
      </form>
    </Modal>
  );
}
