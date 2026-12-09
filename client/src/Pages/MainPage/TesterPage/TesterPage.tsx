import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import Button from "../../../Components/Button/Button.tsx";
import MobileDisclosure from "../../../Components/MobileDisclosure/MobileDisclosure.tsx";
import { project, type ProjectDetails } from "../../../logic/project.ts";
import AddDevelopersModal from "./AddDevelopersModal.tsx";
import ProjectCards from "./ProjectCards.tsx";
import ProjectDirectory from "./ProjectDirectory.tsx";
import ProjectItemAddButton from "./ProjectItemAddButton.tsx";
import {
  projectSections,
  sectionOrder,
  type ProjectSection,
} from "./projectSections.ts";
import styles from "./TesterPage.module.css";

export default function TesterPage({
  projectId,
  userId,
}: {
  projectId: string | null;
  userId: string;
}) {
  const [params] = useSearchParams();
  const section = sectionOrder.find((item) => item === params.get("section"));
  const [selectedProject, setSelectedProject] = useState<ProjectDetails | null>(
    null,
  );
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isAddDevelopersOpen, setIsAddDevelopersOpen] = useState(false);
  const [showMetadata, setShowMetadata] = useState(false);

  useEffect(() => {
    if (!projectId) return;

    const controller = new AbortController();
    project
      .getProjectById(projectId, controller.signal)
      .then((details) => {
        if (!controller.signal.aborted) setSelectedProject(details);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [projectId, loadAttempt]);

  if (!projectId || !selectedProject) {
    return (
      <main className={styles.projectPage}>
        <section className={styles.card}>
          <h1>Проект</h1>
          {!projectId ? (
            <p>
              Выберите проект в шапке, чтобы увидеть его команду и параметры.
            </p>
          ) : loadError ? (
            <>
              <p role="alert">Не удалось загрузить проект.</p>
              <Button
                variant="secondary"
                onClick={() => {
                  setLoadError(false);
                  setLoadAttempt((attempt) => attempt + 1);
                }}
              >
                Повторить
              </Button>
            </>
          ) : (
            <p role="status">Загрузка проекта…</p>
          )}
        </section>
      </main>
    );
  }

  const details = selectedProject;
  const canEdit = userId === details.owner_id;

  function append<K extends Exclude<ProjectSection, "developers">>(
    key: K,
    entry: ProjectDetails[K][number],
  ) {
    setSelectedProject((current) =>
      current?.id === details.id
        ? { ...current, [key]: [...current[key], entry] }
        : current,
    );
  }

  const saves = {
    components: async (name: string) =>
      append("components", await project.addComponent(details.id, name)),
    environments: async (name: string) =>
      append("environments", await project.addEnvironment(details.id, name)),
    releases: async (name: string) =>
      append("releases", await project.addRelease(details.id, name)),
  };

  function renderAdd(view: ProjectSection) {
    if (!canEdit) return null;
    if (view === "developers") {
      return (
        <Button
          variant="secondary"
          onClick={() => setIsAddDevelopersOpen(true)}
        >
          {projectSections.developers.add}
        </Button>
      );
    }
    const { add, field } = projectSections[view];
    return (
      <ProjectItemAddButton
        addLabel={add}
        fieldLabel={field}
        saveItem={saves[view]}
      />
    );
  }

  return (
    <main className={styles.projectPage}>
      <h1>{details.name}</h1>
      {section ? (
        <ProjectDirectory
          key={section}
          section={section}
          entries={details[section]}
          actions={renderAdd(section)}
        />
      ) : (
        <div className={styles.columns}>
          <div className={styles.stack}>
            {sectionOrder.map((view) => (
              <ProjectCards
                key={view}
                section={view}
                entries={details[view]}
                actions={renderAdd(view)}
              />
            ))}
          </div>
          <aside
            className={`${styles.card} ${styles.metadata}`}
            aria-labelledby="project-metadata-title"
          >
            <MobileDisclosure
              title="О проекте"
              titleId="project-metadata-title"
              expanded={showMetadata}
              onToggle={() => setShowMetadata(!showMetadata)}
            >
              <dl>
                <div>
                  <dt>Владелец</dt>
                  <dd>{details.owner_login || details.owner_name || "—"}</dd>
                </div>
                <div>
                  <dt>Технологический стек</dt>
                  <dd>{details.tech_stack || "—"}</dd>
                </div>
                <div>
                  <dt>Контактная почта</dt>
                  <dd>{details.contact_email || "—"}</dd>
                </div>
              </dl>
            </MobileDisclosure>
          </aside>
        </div>
      )}
      {isAddDevelopersOpen && (
        <AddDevelopersModal
          selectedProject={details}
          onClose={() => setIsAddDevelopersOpen(false)}
          onSaved={(developers) => {
            setSelectedProject((current) =>
              current?.id === details.id ? { ...current, developers } : current,
            );
            setIsAddDevelopersOpen(false);
          }}
        />
      )}
    </main>
  );
}
