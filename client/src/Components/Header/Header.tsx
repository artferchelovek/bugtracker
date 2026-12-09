import styles from "./Header.module.css";
import type { User } from "../../logic/auth.ts";
import { useNavigate } from "react-router";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { type Project, project } from "../../logic/project.ts";
import Modal from "../Modal/Modal.tsx";
import Button from "../Button/Button.tsx";
import CreateProjectForm from "./CreateProjectForm.tsx";

interface HeaderProps {
  user: User;
  ticketSearch?: Pick<SearchProps, "value" | "onValueChange">;
  ticketProjectId?: string;
}

interface SearchProps {
  textPlaceholder: string;
  className?: string;
  style?: CSSProperties;
  value?: string;
  onValueChange?: (value: string) => void;
}

function formatProjectName({ owner_name, name }: Project) {
  return owner_name ? `${owner_name}/${name}` : name;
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
  const [projects, setProjects] = useState<Project[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [projectToAdd, setProjectToAdd] = useState<Project | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const getAllProjects = async () => {
      try {
        const res = await project.getAllProjects();
        const sortedProjects = [...res].sort(
          (a, b) => Number(b.is_in_my_list) - Number(a.is_in_my_list),
        );
        setProjects(sortedProjects);
      } catch {
        setError("Не удалось загрузить проекты.");
      }
    };

    getAllProjects();
  }, []);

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
      <Search textPlaceholder="поиск проекта" />
      {projects.map((project) => (
        <button
          type="button"
          className={`${styles.project} ${project.is_in_my_list ? styles.selected : ""}`}
          key={project.id}
          disabled={project.is_in_my_list || isAdding}
          aria-pressed={projectToAdd?.id === project.id}
          onClick={() => setProjectToAdd(project)}
        >
          <span className={styles.left}>
            <span className={`material-symbols-outlined ${styles.logo}`}>
              folder
            </span>
            <span className={styles.projectInfo}>
              <span>{project.name}</span>
              <span>Стек: {project.tech_stack}</span>
              <span>Почта: {project.contact_email}</span>
            </span>
          </span>

          <span className={styles.ownerName}>{project.owner_name}</span>
        </button>
      ))}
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

export default function Header({
  user,
  ticketSearch,
  ticketProjectId,
}: HeaderProps) {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId =
    ticketProjectId ?? localStorage.getItem("selectedProject");
  const selectedProject = projects.find(
    (item) => item.id === selectedProjectId,
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const projectMenuId = useId();
  const projectToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const getProjects = async () => {
      try {
        setProjects(await project.getMyProjects());
      } catch (e) {
        console.log(e);
      }
    };

    getProjects();
  }, []);

  return (
    <div className={styles.headerContainer}>
      <div className={styles.leftPart}>
        <p className={styles.title} onClick={() => navigate("/")}>
          BUGTRACKER
        </p>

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
            {selectedProject ? formatProjectName(selectedProject) : "Не выбран"}
            <span className="material-symbols-outlined" aria-hidden="true">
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
                type="button"
                onClick={() => {
                  localStorage.setItem("selectedProject", item.id);
                  setIsProjectMenuOpen(false);
                  if (ticketProjectId) navigate("/tickets");
                  else window.location.reload();
                }}
              >
                {formatProjectName(item)}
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
                <span className="material-symbols-outlined">add</span>Добавить
                проект
              </button>
            )}
          </div>
        </div>
      </div>

      <Search textPlaceholder="поиск тикетов" {...ticketSearch} />

      <div className={styles.profile}>
        <span className="material-symbols-outlined">account_circle</span>
        <div className={styles.profileInfo}>
          <p className={styles.name}>{user.full_name}</p>
          <p className={styles.role}>{user.role}</p>
        </div>
      </div>
      {isModalOpen && (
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
    </div>
  );
}
