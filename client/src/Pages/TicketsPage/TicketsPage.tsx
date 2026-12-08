import styles from "./TicketsPage.module.css";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import { useAuth } from "../../logic/authContext.ts";
import { Navigate } from "react-router";
import Header, { Search } from "../../Components/Header/Header.tsx";
import Label from "../../Components/Label/Label.tsx";
import TicketPriorityBadge from "../../Components/TicketPriorityBadge/TicketPriorityBadge.tsx";
import TicketStatusBadge from "../../Components/TicketStatusBadge/TicketStatusBadge.tsx";
import { useEffect, useState } from "react";
import { ticket, type TicketListItem } from "../../logic/ticket.ts";

export default function TicketsPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const [tickets, setTickets] = useState<TicketListItem[] | null>(null);

  useEffect(() => {
    if (!userId) return;

    const getTickets = async () => {
      try {
        const project = localStorage.getItem("selectedProject");
        if (!project) throw new Error("No project");
        await ticket.getAll(project).then((data) => setTickets(data));
      } catch (e) {
        console.error(e);
      }
    };

    getTickets();
  }, [userId]);

  if (!user) {
    return <Navigate to={"/login"} />;
  }

  return (
    <div className={styles.ticketContainer}>
      <Header user={user} />
      <div className={styles.container}>
        <SideMenu type={user.role} />
        <div className={styles.content}>
          <div className={styles.testerDesktop}>
            <div className={styles.header}>
              <p className={styles.title}>Рабочее место тестировщика</p>
              <div className={styles.labels}>
                <Label text="Созданные мной" isActive={true} />
                <Label text="Все тикеты спринта" />
                <Label text="Мои ветки" />
                <Label text="Экспорт в CSV" />
              </div>
            </div>

            <div className={styles.tickets}>
              <div className={styles.top}>
                <Search style={{ flex: 1 }} textPlaceholder={"поиск тикетов"} />
                <Label text="Экспорт в CSV" isActive={true} />
                <Label text="Экспорт в CSV" />
                <Label text="Экспорт в CSV" />
                <Label text="Экспорт в CSV" />
              </div>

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
                      <tr key={ticket.id}>
                        <td className={styles.input}>
                          <input
                            type="checkbox"
                            aria-label={`Выбрать тикет «${ticket.title}»`}
                          />
                        </td>
                        <td>
                          <div className={styles.names}>
                            <span>{`${ticket.title.slice(0, 50)}${ticket.title.length > 50 ? ".." : ""}`}</span>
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
