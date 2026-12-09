import styles from "./TicketsPage.module.css";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import { useAuth } from "../../logic/authContext.ts";
import { Link, Navigate, useNavigate } from "react-router";
import Header, { Search } from "../../Components/Header/Header.tsx";
import Label from "../../Components/Label/Label.tsx";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import { useEffect, useState } from "react";
import { ticket, type TicketListItem } from "../../logic/ticket.ts";
import {
  defaultTicketStatus,
  loadTicketView,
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
import TicketOverview from "./TicketOverview.tsx";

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
  { key: string; tickets: TicketListItem[] } | { key: string; error: true };

export default function TicketsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userId = user?.id;
  const isDeveloper = user?.role === "Developer";
  const projectId = localStorage.getItem("selectedProject");
  const [selectedView, setView] = useState<TicketView>(
    isDeveloper ? "all" : "created",
  );
  const view = isDeveloper && selectedView === "created" ? "all" : selectedView;
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<TicketFilters>({});
  const [referenceData, setReferenceData] = useState<{
    projectId: string;
    options: TicketFilterOptions;
    counts?: ReturnType<typeof ticketOverview>;
    incomplete: boolean;
  }>();
  const [result, setResult] = useState<TicketResult>();
  const status = filters.status ?? defaultTicketStatus(view);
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
          setResult({ key: requestKey, error: true });
          console.error(error);
        }
      },
      searchTerm ? 250 : 0,
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [projectId, userId, view, searchTerm, requestKey, filters, status]);

  if (!user) {
    return <Navigate to={"/login"} />;
  }

  function selectView(next: TicketView) {
    setView(next);
    setFilters((current) => ({ ...current, status: undefined }));
  }

  function selectStatus(next: TicketFilters["status"]) {
    if (
      (view === "review" || view === "rejected") &&
      next !== defaultTicketStatus(view)
    )
      setView("all");
    setFilters((current) => ({ ...current, status: next }));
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
      <div className={styles.container}>
        <SideMenu type={user.role} />
        <div className={styles.content}>
          <div className={styles.testerDesktop}>
            <div className={styles.header}>
              <p className={styles.title}>
                {isDeveloper
                  ? "Рабочее место разработчика"
                  : "Рабочее место тестировщика"}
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
              <div className={styles.top}>
                <Search
                  style={{ flex: 1 }}
                  textPlaceholder="поиск тикетов"
                  value={search}
                  onValueChange={setSearch}
                />
                {ticketViews.map(([value, text]) => (
                  <Label
                    key={value}
                    text={text}
                    isActive={view === value}
                    onClick={() => selectView(value)}
                  />
                ))}
              </div>

              <TicketFilterBar
                filters={{ ...filters, status }}
                options={projectReference?.options}
                onChange={(changes) =>
                  setFilters((current) => ({ ...current, ...changes }))
                }
                onStatusChange={selectStatus}
              />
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
                <p role="alert">Не удалось загрузить тикеты.</p>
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
                          navigate(
                            `/tickets/${ticket.software_id}/${ticket.id}`,
                          );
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
                              to={`/tickets/${ticket.software_id}/${ticket.id}`}
                            >
                              {`${ticket.title.slice(0, 50)}${ticket.title.length > 50 ? ".." : ""}`}
                            </Link>
                            <span>
                              {`${ticket.steps_to_reproduce
                                .replace("\n", " → ")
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
                              {`${ticket.assignee_name?.split(" ")[0]} ${ticket.assignee_name?.split(" ")[1].slice(0, 1)}.`}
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
