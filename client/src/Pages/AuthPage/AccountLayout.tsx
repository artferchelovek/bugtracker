import type { ReactNode } from "react";
import Header from "../../Components/Header/Header.tsx";
import styles from "./AuthPage.module.css";

export default function AccountLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <Header showWorkspace={false} />
      <main className={styles.layout}>
        <section
          className={`${styles.panel} ${styles.stack}`}
          aria-labelledby="account-title"
        >
          <h1 id="account-title" className={styles.title}>
            {title}
          </h1>
          {children}
        </section>
      </main>
    </>
  );
}
