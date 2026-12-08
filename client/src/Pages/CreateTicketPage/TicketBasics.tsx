import type { TicketOptions } from "../../logic/ticket.ts";
import styles from "./CreateTicketPage.module.css";

const TITLE_LIMIT = 140;

type BuildField = "componentId" | "releaseId" | "environmentId";

interface TicketBasicsProps {
  values: Record<BuildField, string> & { title: string };
  options: TicketOptions | null;
  titleLimit?: number;
  onTitleChange: (title: string) => void;
  onBuildChange: (field: BuildField, value: string) => void;
}

export default function TicketBasics({
  values: { title, componentId, releaseId, environmentId },
  options,
  titleLimit = TITLE_LIMIT,
  onTitleChange,
  onBuildChange,
}: TicketBasicsProps) {
  return (
    <>
      <section className={styles.card}>
        <div className={styles.row}>
          <h2>
            <label htmlFor="ticket-title">НАЗВАНИЕ ТИКЕТА</label>
          </h2>
          <span>
            {title.length}/{titleLimit} символов
          </span>
        </div>
        <input
          className={styles.field}
          id="ticket-title"
          value={title}
          maxLength={titleLimit}
          required
          placeholder="поле ввода"
          onChange={(event) => onTitleChange(event.target.value)}
        />
      </section>
      <section className={styles.card}>
        <div className={styles.row}>
          <h2>УКАЗАТЬ ПО</h2>
          <span>Контур сборки</span>
        </div>
        <div className={styles.projectFields}>
          <label>
            Компонент
            <select
              required
              value={componentId}
              onChange={(event) =>
                onBuildChange("componentId", event.target.value)
              }
            >
              <option value="">Выбери компонент</option>
              {options?.components.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Релизная версия
            <select
              required
              value={releaseId}
              onChange={(event) =>
                onBuildChange("releaseId", event.target.value)
              }
            >
              <option value="">Выбери релиз</option>
              {options?.releases.map(({ id, version_tag }) => (
                <option key={id} value={id}>
                  {version_tag}
                </option>
              ))}
            </select>
          </label>
          <label>
            Окружение
            <select
              required
              value={environmentId}
              onChange={(event) =>
                onBuildChange("environmentId", event.target.value)
              }
            >
              <option value="">Выбери окружение</option>
              {options?.environments.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
    </>
  );
}
