import styles from "./CreateTicketPage.module.css";
import Header from "../../Components/Header/Header.tsx";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import navigation from "../../Components/SideMenu/SideMenu.module.css";
import { useAuth } from "../../logic/authContext.ts";
import { Navigate } from "react-router";
import TicketForm from "./TicketForm.tsx";

export default function CreateTicketPage() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to={"/login"} />;
  }

  const projectId = localStorage.getItem("selectedProject") ?? "";

  return (
    <div className={styles.createTicketContainer}>
      <Header user={user} />
      <div className={`${styles.container} ${navigation.withNavigation}`}>
        <SideMenu type={user.role} />
        <TicketForm
          key={`${user.id}:${projectId}`}
          userId={user.id}
          projectId={projectId}
        />
      </div>
    </div>
  );
}
