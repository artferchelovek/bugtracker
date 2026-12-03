import { useState } from "react";
import styles from "./CreateTicketPage.module.css";

const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const monthFormat = new Intl.DateTimeFormat("ru", {
  month: "short",
  year: "numeric",
});
const dayFormat = new Intl.DateTimeFormat("ru", { dateStyle: "long" });

function dateValue(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function DeadlinePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [month, setMonth] = useState(() => {
    const date = value ? new Date(`${value}T12:00:00`) : new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const offset = (month.getDay() + 6) % 7;
  const days = Array.from(
    { length: 42 },
    (_, index) =>
      new Date(month.getFullYear(), month.getMonth(), index + 1 - offset),
  );

  function moveMonth(amount: number) {
    setMonth(
      (date) => new Date(date.getFullYear(), date.getMonth() + amount, 1),
    );
  }

  return (
    <div className={styles.datePicker}>
      <label className={styles.dateInput}>
        <span>Дата</span>
        <input
          type="date"
          value={value}
          onChange={(event) => {
            const date = event.target.value;
            onChange(date);
            if (date) {
              const [year, selectedMonth] = date.split("-").map(Number);
              setMonth(new Date(year, selectedMonth - 1, 1));
            }
          }}
        />
      </label>
      <div className={styles.calendar}>
        <div className={styles.calendarMonth}>
          <button
            type="button"
            aria-label="Предыдущий месяц"
            onClick={() => moveMonth(-1)}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <span aria-live="polite">{monthFormat.format(month)}</span>
          <button
            type="button"
            aria-label="Следующий месяц"
            onClick={() => moveMonth(1)}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </div>
        <div className={styles.calendarDays}>
          {weekdays.map((day) => (
            <span key={day} aria-hidden="true">
              {day}
            </span>
          ))}
          {days.map((date) => {
            const day = dateValue(date);
            return (
              <button
                type="button"
                key={day}
                aria-label={dayFormat.format(date)}
                aria-pressed={day === value}
                className={
                  date.getMonth() === month.getMonth()
                    ? undefined
                    : styles.otherMonth
                }
                onClick={() => {
                  onChange(day === value ? "" : day);
                  setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                }}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
