import { useId, useState, type ComponentProps, type FormEvent } from "react";
import { isAxiosError } from "axios";
import Button from "../../../Components/Button/Button.tsx";
import Modal from "../../../Components/Modal/Modal.tsx";
import ProjectCards from "./ProjectCards.tsx";
import styles from "./TesterPage.module.css";

type ProjectItemsSectionProps = Omit<
  ComponentProps<typeof ProjectCards>,
  "onAdd"
> & {
  fieldLabel: string;
  saveItem?: (value: string) => Promise<void>;
};

export default function ProjectItemsSection({
  fieldLabel,
  saveItem,
  ...cards
}: ProjectItemsSectionProps) {
  const inputId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !saveItem) return;

    const value = String(
      new FormData(event.currentTarget).get("value") ?? "",
    ).trim();
    if (!value) {
      setError("Заполни поле.");
      return;
    }

    setError("");
    setIsSaving(true);
    try {
      await saveItem(value);
      setIsOpen(false);
    } catch (error) {
      const problem = isAxiosError<{ detail?: string; title?: string }>(error)
        ? error.response?.data
        : undefined;
      setError(
        problem?.detail ||
          problem?.title ||
          "Не удалось добавить. Попробуй ещё раз.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <ProjectCards
        {...cards}
        onAdd={
          saveItem
            ? () => {
                setError("");
                setIsOpen(true);
              }
            : undefined
        }
      />
      {isOpen && (
        <Modal
          title={cards.addLabel}
          onClose={() => setIsOpen(false)}
          onCancel={(event) => {
            if (isSaving) event.preventDefault();
          }}
        >
          <form className={styles.projectItemForm} onSubmit={submit}>
            <label htmlFor={inputId}>{fieldLabel}</label>
            <input
              id={inputId}
              className={styles.developerSearch}
              name="value"
              required
              maxLength={100}
              readOnly={isSaving}
              autoFocus
            />
            {error && (
              <p className={styles.developerError} role="alert">
                {error}
              </p>
            )}
            <div className={styles.developerActions}>
              <Button
                variant="secondary"
                onClick={() => setIsOpen(false)}
                disabled={isSaving}
              >
                Закрыть
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Добавляем…" : "Добавить"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
