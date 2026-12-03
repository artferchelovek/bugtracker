import styles from "./Header.module.css";

import type { User } from "../../logic/auth.ts";
import { useNavigate } from "react-router";

interface HeaderProps {
  user: User;
}

export default function Header({ user }: HeaderProps) {
  const navigate = useNavigate();

  return (
    <div className={styles.headerContainer}>
      <div className={styles.leftPart}>
        <p className={styles.title} onClick={() => navigate("/")}>
          BUGTRACKER
        </p>

        <select className={styles.projectList} name="projects" id="projects">
          <option value="default">default</option>
        </select>
      </div>

      <div className={styles.search}>
        <span className="material-symbols-outlined">search</span>
        <input type="text" placeholder="поиск тикетов" />
      </div>

      <div className={styles.profile}>
        <span className="material-symbols-outlined">account_circle</span>
        <div className={styles.profileInfo}>
          <p className={styles.name}>{user.FullName}</p>
          <p className={styles.role}>{user.Role}</p>
        </div>
      </div>
    </div>
  );
}
