import styles from "./TesterPage.module.css";
import { useEffect, useState } from "react";
import { project, type ProjectDetails } from "../../../logic/project.ts";
import ProjectCards from "./ProjectCards.tsx";
import AddDevelopersModal from "./AddDevelopersModal.tsx";

export default function TesterPage() {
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
