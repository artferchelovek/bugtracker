import styles from "./TestPage.module.css";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import navigation from "../../Components/SideMenu/SideMenu.module.css";
import Header from "../../Components/Header/Header.tsx";
import { useAuth } from "../../logic/authContext.ts";

export default function TestPage() {
  const { user } = useAuth();

  return (
    <div className={styles.testContainer}>
      {user && <Header user={user} />}
      <div className={`${styles.container} ${navigation.withNavigation}`}>
        <SideMenu />
        <div className={styles.content}>mainContent</div>
      </div>
    </div>
  );
}
