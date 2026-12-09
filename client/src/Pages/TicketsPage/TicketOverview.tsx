import type { ticketOverview } from "./ticketFilters.ts";
import styles from "./TicketsPage.module.css";

const countFormat = new Intl.NumberFormat("ru");

export default function TicketOverview({
  counts,
}: {
  counts: ReturnType<typeof ticketOverview>;
}) {
  const cards = [
    {
      title: "Назначено мне",
      count: counts.assigned,
      part: counts.inProgress,
      total: counts.assigned,
      detail: `${countFormat.format(counts.inProgress)} в работе`,
    },
    {
      title: "Готовы к проверке",
      count: counts.review,
      part: counts.review,
      total: counts.active,
    },
    {
      title: "Отклонены",
      count: counts.rejected,
      part: counts.rejected,
      total: counts.active,
    },
    {
      title: "Блокирующие",
      count: counts.blockers,
      part: counts.blockers,
      total: counts.active,
    },
  ];

  return (
    <section className={styles.overview} aria-label="Сводка по тикетам проекта">
      {cards.map(({ title, count, part, total, detail }) => {
        const percentage = total ? Math.round((part / total) * 100) : 0;
        const context = detail ?? `${percentage}% активных`;
        return (
          <div className={styles.overviewCard} key={title}>
            <p>{title}</p>
            <div className={styles.overviewValues}>
              <span>{countFormat.format(count)}</span>
              <span>{context}</span>
            </div>
            <div className={styles.overviewTrack} aria-hidden="true">
              <span style={{ width: `${percentage}%` }} />
            </div>
          </div>
        );
      })}
    </section>
  );
}
