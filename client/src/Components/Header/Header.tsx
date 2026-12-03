import styles from "./Header.module.css";
import type { User } from "../../logic/auth.ts";
import { useNavigate } from "react-router";
import { useEffect, useState } from "react";
import { type Project, project } from "../../logic/project.ts";
import Modal from "../Modal/Modal.tsx";
import Button from "../Button/Button.tsx";
import CreateProjectForm from "./CreateProjectForm.tsx";

interface HeaderProps {
  user: User;
}

export function Search({ textPlaceholder }: { textPlaceholder: string }) {
  return (
    <div className={styles.search}>
      <span className="material-symbols-outlined">search</span>
      <input type="text" placeholder={textPlaceholder} />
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
          (a, b) => Number(b.IsInMyList) - Number(a.IsInMyList),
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
          className={`${styles.project} ${project.IsInMyList ? styles.selected : ""}`}
          key={project.Id}
        >
          <div className={styles.left}>
            <span className={`material-symbols-outlined ${styles.logo}`}>
              folder
            </span>
            <p>
              <span>{project.Name}</span>
              <span>Стек: {project.TechStack}</span>
              <span>Почта: {project.ContactEmail}</span>
            </p>
          </div>

          <p className={styles.ownerName}>{project.OwnerName}</p>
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

export default function Header({ user }: HeaderProps) {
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
          return item.Id === selectedProjectId;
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
            {selectedProject?.Name || "Не выбран"}
            <span className="material-symbols-outlined">expand_more</span>
          </summary>
          <div className={styles.projectOptions}>
            {projects.map((item) => (
              <button
                key={item.Id}
                className={styles.projectOption}
                type="button"
                onClick={(event) => {
                  localStorage.setItem("selectedProject", item.Id);
                  event.currentTarget
                    .closest("details")
                    ?.removeAttribute("open");
                  window.location.reload();
                }}
              >
                <span className="material-symbols-outlined">folder</span>
                {item.Name}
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

      <Search textPlaceholder="поиск тикетов" />

      <div className={styles.profile}>
        <span className="material-symbols-outlined">account_circle</span>
        <div className={styles.profileInfo}>
          <p className={styles.name}>{user.FullName}</p>
          <p className={styles.role}>{user.Role}</p>
        </div>
      </div>
      {isModalOpen && (
        <AddProjectList
          canCreate={user.Role === "Tester"}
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
