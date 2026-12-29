import styles from "./Header.module.css";
import { roleLabels } from "../../logic/admin.ts";
import type { User } from "../../logic/auth.ts";
import { Link, useNavigate } from "react-router";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { type Project, project } from "../../logic/project.ts";
import Modal from "../Modal/Modal.tsx";
import Button from "../Button/Button.tsx";
import CreateProjectForm from "./CreateProjectForm.tsx";

interface WorkspaceHeaderProps {
  showWorkspace?: true;
  user: User;
  ticketSearch?: Pick<SearchProps, "value" | "onValueChange">;
  ticketProjectId?: string;
}

type HeaderProps =
  WorkspaceHeaderProps | { showWorkspace: false; onSignOut?: () => void };

interface SearchProps {
  textPlaceholder: string;
  className?: string;
  style?: CSSProperties;
  value?: string;
  onValueChange?: (value: string) => void;
}

function formatProjectName({ owner_login, owner_name, name }: Project) {
  const owner = owner_login || owner_name;
  return owner ? `${owner}/${name}` : name;
}

export function Search({
  textPlaceholder,
  className,
  style,
  value,
  onValueChange,
}: SearchProps) {
  const searchClassName = className
    ? `${styles.search} ${className}`
    : styles.search;

  return (
    <div className={searchClassName} style={style}>
      <span className="material-symbols-outlined">search</span>
      <input
        type="text"
        placeholder={textPlaceholder}
        aria-label={textPlaceholder}
        value={value}
        onChange={
          onValueChange && ((event) => onValueChange(event.target.value))
        }
      />
    </div>
  );
}

function AddProjectList(props: {
  canCreate: boolean;
  onClose: () => void;
  onAdded: (project: Project) => void;
}) {
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<
    { query: string; projects: Project[] } | { query: string; error: string }
  >();
  const [isCreating, setIsCreating] = useState(false);
  const [projectToAdd, setProjectToAdd] = useState<Project | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState("");

  const searchTerm = search.trim();
  const currentResult = result?.query === searchTerm ? result : undefined;
  const projects = currentResult && "projects" in currentResult
    ? currentResult.projects
    : [];

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(
      async () => {
        try {
          const response = await project.getAllProjects(searchTerm, signal);
          const projects = [...response].sort(
            (a, b) => Number(b.is_in_my_list) - Number(a.is_in_my_list),
          );
          if (!signal.aborted) setResult({ query: searchTerm, projects });
        } catch {
          if (!signal.aborted) {
            setResult({
              query: searchTerm,
              error: "Не удалось загрузить проекты.",
            });
          }
        }
      },
      searchTerm ? 250 : 0,
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchTerm]);

  async function addProject() {
    if (!projectToAdd || isAdding) return;

    setIsAdding(true);
    setError("");
    try {
      await project.addToMyList(projectToAdd.id);
      props.onAdded({ ...projectToAdd, is_in_my_list: true });
    } catch {
      setError("Не удалось добавить проект. Попробуйте ещё раз.");
      setIsAdding(false);
    }
  }

  if (isCreating) {
    return (
      <Modal title="Создать проект" onClose={props.onClose}>
        <CreateProjectForm
          onBack={() => setIsCreating(false)}
          onCreated={props.onAdded}
        />
      </Modal>
    );
  }

  return (
    <Modal
      ariaLabel="Добавить проект"
      onClose={props.onClose}
      onCancel={(event) => {
        if (isAdding) event.preventDefault();
      }}
    >
      <Search
        textPlaceholder="поиск проекта"
        value={search}
        onValueChange={(value) => {
          setSearch(value);
          setProjectToAdd(null);
          setError("");
        }}
      />
      {currentResult && "error" in currentResult && (
        <p className={styles.formError} role="alert">
          {currentResult.error}
        </p>
      )}
      {currentResult && "projects" in currentResult && projects.length === 0 && (
        <p role="status">Проекты не найдены.</p>
      )}
      {projects.map((project) => (
        <button
          type="button"
          className={`${styles.project} ${project.is_in_my_list ? styles.selected : ""}`}
          key={project.id}
          disabled={
            project.is_in_my_list || project.can_access === false || isAdding
          }
          aria-pressed={projectToAdd?.id === project.id}
          onClick={() => setProjectToAdd(project)}
        >
          <span className={styles.left}>
            <span className={`material-symbols-outlined ${styles.logo}`}>
              folder
            </span>
            <span className={styles.projectInfo}>
              <span>{project.name}</span>
              {project.can_access === false ? (
                <span>Нет доступа к репозиторию GitHub</span>
              ) : (
                <>
                  <span>Стек: {project.tech_stack}</span>
                  <span>Почта: {project.contact_email}</span>
                </>
              )}
            </span>
          </span>

          <span className={styles.ownerName}>
            {project.owner_login || project.owner_name}
          </span>
        </button>
      ))}
      {projects.some((item) => item.can_access === false) && (
        <Link
          className={styles.profileLink}
          to="/profile#github"
          onClick={props.onClose}
        >
          Проверить подключение GitHub
        </Link>
      )}
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.buttons}>
        {props.canCreate && (
          <Button disabled={isAdding} onClick={() => setIsCreating(true)}>
            Создать проект
          </Button>
        )}
        <div>
          <Button disabled={!projectToAdd || isAdding} onClick={addProject}>
            {isAdding ? "Добавляем…" : "Добавить"}
          </Button>
          <Button
            variant="secondary"
            disabled={isAdding}
            onClick={props.onClose}
          >
            Отменить
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function Header(props: HeaderProps) {
  const showWorkspace = props.showWorkspace !== false;
  const user = showWorkspace ? props.user : undefined;
  const ticketProjectId = showWorkspace ? props.ticketProjectId : undefined;
  const onSignOut = showWorkspace ? undefined : props.onSignOut;
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId = showWorkspace
    ? (ticketProjectId ?? localStorage.getItem("selectedProject"))
    : undefined;
  const selectedProject = projects.find(
    (item) => item.id === selectedProjectId,
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const projectMenuId = useId();
  const projectToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showWorkspace) return;

    const getProjects = async () => {
      try {
        setProjects(await project.getMyProjects());
      } catch (e) {
        console.log(e);
      }
    };

    getProjects();
  }, [showWorkspace]);

  return (
    <div className={styles.headerContainer}>
      <div className={styles.leftPart}>
        <p
          className={styles.title}
          onClick={() => navigate(user ? "/" : onSignOut ? "/admin" : "/login")}
        >
          BUGTRACKER
        </p>

        {user && (
          <div
            className={styles.projectSelect}
            onKeyDown={(event) => {
              if (event.key === "Escape" && isProjectMenuOpen) {
                setIsProjectMenuOpen(false);
                projectToggleRef.current?.focus();
              }
            }}
          >
            <button
              ref={projectToggleRef}
              className={styles.projectList}
              type="button"
              aria-expanded={isProjectMenuOpen}
              aria-controls={projectMenuId}
              onClick={() => setIsProjectMenuOpen((open) => !open)}
            >
              <span className={styles.projectName}>
                {selectedProject
                  ? formatProjectName(selectedProject)
                  : "Не выбран"}
              </span>
              <span
                className={`material-symbols-outlined ${styles.projectArrow}`}
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>
            <div
              id={projectMenuId}
              className={styles.projectOptions}
              hidden={!isProjectMenuOpen}
            >
              {projects.map((item) => (
                <button
                  key={item.id}
                  className={styles.projectOption}
                  data-locked={item.can_access === false}
                  title={
                    item.can_access === false
                      ? formatProjectName(item)
                      : undefined
                  }
                  type="button"
                  onClick={() => {
                    setIsProjectMenuOpen(false);
                    if (item.can_access === false) {
                      navigate("/profile#github");
                      return;
                    }
                    localStorage.setItem("selectedProject", item.id);
                    if (ticketProjectId) navigate("/tickets");
                    else window.location.reload();
                  }}
                >
                  <span className={styles.projectOptionName}>
                    {formatProjectName(item)}
                  </span>
                  {item.can_access === false && (
                    <small>Нужен доступ к GitHub</small>
                  )}
                </button>
              ))}
              {user.role !== "Admin" && (
                <button
                  className={styles.projectOption}
                  type="button"
                  onClick={() => {
                    setIsProjectMenuOpen(false);
                    setIsModalOpen(true);
                  }}
                >
                  <span
                    className={`material-symbols-outlined ${styles.projectOptionIcon}`}
                  >
                    add
                  </span>
                  Добавить проект
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {showWorkspace && (
        <Search textPlaceholder="поиск тикетов" {...props.ticketSearch} />
      )}

      {user && (
        <Link className={styles.profile} to="/profile" aria-label="Мой профиль">
          <span className="material-symbols-outlined" aria-hidden="true">
            account_circle
          </span>
          <div className={styles.profileInfo}>
            <p className={styles.name}>{user.full_name}</p>
            <p className={styles.role}>{roleLabels[user.role] ?? user.role}</p>
          </div>
        </Link>
      )}
      {user && (
        <Link
          className={styles.mobileProfile}
          to="/profile"
          aria-label="Мой профиль"
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            account_circle
          </span>
        </Link>
      )}
      {user && isModalOpen && (
        <AddProjectList
          canCreate={user.role === "Tester"}
          onClose={() => setIsModalOpen(false)}
          onAdded={(addedProject) => {
            setProjects((current) => [
              ...current.filter(({ id }) => id !== addedProject.id),
              addedProject,
            ]);
            setIsModalOpen(false);
          }}
        />
      )}
      {onSignOut && (
        <div className={styles.accountActions}>
          <Link className={styles.profileLink} to="/profile">
            Мой профиль
          </Link>
          <Button variant="secondary" onClick={onSignOut}>
            Выйти
          </Button>
        </div>
      )}
    </div>
  );
}
