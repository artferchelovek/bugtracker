import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import Button from "../../../Components/Button/Button.tsx";
import BindGitHubRepositoryModal from "../../../Components/GitHub/BindGitHubRepositoryModal.tsx";
import {
  githubError,
  githubErrorCode,
  githubUrl,
} from "../../../logic/github.ts";
import MobileDisclosure from "../../../Components/MobileDisclosure/MobileDisclosure.tsx";
import type { User } from "../../../logic/auth.ts";
import {
  project,
  type ProjectDetails,
  type ProjectSection,
} from "../../../logic/project.ts";
import AddDevelopersModal from "./AddDevelopersModal.tsx";
import ProjectCards from "./ProjectCards.tsx";
import ProjectDirectory from "./ProjectDirectory.tsx";
import ProjectItemAddButton from "./ProjectItemAddButton.tsx";
import { projectSections, sectionOrder } from "./projectSections.ts";
import styles from "./TesterPage.module.css";

export default function TesterPage({
  projectId,
  userId,
  role,
}: {
  projectId: string | null;
  userId: string;
  role: User["role"];
}) {
  const [params] = useSearchParams();
  const section = sectionOrder.find((item) => item === params.get("section"));
  const [selectedProject, setSelectedProject] = useState<ProjectDetails | null>(
    null,
  );
  const [loadError, setLoadError] = useState("");
  const [repositoryAccessRequired, setRepositoryAccessRequired] =
    useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isAddDevelopersOpen, setIsAddDevelopersOpen] = useState(false);
  const [showMetadata, setShowMetadata] = useState(false);
  const [binding, setBinding] = useState(false);

  useEffect(() => {
    if (!projectId) return;

    const controller = new AbortController();
    project
      .getProjectById(projectId, controller.signal)
      .then((details) => {
        if (!controller.signal.aborted) setSelectedProject(details);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(githubError(error, "Не удалось загрузить проект."));
          setRepositoryAccessRequired(
            githubErrorCode(error) === "github_repository_access_required",
          );
        }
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
              <p role="alert">{loadError}</p>
              {repositoryAccessRequired && (
                <Link className={styles.sectionLink} to="/profile#github">
                  Проверить подключение GitHub
                </Link>
              )}
              <Button
                variant="secondary"
                onClick={() => {
                  setLoadError("");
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
  const canDelete = canEdit && role === "Tester";
  const repository = details.github_repository;
  const repositoryUrl = repository && githubUrl(repository.html_url);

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

  async function deleteItem(section: ProjectSection, itemId: string) {
    await project.deleteItem(details.id, section, itemId);
    setSelectedProject((current) =>
      current?.id === details.id
        ? {
            ...current,
            [section]: current[section].filter((entry) => entry.id !== itemId),
          }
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
          onDelete={canDelete ? deleteItem : undefined}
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
                canDelete={canDelete}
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
                <div>
                  <dt>Репозиторий GitHub</dt>
                  <dd>
                    {repository ? (
                      repositoryUrl ? (
                        <a
                          href={repositoryUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {repository.full_name}
                        </a>
                      ) : (
                        repository.full_name
                      )
                    ) : canEdit ? (
                      <Button
                        variant="secondary"
                        onClick={() => setBinding(true)}
                      >
                        Подключить репозиторий
                      </Button>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
              </dl>
            </MobileDisclosure>
          </aside>
        </div>
      )}
      {binding && (
        <BindGitHubRepositoryModal
          projectId={projectId}
          onClose={() => setBinding(false)}
          onBound={(repository) => {
            setSelectedProject(
              (current) =>
                current && { ...current, github_repository: repository },
            );
            setBinding(false);
          }}
        />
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
