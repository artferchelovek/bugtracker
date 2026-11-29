import styles from "./Header.module.css";

export default function Header() {
  return (
    <div className={styles.headerContainer}>
      <div className={styles.leftPart}>
        <p className={styles.title}>BUGTRACKER</p>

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
          <p className={styles.name}>Артём Шутов</p>
          <p className={styles.role}>QA тестировщик</p>
        </div>
      </div>
    </div>
  );
}
