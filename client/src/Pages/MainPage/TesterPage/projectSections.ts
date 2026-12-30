import type { ProjectDetails, ProjectSection } from "../../../logic/project.ts";

export const projectSections = {
  developers: {
    title: "Разработчики",
    all: "Все разработчики",
    add: "Добавить разработчика",
    deleteLabel: "Убрать из проекта",
    preview: 2,
  },
  components: {
    title: "Компоненты",
    all: "Все компоненты",
    add: "Добавить компонент",
    deleteLabel: "Удалить",
    field: "Название компонента",
    preview: 3,
  },
  environments: {
    title: "Окружения",
    all: "Все окружения",
    add: "Добавить окружение",
    deleteLabel: "Удалить",
    field: "Название окружения",
    preview: 3,
  },
  releases: {
    title: "Релизы",
    all: "Все релизы",
    add: "Добавить релиз",
    deleteLabel: "Удалить",
    field: "Тег версии",
    preview: 3,
  },
} as const;

export type ProjectEntry = ProjectDetails[ProjectSection][number];
export const sectionOrder: ProjectSection[] = [
  "developers",
  "components",
  "environments",
  "releases",
];
export const projectCount = new Intl.NumberFormat("ru");

export function entryName(entry: ProjectEntry) {
  if ("full_name" in entry) return entry.full_name;
  if ("version_tag" in entry) return entry.version_tag;
  return entry.name;
}
