import styles from "./MainPage.module.css";
import Header from "../../Components/Header/Header.tsx";
import { useAuth } from "../../logic/authContext.ts";
import { Navigate } from "react-router";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import navigation from "../../Components/SideMenu/SideMenu.module.css";
import TesterPage from "./TesterPage/TesterPage.tsx";

export default function MainPage() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to={"/login"} />;
  }

  const projectId = localStorage.getItem("selectedProject");
  return (
    <div className={styles.mainContainer}>
      <Header user={user} />
      <div className={`${styles.container} ${navigation.withNavigation}`}>
        <SideMenu type={user.role} />
        {user.role !== "Admin" && (
          <TesterPage
            key={`${user.id}:${projectId}`}
            userId={user.id}
            role={user.role}
            projectId={projectId}
          />
        )}
      </div>
    </div>
  );
}
