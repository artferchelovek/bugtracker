import styles from "./TestPage.module.css";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import Header from "../../Components/Header/Header.tsx";

export default function TestPage() {
  return (
    <div className={styles.testContainer}>
      <Header />
      <div className={styles.container}>
        <SideMenu />
        <div className={styles.content}>mainContent</div>
      </div>
    </div>
  );
}
