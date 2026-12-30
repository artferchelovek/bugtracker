import styles from "./TicketsPage.module.css";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import navigation from "../../Components/SideMenu/SideMenu.module.css";
import { useAuth } from "../../logic/authContext.ts";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import Header, { Search } from "../../Components/Header/Header.tsx";
import Label from "../../Components/Label/Label.tsx";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import { useEffect, useState } from "react";
import type { User } from "../../logic/auth.ts";
import { ticket, type TicketListItem } from "../../logic/ticket.ts";
import { githubError, githubErrorCode } from "../../logic/github.ts";
import {
  defaultTicketStatus,
  loadTicketView,
  ticketHref,
  ticketListCsv,
  type TicketView,
} from "./ticketList.ts";
import {
  ticketFilterOptions,
  ticketOverview,
  type TicketFilterOptions,
  type TicketFilters,
} from "./ticketFilters.ts";
import TicketFilterBar from "./TicketFilterBar.tsx";
import { readTicketFilters, saveTicketFilters } from "./ticketFilterStorage.ts";
import TicketOverview from "./TicketOverview.tsx";
import TicketCards from "./TicketCards.tsx";
import Button from "../../Components/Button/Button.tsx";
import Modal from "../../Components/Modal/Modal.tsx";

const workspaceViews = [
  ["created", "Созданные мной"],
  ["all", "Все тикеты проекта"],
  ["branches", "Мои ветки"],
] as const;

const ticketViews = [
  ["assigned", "Назначены мне"],
  ["review", "Ожидает ревью"],
  ["rejected", "Отклонённые мной"],
  ["branches", "Мои ветки"],
] as const;

type TicketResult =
  | { key: string; tickets: TicketListItem[] }
  | { key: string; error: string; githubAccess: boolean };

export default function TicketsPage() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;

  const projectId = localStorage.getItem("selectedProject");
  const storageKey = `ticketFilters:${user.id}:${projectId}`;
  return (
    <TicketWorkspace
      key={storageKey}
      user={user}
      projectId={projectId}
      storageKey={storageKey}
    />
  );
}

function TicketWorkspace({
  user,
  projectId,
  storageKey,
}: {
  user: User;
  projectId: string | null;
  storageKey: string;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const userId = user.id;
  const isDeveloper = user.role === "Developer";
  const availableViews = [...workspaceViews, ...ticketViews].filter(
    ([value], index, views) =>
      (!isDeveloper || value !== "created") &&
      views.findIndex(([other]) => other === value) === index,
  );
  const view =
    availableViews.find(([value]) => value === query.get("view"))?.[0] ?? "all";
  const [initial] = useState(() =>
    projectId
      ? readTicketFilters(storageKey, view)
      : { search: "", filters: {} },
  );
  const [search, setSearch] = useState(initial.search);
  const [filters, setFilters] = useState<TicketFilters>(initial.filters);
  const [filterDraft, setFilterDraft] = useState<TicketFilters>();
  const [referenceData, setReferenceData] = useState<{
    projectId: string;
    options: TicketFilterOptions;
    counts?: ReturnType<typeof ticketOverview>;
    incomplete: boolean;
  }>();
  const [result, setResult] = useState<TicketResult>();
  const defaultStatus = defaultTicketStatus(view);
  const fixedStatus = view === "review" || view === "rejected";
  const status = fixedStatus
    ? defaultStatus
    : (filters.status ?? defaultStatus);
  const filterCount = Object.values({
    ...filters,
    status: status === defaultStatus ? undefined : status,
  }).filter((value) => value !== undefined).length;
  const projectReference =
    referenceData?.projectId === projectId ? referenceData : undefined;
  const searchTerm = search.trim();
  const requestKey = JSON.stringify([
    userId,
    projectId,
    view,
    searchTerm,
    filters,
    status,
  ]);
  const currentResult = result?.key === requestKey ? result : undefined;
  const tickets =
    currentResult && "tickets" in currentResult
      ? currentResult.tickets
      : undefined;

  useEffect(() => {
    if (projectId) saveTicketFilters(storageKey, { view, search, filters });
  }, [storageKey, projectId, view, search, filters]);

  useEffect(() => {
    if (!userId || !projectId) return;

    const controller = new AbortController();
    const { signal } = controller;
    void Promise.allSettled([
      ticket.getOptions(projectId, signal),
      ticket.getAll(projectId, undefined, signal),
    ]).then(([options, allTickets]) => {
      if (signal.aborted) return;
      const rows = allTickets.status === "fulfilled" ? allTickets.value : [];
      setReferenceData({
        projectId,
        options: ticketFilterOptions(
          options.status === "fulfilled" ? options.value : undefined,
          rows,
        ),
        counts:
          isDeveloper && allTickets.status === "fulfilled"
            ? ticketOverview(rows, userId)
            : undefined,
        incomplete:
          options.status === "rejected" || allTickets.status === "rejected",
      });
    });

    return () => controller.abort();
  }, [projectId, userId, isDeveloper]);

  useEffect(() => {
    if (!userId || !projectId) return;

    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(
      async () => {
        try {
          const rows = await loadTicketView(
            projectId,
            userId,
            view,
            searchTerm,
            signal,
            { ...filters, status },
          );
          if (!signal.aborted) setResult({ key: requestKey, tickets: rows });
        } catch (error) {
          if (signal.aborted) return;
          setResult({
            key: requestKey,
            error: githubError(error, "Не удалось загрузить тикеты."),
            githubAccess:
              githubErrorCode(error) === "github_repository_access_required",
          });
        }
      },
      searchTerm ? 250 : 0,
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [projectId, userId, view, searchTerm, requestKey, filters, status]);

  function writeView(next: TicketView) {
    setQuery(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "all") updated.delete("view");
        else updated.set("view", next);
        return updated;
      },
      { replace: true },
    );
  }

  function selectView(next: TicketView) {
    writeView(next);
    setFilters((current) => ({ ...current, status: undefined }));
  }

  function selectStatus(next: TicketFilters["status"]) {
    if (fixedStatus && next !== defaultStatus) writeView("all");
    setFilters((current) => ({ ...current, status: next }));
  }

  function applyFilters() {
    if (!filterDraft) return;
    if (fixedStatus && filterDraft.status !== defaultStatus) writeView("all");
    setFilters(filterDraft);
    setFilterDraft(undefined);
  }

  function exportTickets() {
    if (!tickets?.length) return;

    const file = new Blob([ticketListCsv(tickets)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tickets.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className={styles.ticketContainer}>
      <Header
        user={user}
        ticketSearch={{ value: search, onValueChange: setSearch }}
      />
      <div className={`${styles.container} ${navigation.withNavigation}`}>
        <SideMenu type={user.role} />
        <div className={styles.content}>
          <div className={styles.testerDesktop}>
            <div className={styles.header}>
              <p className={styles.title}>
                <span className={styles.desktopTitle}>
                  {isDeveloper
                    ? "Рабочее место разработчика"
                    : "Рабочее место тестировщика"}
                </span>
                <span className={styles.mobileTitle}>Тикеты проекта</span>
              </p>
              <div className={styles.labels}>
                {workspaceViews
                  .filter(([value]) => !isDeveloper || value !== "created")
                  .map(([value, text]) => (
                    <Label
                      key={value}
                      text={text}
                      isActive={view === value}
                      onClick={() => selectView(value)}
                    />
                  ))}
                {!isDeveloper && (
                  <Label
                    text="Экспорт в CSV"
                    onClick={exportTickets}
                    disabled={!tickets?.length}
                  />
                )}
              </div>
            </div>

            {projectReference?.counts && (
              <TicketOverview counts={projectReference.counts} />
            )}

            <div className={styles.tickets}>
              <label className={styles.mobileView}>
                Подборка
                <select
                  value={view}
                  onChange={(event) =>
                    selectView(event.target.value as TicketView)
                  }
                >
                  <option value="all">Все тикеты проекта</option>
                  {availableViews
                    .filter(([value]) => value !== "all")
                    .map(([value, name]) => (
                      <option key={value} value={value}>
                        {name}
                      </option>
                    ))}
                </select>
              </label>
              <div className={styles.top}>
                <Search
                  style={{ flex: 1 }}
                  textPlaceholder="поиск тикетов"
                  value={search}
                  onValueChange={setSearch}
                />
                <div className={styles.quickViews}>
                  {ticketViews.map(([value, text]) => (
                    <Label
                      key={value}
                      text={text}
                      isActive={view === value}
                      onClick={() => selectView(value)}
                    />
                  ))}
                </div>
                <div className={styles.filterTrigger}>
                  <Button
                    variant="secondary"
                    aria-haspopup="dialog"
                    onClick={() => setFilterDraft({ ...filters, status })}
                  >
                    Фильтры{filterCount ? ` · ${filterCount}` : ""}
                  </Button>
                </div>
              </div>

              <div className={styles.desktopFilters}>
                <TicketFilterBar
                  filters={{ ...filters, status }}
                  options={projectReference?.options}
                  onChange={(changes) =>
                    setFilters((current) => ({ ...current, ...changes }))
                  }
                  onStatusChange={selectStatus}
                />
              </div>
              {filterDraft && (
                <Modal
                  title="Фильтры"
                  variant="sheet"
                  onClose={() => setFilterDraft(undefined)}
                >
                  <TicketFilterBar
                    filters={filterDraft}
                    options={projectReference?.options}
                    onChange={(changes) =>
                      setFilterDraft({ ...filterDraft, ...changes })
                    }
                    onStatusChange={(next) =>
                      setFilterDraft({ ...filterDraft, status: next })
                    }
                  />
                  <div className={styles.filterActions}>
                    <Button
                      variant="secondary"
                      onClick={() => setFilterDraft({ status: defaultStatus })}
                    >
                      Сбросить
                    </Button>
                    <Button onClick={applyFilters}>Применить</Button>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => setFilterDraft(undefined)}
                  >
                    Закрыть
                  </Button>
                </Modal>
              )}
              {!isDeveloper && !!tickets?.length && (
                <div className={styles.mobileExport}>
                  <Button variant="secondary" onClick={exportTickets}>
                    Экспорт в CSV
                  </Button>
                </div>
              )}
              {projectReference?.incomplete && (
                <p role="status">Часть вариантов фильтрации не загрузилась.</p>
              )}

              {!projectId && (
                <p role="status">Выберите проект, чтобы увидеть тикеты.</p>
              )}
              {projectId && !currentResult && (
                <p role="status">Загрузка тикетов…</p>
              )}
              {currentResult && "error" in currentResult && (
                <div>
                  <p role="alert">{currentResult.error}</p>
                  {currentResult.githubAccess && (
                    <Link to="/profile#github">
                      Проверить подключение GitHub
                    </Link>
                  )}
                </div>
              )}
              {tickets?.length === 0 && <p role="status">Тикеты не найдены.</p>}

              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <colgroup>
                    <col className={styles.selectionColumn} />
                    <col className={styles.summaryColumn} />
                    <col className={styles.componentColumn} />
                    <col className={styles.priorityColumn} />
                    <col className={styles.statusColumn} />
                    <col />
                  </colgroup>
                  <tbody>
                    {tickets?.map((ticket) => (
                      <tr
                        key={ticket.id}
                        onClick={(event) => {
                          if (
                            event.target instanceof Element &&
                            event.target.closest("a, input")
                          )
                            return;
                          navigate(ticketHref(ticket), {
                            state: { ticketView: view },
                          });
                        }}
                      >
                        <td className={styles.input}>
                          <input
                            type="checkbox"
                            aria-label={`Выбрать тикет «${ticket.title}»`}
                          />
                        </td>
                        <td>
                          <div className={styles.names}>
                            <Link
                              to={ticketHref(ticket)}
                              state={{ ticketView: view }}
                            >
                              {`${ticket.title.slice(0, 50)}${ticket.title.length > 50 ? ".." : ""}`}
                            </Link>
                            <span>
                              {`${ticket.steps_to_reproduce
                                .replace(/\r?\n/g, " → ")
                                .slice(
                                  0,
                                  50,
                                )}${ticket.steps_to_reproduce.length > 50 ? ".." : ""}`}
                            </span>
                          </div>
                        </td>
                        <td className={styles.componentName}>
                          <div>{ticket.component_name}</div>
                        </td>
                        <td>
                          <TicketPriorityBadge priority={ticket.priority} />
                        </td>
                        <td>
                          <TicketStatusBadge status={ticket.status} />
                        </td>
                        <td className={styles.asigneeName}>
                          {ticket.assignee_name ? (
                            <span>
                              {ticket.assignee_name
                                .trim()
                                .replace(/^(\S+)\s+(\S).*$/u, "$1 $2.")}
                            </span>
                          ) : (
                            ""
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!!tickets?.length && (
                <TicketCards tickets={tickets} view={view} />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
