import styles from "./MainPage.module.css";
import Header from "../../Components/Header/Header.tsx";
import { useAuth } from "../../logic/authContext.ts";
import { Navigate } from "react-router";
import SideMenu from "../../Components/SideMenu/SideMenu.tsx";
import TesterPage from "./TesterPage/TesterPage.tsx";

export default function MainPage() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to={"/login"} />;
  }

  console.log(user);
  return (
    <div className={styles.mainContainer}>
      <Header user={user} />
      <div className={styles.container}>
        <SideMenu type={user.role} />
        {user.role === "Tester" ? <TesterPage /> : null}
      </div>
    </div>
  );
}
