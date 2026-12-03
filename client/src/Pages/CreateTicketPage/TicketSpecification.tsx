import styles from "./CreateTicketPage.module.css";

interface TicketSpecificationProps {
  description: string;
  steps: string[];
  onDescriptionChange: (value: string) => void;
  onStepsChange: (steps: string[]) => void;
}

export default function TicketSpecification({
  description,
  steps,
  onDescriptionChange,
  onStepsChange,
}: TicketSpecificationProps) {
  return (
    <section className={styles.card}>
      <div className={styles.row}>
        <h2>СПЕЦИФИКАЦИЯ ТИКЕТА</h2>
      </div>
      <label className={styles.description}>
        1. Описание проблемы
        <textarea
          className={styles.field}
          value={description}
          placeholder="поле ввода"
          onChange={(event) => onDescriptionChange(event.target.value)}
        />
      </label>
      <div className={styles.row}>
        <span>2. Шаги воспроизведения</span>
        <button
          className={styles.textButton}
          type="button"
          onClick={() => onStepsChange([...steps, ""])}
        >
          Добавить шаг
        </button>
      </div>
      {steps.map((step, index) => (
        <label className={styles.step} key={index}>
          <span>{index + 1}</span>
          <input
            aria-label={`Шаг ${index + 1}`}
            placeholder="Опишите действие"
            value={step}
            onChange={(event) => {
              const nextSteps = [...steps];
              nextSteps[index] = event.target.value;
              onStepsChange(nextSteps);
            }}
          />
        </label>
      ))}
    </section>
  );
}
