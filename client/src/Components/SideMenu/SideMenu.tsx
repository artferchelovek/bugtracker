import { useState } from "react";
import { Link, useLocation } from "react-router";
import type { User } from "../../logic/auth.ts";
import Button from "../Button/Button.tsx";
import Modal from "../Modal/Modal.tsx";
import styles from "./SideMenu.module.css";

interface NavigationItem {
  to: string;
  icon: string;
  label: string;
  shortLabel?: string;
}

const project: NavigationItem = { to: "/", icon: "folder", label: "Проект" };
const create: NavigationItem = {
  to: "/tickets/add",
  icon: "add",
  label: "Создать тикет",
  shortLabel: "Создать",
};
const verification: NavigationItem = {
  to: "/tickets?view=review",
  icon: "menu",
  label: "Очередь верификации",
};
const branches: NavigationItem = {
  to: "/tickets?view=branches",
  icon: "reply",
  label: "Мои ветки",
};
const pullRequests: NavigationItem = {
  to: "/github/pull-requests",
  icon: "forward",
  label: "Мои Merge Requests",
};

function MenuLink({
  item,
  active,
  onClick,
}: {
  item: NavigationItem;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to={item.to}
      className={`${styles.menuLabel}${active ? ` ${styles.active}` : ""}`}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      <span className="material-symbols-outlined" aria-hidden="true">
        {item.icon}
      </span>
      <span className={styles.fullLabel}>{item.label}</span>
      {item.shortLabel && (
        <span className={styles.shortLabel}>{item.shortLabel}</span>
      )}
    </Link>
  );
}

export default function SideMenu({
  type = "Developer",
}: {
  type?: User["role"];
}) {
  const { pathname, search } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const view = new URLSearchParams(search).get("view");
  const isTester = type === "Tester";
  const tickets: NavigationItem = {
    to: "/tickets",
    icon: isTester ? "inbox" : "list",
    label: isTester ? "Все тикеты" : "Все тикеты проекта",
    shortLabel: "Тикеты",
  };

  function isActive(item: NavigationItem) {
    if (item === verification)
      return pathname === "/tickets" && view === "review";
    if (item === branches)
      return pathname === "/tickets" && view === "branches";
    if (item === tickets)
      return (
        pathname.startsWith("/tickets") &&
        pathname !== create.to &&
        view !== (isTester ? "review" : "branches")
      );
    return pathname === item.to;
  }

  if (type === "Admin") return null;

  const items = isTester
    ? [project, create, tickets, verification]
    : [project, tickets];
  const elsewhere = isTester ? verification : branches;

  return (
    <>
      <nav className={styles.sideMenu} aria-label="Разделы проекта">
        <div className={styles.menu}>
          <p className={styles.menuTitle}>
            {isTester ? "РАБОТА С ДЕФЕКТАМИ" : "ЗАДАЧИ РАЗРАБОТЧИКА"}
          </p>
          {items.map((item) => (
            <MenuLink key={item.to} item={item} active={isActive(item)} />
          ))}
        </div>

        {!isTester && (
          <div className={styles.menu}>
            <p className={styles.menuTitle}>РАЗРАБОТКА &amp; РЕЛИЗЫ</p>
            <MenuLink item={pullRequests} active={isActive(pullRequests)} />
            {[
              ["reply", "Ветки и коммиты"],
              ["settings", "Метрики сборки"],
            ].map(([icon, text]) => (
              <p className={styles.menuLabel} key={icon}>
                <span className="material-symbols-outlined" aria-hidden="true">
                  {icon}
                </span>
                {text}
              </p>
            ))}
          </div>
        )}
      </nav>

      <nav className={styles.mobileMenu} aria-label="Разделы проекта">
        {(isTester ? [project, tickets, create] : [project, tickets]).map(
          (item) => (
            <MenuLink key={item.to} item={item} active={isActive(item)} />
          ),
        )}
        <button
          type="button"
          className={`${styles.menuLabel}${isActive(elsewhere) || isActive(pullRequests) ? ` ${styles.active}` : ""}`}
          aria-haspopup="dialog"
          onClick={() => setMoreOpen(true)}
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            more_horiz
          </span>
          Ещё
        </button>
      </nav>

      {moreOpen && (
        <Modal
          title="Разделы проекта"
          variant="sheet"
          onClose={() => setMoreOpen(false)}
        >
          <MenuLink
            item={elsewhere}
            active={isActive(elsewhere)}
            onClick={() => setMoreOpen(false)}
          />
          {!isTester && (
            <MenuLink
              item={pullRequests}
              active={isActive(pullRequests)}
              onClick={() => setMoreOpen(false)}
            />
          )}
          <Button variant="secondary" onClick={() => setMoreOpen(false)}>
            Закрыть
          </Button>
        </Modal>
      )}
    </>
  );
}
