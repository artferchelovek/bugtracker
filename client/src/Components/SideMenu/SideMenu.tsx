import styles from "./SideMenu.module.css";
import { Link, useLocation, useNavigate } from "react-router";
import type { User } from "../../logic/auth.ts";

interface SideMenuProps {
  type?: User["role"];
}

export default function SideMenu({ type = "Developer" }: SideMenuProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname.split("/").reverse()[0];
  const isProjectPage = location.pathname === "/";
  const projectLink = (
    <Link
      to="/"
      className={`${styles.menuLabel} ${isProjectPage ? styles.active : ""}`}
      aria-current={isProjectPage ? "page" : undefined}
    >
      <span className="material-symbols-outlined" aria-hidden="true">
        folder
      </span>
      Проект
    </Link>
  );

  if (type === "Developer") {
    return (
      <div className={styles.sideMenu}>
        <div className={styles.menu}>
          <p className={styles.menuTitle}>ЗАДАЧИ РАЗРАБОТЧИКА</p>
          {projectLink}

          <p
            className={`${styles.menuLabel} ${path === "tickets" ? styles.active : ""}`}
            onClick={() => navigate("/tickets")}
          >
            <span className="material-symbols-outlined">list</span>Все тикеты
            проекта
          </p>
        </div>

        <div className={styles.menu}>
          <p className={styles.menuTitle}>РАЗРАБОТКА & РЕЛИЗЫ</p>

          <p className={styles.menuLabel}>
            <span className="material-symbols-outlined">forward</span>
            Мои Merge Requests
          </p>
          <p className={styles.menuLabel}>
            <span className="material-symbols-outlined">reply</span>
            Ветки и коммиты
          </p>
          <p className={styles.menuLabel}>
            <span className="material-symbols-outlined">settings</span>
            Метрики сборки
          </p>
        </div>
      </div>
    );
  }

  if (type === "Tester") {
    return (
      <div className={styles.sideMenu}>
        <div className={styles.menu}>
          <p className={styles.menuTitle}>РАБОТА С ДЕФЕКТАМИ</p>
          {projectLink}

          <p
            className={`${styles.menuLabel} ${path === "add" ? styles.active : ""}`}
            onClick={() => navigate("/tickets/add")}
          >
            <span className="material-symbols-outlined">add</span>Создать тикет
          </p>

          <p
            className={`${styles.menuLabel} ${path === "tickets" ? styles.active : ""}`}
            onClick={() => navigate("/tickets")}
          >
            <span className="material-symbols-outlined">inbox</span>Все тикеты
          </p>

          <p
            className={`${styles.menuLabel} ${path === "queue" ? styles.active : ""}`}
            onClick={() => navigate("/tickets/queue")}
          >
            <span className="material-symbols-outlined">menu</span>Очередь
            верификации
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.sideMenu}>
      <p>SideMenu</p>
    </div>
  );
}
