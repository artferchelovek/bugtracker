import { ticketPriorities } from "../../Components/TicketPriorityBadge/ticketPriorities.ts";
import { ticketStatusLabels } from "../../Components/TicketStatusBadge/ticketStatusLabels.ts";
import type { TicketFilters, TicketFilterOptions } from "./ticketFilters.ts";
import styles from "./TicketsPage.module.css";

export default function TicketFilterBar({
  filters,
  options,
  onChange,
  onStatusChange,
}: {
  filters: TicketFilters;
  options?: TicketFilterOptions;
  onChange: (filters: TicketFilters) => void;
  onStatusChange: (status: TicketFilters["status"]) => void;
}) {
  return (
    <div className={styles.filters} role="group" aria-label="Фильтры тикетов">
      <label>
        Статус
        <select
          value={filters.status ?? ""}
          onChange={(event) =>
            onStatusChange(event.target.value as TicketFilters["status"])
          }
        >
          <option value="active">Все активные</option>
          <option value="">Все статусы</option>
          {Object.entries(ticketStatusLabels).map(([status, name]) => (
            <option key={status} value={status}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Приоритет
        <select
          value={filters.priority ?? ""}
          onChange={(event) =>
            onChange({
              priority: (event.target.value ||
                undefined) as TicketFilters["priority"],
            })
          }
        >
          <option value="">Все приоритеты</option>
          {Object.entries(ticketPriorities).map(([priority, { label }]) => (
            <option key={priority} value={priority}>
              {priority.slice(0, 2)} · {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Модуль
        <select
          value={filters.componentId ?? ""}
          onChange={(event) =>
            onChange({ componentId: event.target.value || undefined })
          }
        >
          <option value="">Все компоненты</option>
          {options?.components.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Исполнитель / QA
        <select
          value={filters.employee ?? ""}
          onChange={(event) =>
            onChange({ employee: event.target.value || undefined })
          }
        >
          <option value="">Любой сотрудник</option>
          {!!options?.assignees.length && (
            <optgroup label="Исполнители">
              {options.assignees.map(({ id, name }) => (
                <option key={id} value={`assignee:${id}`}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
          {!!options?.reporters.length && (
            <optgroup label="QA · авторы тикетов">
              {options.reporters.map(({ id, name }) => (
                <option key={id} value={`reporter:${id}`}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      <label>
        Дедлайн
        <select
          value={filters.deadline ?? ""}
          onChange={(event) =>
            onChange({
              deadline: (event.target.value ||
                undefined) as TicketFilters["deadline"],
            })
          }
        >
          <option value="">Любой срок</option>
          <option value="overdue">Просрочен</option>
          <option value="scheduled">С дедлайном</option>
          <option value="none">Без дедлайна</option>
        </select>
      </label>
    </div>
  );
}
