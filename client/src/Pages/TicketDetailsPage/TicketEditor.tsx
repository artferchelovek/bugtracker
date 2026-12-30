import { useEffect, useState, type FormEvent } from "react";
import Button from "../../Components/Button/Button.tsx";
import {
  ticket,
  type TicketDetails,
  type TicketOptions,
} from "../../logic/ticket.ts";
import DeadlinePicker from "../CreateTicketPage/DeadlinePicker.tsx";
import TicketAssignee from "../CreateTicketPage/TicketAssignee.tsx";
import TicketBasics from "../CreateTicketPage/TicketBasics.tsx";
import TicketPriorityPicker from "../CreateTicketPage/TicketPriorityPicker.tsx";
import TicketSpecification from "../CreateTicketPage/TicketSpecification.tsx";
import formStyles from "../CreateTicketPage/CreateTicketPage.module.css";
import { ticketDetailsError } from "./ticketDetailsError.ts";

function localDate(timestamp: string | null) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

export default function TicketEditor({
  details,
  onSaved,
  onCancel,
}: {
  details: TicketDetails;
  onSaved: (updated: TicketDetails) => void;
  onCancel: () => void;
}) {
  const projectId = details.software_id;
  const [values, setValues] = useState(() => ({
    title: details.title,
    description: details.description,
    steps: details.steps_to_reproduce.split(/\r?\n/),
    componentId: details.component_id,
    releaseId: details.found_in_release_id,
    environmentId: details.environment_id,
    assigneeId: details.assignee_id ?? "",
    priority: details.priority,
    deadline: localDate(details.deadline),
  }));
  const [options, setOptions] = useState<TicketOptions>();
  const [optionsError, setOptionsError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    ticket
      .getOptions(projectId, controller.signal)
      .then(setOptions)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setOptionsError(
            ticketDetailsError(
              error,
              "Не удалось загрузить параметры проекта.",
            ),
          );
        }
      });
    return () => controller.abort();
  }, [projectId]);

  function change<K extends keyof typeof values>(
    field: K,
    value: (typeof values)[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !options) return;

    const steps = values.steps
      .map((step) => step.trim())
      .filter(Boolean)
      .join("\n");
    if (details.status !== "DRAFT" && (!values.description.trim() || !steps)) {
      setError("Заполните описание проблемы и шаги воспроизведения.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const deadline =
        values.deadline === localDate(details.deadline)
          ? details.deadline
          : values.deadline &&
            new Date(`${values.deadline}T23:59:59`).toISOString();
      onSaved(
        await ticket.update(projectId, details.id, {
          title: values.title.trim(),
          description: values.description.trim() || null,
          steps_to_reproduce: steps || null,
          component_id: values.componentId,
          environment_id: values.environmentId,
          found_in_release_id: values.releaseId,
          assignee_id: values.assigneeId || null,
          priority: values.priority,
          deadline: deadline || null,
        }),
      );
    } catch (error) {
      setError(ticketDetailsError(error, "Не удалось сохранить тикет."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className={formStyles.form} onSubmit={submit}>
      {options ? (
        <fieldset className={formStyles.columns} disabled={saving}>
          <div className={formStyles.column}>
            <TicketBasics
              values={values}
              options={options}
              titleLimit={300}
              onTitleChange={(title) => change("title", title)}
              onBuildChange={change}
            />
            <TicketSpecification
              description={values.description}
              steps={values.steps}
              onDescriptionChange={(description) =>
                change("description", description)
              }
              onStepsChange={(steps) => change("steps", steps)}
            />
          </div>
          <div className={formStyles.column}>
            <TicketPriorityPicker
              priority={values.priority}
              onChange={(value) => change("priority", value)}
            />
            <TicketAssignee
              developers={options.developers}
              value={values.assigneeId}
              onChange={(id) => change("assigneeId", id)}
            />
            <section className={formStyles.card}>
              <h2>Срок исправления</h2>
              <DeadlinePicker
                value={values.deadline}
                onChange={(date) => change("deadline", date)}
              />
            </section>
          </div>
        </fieldset>
      ) : optionsError ? (
        <p className={formStyles.error} role="alert">
          {optionsError}
        </p>
      ) : (
        <p role="status">Загрузка параметров проекта…</p>
      )}
      {error && (
        <p className={formStyles.error} role="alert">
          {error}
        </p>
      )}
      <div className={formStyles.actions}>
        <Button variant="secondary" disabled={saving} onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" disabled={saving || !options}>
          {saving ? "Сохранение…" : "Сохранить"}
        </Button>
      </div>
    </form>
  );
}
