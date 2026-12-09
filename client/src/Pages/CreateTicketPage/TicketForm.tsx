import { useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router";
import { githubError, githubErrorCode } from "../../logic/github.ts";
import Button from "../../Components/Button/Button.tsx";
import {
  ticket,
  type TicketOptions,
  type TicketPriority,
} from "../../logic/ticket.ts";
import DeadlinePicker from "./DeadlinePicker.tsx";
import TicketBasics from "./TicketBasics.tsx";
import TicketSpecification from "./TicketSpecification.tsx";
import TicketAttachments from "./TicketAttachments.tsx";
import TicketPriorityPicker from "./TicketPriorityPicker.tsx";
import TicketAssignee from "./TicketAssignee.tsx";
import styles from "./CreateTicketPage.module.css";
import { isSupportedTicketAttachment } from "../../logic/ticketAttachmentFiles.ts";

const emptyDraft = {
  title: "",
  description: "",
  steps: [""],
  componentId: "",
  releaseId: "",
  environmentId: "",
  assigneeId: "",
  deadline: "",
  priority: "P3_MEDIUM" as TicketPriority,
};

function readDraft(key: string): { draft: typeof emptyDraft; savedAt: string } {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null");
    if (stored?.draft && Array.isArray(stored.draft.steps)) return stored;
  } catch {
    // A draft is optional; the form can open without local storage.
  }
  return { draft: emptyDraft, savedAt: "" };
}

function errorMessage(error: unknown) {
  const problem = isAxiosError<{
    detail?: string;
    message?: string;
    title?: string;
  }>(error)
    ? error.response?.data
    : undefined;
  return (
    problem?.detail ||
    problem?.message ||
    problem?.title ||
    "Не удалось сохранить тикет. Попробуй ещё раз."
  );
}

export default function TicketForm({
  projectId,
  userId,
}: {
  projectId: string;
  userId: string;
}) {
  const storageKey = `ticketDraft:${userId}:${projectId}`;
  const [initial] = useState(() => readDraft(storageKey));
  const [draft, setDraft] = useState(initial.draft);
  const [savedAt, setSavedAt] = useState(initial.savedAt);
  const [options, setOptions] = useState<TicketOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [githubAccessRequired, setGithubAccessRequired] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [pending, setPending] = useState<{
    id: string;
    publish: boolean;
    attached: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();
    ticket
      .getOptions(projectId, controller.signal)
      .then(setOptions)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setOptionsError(
            githubError(error, "Не удалось загрузить параметры проекта."),
          );
          setGithubAccessRequired(
            githubErrorCode(error) === "github_repository_access_required",
          );
        }
      });
    return () => controller.abort();
  }, [projectId]);

  useEffect(() => {
    if (
      draft === emptyDraft ||
      draft === initial.draft ||
      pending ||
      !projectId
    )
      return;
    const timer = window.setTimeout(() => {
      try {
        const time = new Intl.DateTimeFormat("ru", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date());
        localStorage.setItem(
          storageKey,
          JSON.stringify({ draft, savedAt: time }),
        );
        setSavedAt(time);
      } catch {
        setSavedAt("");
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draft, initial.draft, pending, projectId, storageKey]);

  function update<K extends keyof typeof emptyDraft>(
    field: K,
    value: (typeof emptyDraft)[K],
  ) {
    setDraft((current) => ({ ...current, [field]: value }));
    setResult("");
  }

  function addFiles(list: FileList | null) {
    if (!list || pending || isSaving) return;
    const incoming = Array.from(list);
    const valid = incoming.filter(isSupportedTicketAttachment);
    setFileError(
      valid.length < incoming.length
        ? "Проверь формат и размер файлов. Максимум 25 МБ на файл."
        : "",
    );
    setFiles((current) => [...current, ...valid]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !projectId) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const publish =
      pending?.publish ?? submitter?.getAttribute("value") === "publish";
    if (!draft.title.trim()) {
      setError("Введи название тикета.");
      return;
    }

    setError("");
    setResult("");
    setIsSaving(true);
    try {
      let saved = pending;
      if (!saved) {
        const created = await ticket.create(projectId, {
          title: draft.title.trim(),
          description: draft.description.trim() || null,
          steps_to_reproduce:
            draft.steps
              .map((step) => step.trim())
              .filter(Boolean)
              .join("\n") || null,
          component_id: draft.componentId,
          environment_id: draft.environmentId,
          found_in_release_id: draft.releaseId,
          priority: draft.priority,
          deadline: draft.deadline
            ? new Date(`${draft.deadline}T23:59:59`).toISOString()
            : null,
          assignee_id: draft.assigneeId || null,
          is_draft: !publish || files.length > 0,
        });
        saved = { id: created.id, publish, attached: files.length === 0 };
        if (files.length > 0) setPending(saved);
      }
      if (!saved.attached) {
        await ticket.attach(projectId, saved.id, files);
        saved = { ...saved, attached: true };
        setPending(saved);
      }
      if (publish && files.length > 0)
        await ticket.publish(projectId, saved.id);
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Server save has already succeeded.
      }
      setPending(null);
      setDraft(emptyDraft);
      setSavedAt("");
      setFiles([]);
      setFileError("");
      setResult(
        publish ? "Тикет опубликован." : "Тикет сохранён как черновик.",
      );
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  const projectReady =
    !!options?.components.length &&
    !!options.releases.length &&
    !!options.environments.length;

  if (!projectId || optionsError || !projectReady) {
    let message = "Загружаем параметры проекта…";
    if (!projectId) {
      message = "Выбери проект в шапке, чтобы создать тикет.";
    } else if (optionsError) {
      message = optionsError;
    } else if (options) {
      message =
        "Для создания тикета нужны компонент, релиз и окружение в проекте.";
    }

    return (
      <main className={styles.main}>
        <h1>Создание тикета</h1>
        <p
          className={optionsError ? styles.error : undefined}
          role={optionsError ? "alert" : "status"}
        >
          {message}
        </p>
        {githubAccessRequired && (
          <Link to="/profile#github">Проверить подключение GitHub</Link>
        )}
      </main>
    );
  }

  return (
    <main className={styles.main}>
      <h1>Создание тикета</h1>
      <p className={styles.autosave} aria-live="polite">
        {savedAt
          ? `Черновик автосохранён: ${savedAt}`
          : "Черновик сохраняется автоматически"}
      </p>
      <form className={styles.form} onSubmit={submit}>
        <fieldset
          className={styles.columns}
          disabled={isSaving || pending !== null}
        >
          <div className={styles.column}>
            <TicketBasics
              values={draft}
              options={options}
              onTitleChange={(title) => update("title", title)}
              onBuildChange={update}
            />

            <TicketSpecification
              description={draft.description}
              steps={draft.steps}
              onDescriptionChange={(description) =>
                update("description", description)
              }
              onStepsChange={(steps) => update("steps", steps)}
            />

            <TicketAttachments
              collapsible
              files={files}
              fileError={fileError}
              onAddFiles={addFiles}
              onRemoveFile={(index) =>
                setFiles((current) =>
                  current.filter((_, position) => position !== index),
                )
              }
            />
          </div>

          <div className={styles.column}>
            <TicketPriorityPicker
              priority={draft.priority}
              onChange={(value) => update("priority", value)}
            />
            <TicketAssignee
              developers={options?.developers}
              value={draft.assigneeId}
              onChange={(id) => update("assigneeId", id)}
            />
            <section className={styles.card}>
              <div className={styles.row}>
                <h2>ДЕДЛАЙН РЕШЕНИЯ</h2>
              </div>
              <DeadlinePicker
                value={draft.deadline}
                onChange={(date) => update("deadline", date)}
              />
            </section>
          </div>
        </fieldset>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {result && <p role="status">{result}</p>}
        {pending && (
          <p role="status">
            Черновик уже создан. Можно повторить оставшийся шаг.
          </p>
        )}
        <div className={styles.actions}>
          {pending ? (
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Сохраняем…" : "Повторить сохранение"}
            </Button>
          ) : (
            <>
              <Button
                type="submit"
                variant="secondary"
                value="draft"
                disabled={isSaving}
              >
                Сохранить как черновик
              </Button>
              <Button type="submit" value="publish" disabled={isSaving}>
                Создать тикет и опубликовать
              </Button>
            </>
          )}
        </div>
      </form>
    </main>
  );
}
