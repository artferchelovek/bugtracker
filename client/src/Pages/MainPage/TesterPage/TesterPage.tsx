import styles from "./TesterPage.module.css";
import { useEffect, useState } from "react";
import { project, type ProjectDetails } from "../../../logic/project.ts";
import { useAuth } from "../../../logic/authContext.ts";
import ProjectCards from "./ProjectCards.tsx";
import ProjectItemsSection from "./ProjectItemsSection.tsx";
import AddDevelopersModal from "./AddDevelopersModal.tsx";

export default function TesterPage() {
  const { user } = useAuth();
  const [selectedProject, setSelectedProject] = useState<ProjectDetails | null>(
    null,
  );
  const [isAddDevelopersOpen, setIsAddDevelopersOpen] = useState(false);

  useEffect(() => {
    const getProject = async () => {
      try {
        const projectId = localStorage.getItem("selectedProject");
        if (!projectId) throw new Error("Project not found.");
        const response = await project.getProjectById(projectId);
        setSelectedProject(response);
      } catch (e) {
        console.error(e);
      }
    };

    getProject();
  }, []);

  if (!selectedProject) {
    return (
      <div className={styles.testerContainer}>
        <p className={styles.projectName}>пусто</p>
      </div>
    );
  }

  const projectId = selectedProject.id;
  const canEdit = user?.id === selectedProject.owner_id;

  return (
    <div className={styles.testerContainer}>
      <div className={styles.projectHeader}>
        <p className={styles.projectName}>{selectedProject.name}</p>
        <p>лялялял</p>
      </div>
      <ProjectCards
        title="Разработчики"
        icon="account_circle"
        items={selectedProject.developers.map((developer) => ({
          id: developer.id,
          label: developer.full_name,
          description: developer.role,
        }))}
        addLabel="Добавить разработчика"
        onAdd={() => setIsAddDevelopersOpen(true)}
      />
      <ProjectItemsSection
        title="Компоненты"
        icon="widgets"
        items={selectedProject.components.map(({ id, name }) => ({
          id,
          label: name,
        }))}
        addLabel="Добавить компонент"
        fieldLabel="Название компонента"
        saveItem={
          canEdit
            ? async (name) => {
                const component = await project.addComponent(projectId, name);
                setSelectedProject((current) =>
                  current?.id === projectId
                    ? {
                        ...current,
                        components: [...current.components, component],
                      }
                    : current,
                );
              }
            : undefined
        }
      />
      <ProjectItemsSection
        title="Окружения"
        icon="dns"
        items={selectedProject.environments.map(({ id, name }) => ({
          id,
          label: name,
        }))}
        addLabel="Добавить окружение"
        fieldLabel="Название окружения"
        saveItem={
          canEdit
            ? async (name) => {
                const environment = await project.addEnvironment(
                  projectId,
                  name,
                );
                setSelectedProject((current) =>
                  current?.id === projectId
                    ? {
                        ...current,
                        environments: [...current.environments, environment],
                      }
                    : current,
                );
              }
            : undefined
        }
      />
      <ProjectItemsSection
        title="Релизы"
        icon="rocket_launch"
        items={selectedProject.releases.map((release) => ({
          id: release.id,
          label: release.version_tag,
          description: release.is_released ? "Выпущен" : "Не выпущен",
        }))}
        addLabel="Добавить релиз"
        fieldLabel="Тег версии"
        saveItem={
          canEdit
            ? async (versionTag) => {
                const release = await project.addRelease(projectId, versionTag);
                setSelectedProject((current) =>
                  current?.id === projectId
                    ? { ...current, releases: [...current.releases, release] }
                    : current,
                );
              }
            : undefined
        }
      />
      {isAddDevelopersOpen && (
        <AddDevelopersModal
          selectedProject={selectedProject}
          onClose={() => setIsAddDevelopersOpen(false)}
          onSaved={(developers) => {
            setSelectedProject((current) =>
              current?.id === projectId ? { ...current, developers } : current,
            );
            setIsAddDevelopersOpen(false);
          }}
        />
      )}
    </div>
  );
}
