import styles from "./TicketsPage.module.css";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import { useAuth } from "../../logic/authContext.ts";
import { Navigate } from "react-router";
import Header from "../../Components/Header/Header.tsx";
import Label from "../../Components/Label/Label.tsx";

export default function TicketsPage() {
  const { user } = useAuth();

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
          </div>
        </div>
      </div>
    </div>
  );
}
