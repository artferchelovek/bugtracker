import styles from "./Header.module.css";
import type { User } from "../../logic/auth.ts";
import { useNavigate } from "react-router";
import { type CSSProperties, useEffect, useState } from "react";
import { type Project, project } from "../../logic/project.ts";
import Modal from "../Modal/Modal.tsx";
import Button from "../Button/Button.tsx";
import CreateProjectForm from "./CreateProjectForm.tsx";

interface HeaderProps {
  user: User;
  ticketSearch?: Pick<SearchProps, "value" | "onValueChange">;
}

interface SearchProps {
  textPlaceholder: string;
  className?: string;
  style?: CSSProperties;
  value?: string;
  onValueChange?: (value: string) => void;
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
  onCreated: (project: Project) => void;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    const getAllProjects = async () => {
      try {
        const res = await project.getAllProjects();
        const sortedProjects = [...res].sort(
          (a, b) => Number(b.is_in_my_list) - Number(a.is_in_my_list),
        );
        setProjects(sortedProjects);
      } catch (e) {
        console.error(e);
      }
    };

    getAllProjects();
  }, []);

  if (isCreating) {
    return (
      <Modal title="Создать проект" onClose={props.onClose}>
        <CreateProjectForm
          onBack={() => setIsCreating(false)}
          onCreated={props.onCreated}
        />
      </Modal>
    );
  }

  return (
    <Modal onClose={props.onClose}>
      <Search textPlaceholder="поиск проекта" />
      {projects.map((project) => (
        <div
          className={`${styles.project} ${project.is_in_my_list ? styles.selected : ""}`}
          key={project.id}
        >
          <div className={styles.left}>
            <span className={`material-symbols-outlined ${styles.logo}`}>
              folder
            </span>
            <p>
              <span>{project.name}</span>
              <span>Стек: {project.tech_stack}</span>
              <span>Почта: {project.contact_email}</span>
            </p>
          </div>

          <p className={styles.ownerName}>{project.owner_name}</p>
        </div>
      ))}
      <div className={styles.buttons}>
        {props.canCreate && (
          <Button onClick={() => setIsCreating(true)}>Создать проект</Button>
        )}
        <div>
          <Button variant="primary">Добавить</Button>
          <Button variant="secondary">Отменить</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function Header({ user, ticketSearch }: HeaderProps) {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId = localStorage.getItem("selectedProject");
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    const getProjects = async () => {
      try {
        const projectsRes = await project.getMyProjects();
        setProjects(projectsRes);
        const selProj = projectsRes.find((item) => {
          return item.id === selectedProjectId;
        });

        if (selProj) {
          setSelectedProject(selProj);
        }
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

        <details className={styles.projectSelect}>
          <summary className={styles.projectList}>
            {selectedProject?.name || "Не выбран"}
            <span className="material-symbols-outlined">expand_more</span>
          </summary>
          <div className={styles.projectOptions}>
            {projects.map((item) => (
              <button
                key={item.id}
                className={styles.projectOption}
                type="button"
                onClick={(event) => {
                  localStorage.setItem("selectedProject", item.id);
                  event.currentTarget
                    .closest("details")
                    ?.removeAttribute("open");
                  window.location.reload();
                }}
              >
                <span className="material-symbols-outlined">folder</span>
                {item.name}
              </button>
            ))}
            <button
              className={styles.projectOption}
              type="button"
              onClick={() => setIsModalOpen(true)}
            >
              <span className="material-symbols-outlined">add</span>Добавить
              проект
            </button>
          </div>
        </details>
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
          onCreated={(createdProject) => {
            setProjects((current) => [...current, createdProject]);
            setIsModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
