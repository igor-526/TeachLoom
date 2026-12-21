"use client";

import { Alert, App, Button, Result } from "antd";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type {
  FolderActionsRequestDto,
  FolderCardDto,
} from "@/types/api/folders";
import type { CreateProjectAccessRequestDto } from "@/types/api/projectAccess";
import type { ProjectCardDto } from "@/types/api/projects";
import type {
  FolderFormValues,
  ProjectsDragItem,
  ProjectsDropTarget,
  ProjectsTableRow,
} from "@/types/ui/projectsTable";
import { TableViewLayout } from "@/ui";
import { useCurrentFolder } from "../hooks/useCurrentFolder";
import { useFolderActions } from "../hooks/useFolderActions";
import { useFolderPath } from "../hooks/useFolderPath";
import { useFoldersList } from "../hooks/useFoldersList";
import { useProjectAccesses } from "../hooks/useProjectAccesses";
import { useProjectDetail } from "../hooks/useProjectDetail";
import { useProjectsDragAndDrop } from "../hooks/useProjectsDragAndDrop";
import { useProjectsFilters, useProjectsList } from "../hooks/useProjectsList";
import { useProjectsSelection } from "../hooks/useProjectsSelection";
import {
  createProjectAccess,
  createTeacherEntry,
} from "../services/projectAccess";
import { resolveProjectsErrorMessage } from "../services/projects";
import { AccessStatisticsModal } from "./AccessStatisticsModal";
import { FolderBreadcrumbs, type FolderCrumb } from "./FolderBreadcrumbs";
import { FolderFormModal, type FolderFormMode } from "./FolderFormModal";
import { ProjectAccessesDrawer } from "./ProjectAccessesDrawer";
import { ProjectDetailDrawer } from "./ProjectDetailDrawer";
import { ProjectDropModal } from "./ProjectDropModal";
import { ProjectsTable } from "./ProjectsTable";
import { ProjectsToolbarActions } from "./ProjectsToolbarActions";
import { ShareProjectModal } from "./ShareProjectModal";

const ROOT_TITLE = "Проекты";
const ROOT_CRUMB_KEY = "crumb:root";
const EMPTY_FORM: FolderFormValues = { name: "", description: "" };

type FolderFormState =
  | { mode: "create" }
  | { mode: "rename"; folder: FolderCardDto };

type ProjectDropState = {
  projectName: string;
  projectTitle: string;
  target: ProjectsDropTarget;
};

type SelectedProject = {
  projectName: string;
  name: string;
};

function toSelected(project: ProjectCardDto): SelectedProject {
  return {
    projectName: project.project_name,
    name: project.name.trim() ? project.name : project.project_name,
  };
}

export function ProjectsScreen() {
  const { message, modal } = App.useApp();
  const { folderId, folderHref, openFolder } = useCurrentFolder();
  const filters = useProjectsFilters();
  const folderPath = useFolderPath(folderId);
  const selection = useProjectsSelection(filters, folderId);
  const levelReady = folderId === null || folderPath.folder !== null;
  const foldersList = useFoldersList(
    selection.foldersQuery ?? {},
    selection.foldersQuery !== null && levelReady,
  );
  const projectsList = useProjectsList(selection.projectsQuery, {
    enabled: selection.isGlobal || levelReady,
  });
  const { reload: reloadFolders } = foldersList;
  const { reload: reloadProjects } = projectsList;
  const reload = useCallback(() => {
    reloadFolders();
    reloadProjects();
  }, [reloadFolders, reloadProjects]);
  const actions = useFolderActions(reload);
  const { apply: applyActions } = actions;
  const [folderForm, setFolderForm] = useState<FolderFormState | null>(null);
  const [projectDrop, setProjectDrop] = useState<ProjectDropState | null>(
    null,
  );
  const [selectedProject, setSelectedProject] =
    useState<SelectedProject | null>(null);
  const [accessesProject, setAccessesProject] =
    useState<SelectedProject | null>(null);
  const [shareProject, setShareProject] = useState<SelectedProject | null>(
    null,
  );
  const [statisticsOpen, setStatisticsOpen] = useState(false);

  const detail = useProjectDetail(selectedProject?.projectName ?? null);
  const accessesState = useProjectAccesses(accessesProject?.projectName ?? null);
  const { reload: reloadAccesses } = accessesState;

  const handleSelectProject = useCallback((project: ProjectCardDto) => {
    setAccessesProject(null);
    setStatisticsOpen(false);
    setSelectedProject(toSelected(project));
  }, []);

  const handleOpenAccesses = useCallback((project: ProjectCardDto) => {
    setSelectedProject(null);
    setStatisticsOpen(false);
    setAccessesProject(toSelected(project));
  }, []);

  const handleCloseAccesses = useCallback(() => {
    setStatisticsOpen(false);
    setAccessesProject(null);
  }, []);

  const handleShareProject = useCallback((project: ProjectCardDto) => {
    setShareProject(toSelected(project));
  }, []);

  const handleOpenProject = useCallback(
    async (project: ProjectCardDto) => {
      const popup = window.open("about:blank", "_blank");
      if (popup === null) {
        message.warning(
          "Разрешите всплывающие окна в браузере, чтобы открыть презентацию",
        );
        return;
      }
      popup.opener = null;
      try {
        const entry = await createTeacherEntry(project.project_name);
        popup.location.href = entry.url;
      } catch (err: unknown) {
        popup.close();
        resolveProjectsErrorMessage(err);
      }
    },
    [message],
  );

  const handleCreateAccess = useCallback(
    async (payload: CreateProjectAccessRequestDto) => {
      if (!shareProject) {
        throw new Error("Проект не выбран");
      }
      const created = await createProjectAccess(
        shareProject.projectName,
        payload,
      );
      if (accessesProject?.projectName === shareProject.projectName) {
        reloadAccesses();
      }
      return created;
    },
    [accessesProject?.projectName, reloadAccesses, shareProject],
  );

  const levelTitle = folderPath.folder?.name ?? ROOT_TITLE;

  const runActions = useCallback(
    async (payload: FolderActionsRequestDto, successText: string) => {
      try {
        await applyActions(payload);
        message.success(successText);
      } catch (err: unknown) {
        resolveProjectsErrorMessage(err);
      }
    },
    [applyActions, message],
  );

  const handleDropItem = useCallback(
    (item: ProjectsDragItem, target: ProjectsDropTarget) => {
      if (item.kind === "folder") {
        void runActions(
          {
            source_folder_id: folderId,
            folders: {
              action: "move",
              source_ids: [item.id],
              target_id: target.folderId,
            },
          },
          `Папка «${item.title}» перемещена в «${target.title}»`,
        );
        return;
      }
      setProjectDrop({
        projectName: item.projectName,
        projectTitle: item.title,
        target,
      });
    },
    [folderId, runActions],
  );

  const dnd = useProjectsDragAndDrop({
    enabled: !selection.isGlobal && levelReady && !actions.pending,
    currentFolderId: folderId,
    onDropItem: handleDropItem,
  });

  const handleProjectDropAction = useCallback(
    async (action: "copy" | "move") => {
      if (projectDrop === null) {
        return;
      }
      const { projectName, projectTitle, target } = projectDrop;
      await runActions(
        {
          source_folder_id: folderId,
          projects: {
            action,
            source_ids: [projectName],
            target_id: target.folderId,
          },
        },
        action === "copy"
          ? `Проект «${projectTitle}» скопирован в «${target.title}»`
          : `Проект «${projectTitle}» перемещён в «${target.title}»`,
      );
      setProjectDrop(null);
    },
    [folderId, projectDrop, runActions],
  );

  const handleDeleteFolder = useCallback(
    (folder: FolderCardDto) => {
      const content =
        folderId === null
          ? `Вложенные папки «${folder.name}» переместятся в «${ROOT_TITLE}», проекты папки останутся в корне «${ROOT_TITLE}». Файлы проектов не удаляются и не изменяются.`
          : `Вложенные папки «${folder.name}» переместятся в «${levelTitle}», проекты папки будут перенесены в «${levelTitle}». Файлы проектов не удаляются и не изменяются.`;
      modal.confirm({
        title: `Удалить папку «${folder.name}»?`,
        content,
        okText: "Удалить",
        okButtonProps: { danger: true },
        cancelText: "Отмена",
        onOk: () =>
          runActions(
            {
              source_folder_id: folderId,
              folders: {
                action: "delete",
                source_ids: [folder.id],
                target_id: null,
              },
            },
            `Папка «${folder.name}» удалена`,
          ),
      });
    },
    [folderId, levelTitle, modal, runActions],
  );

  const handleDeleteProject = useCallback(
    (project: ProjectCardDto) => {
      const title = project.name.trim() ? project.name : project.project_name;
      modal.confirm({
        title: `Удалить проект «${title}» из папки «${levelTitle}»?`,
        content: `Проект будет убран только из этой папки. Он останется в корне «${ROOT_TITLE}» и в других папках, файлы проекта не удаляются.`,
        okText: "Удалить",
        okButtonProps: { danger: true },
        cancelText: "Отмена",
        onOk: () =>
          runActions(
            {
              source_folder_id: folderId,
              projects: {
                action: "delete",
                source_ids: [project.project_name],
                target_id: null,
              },
            },
            `Проект «${title}» удалён из папки`,
          ),
      });
    },
    [folderId, levelTitle, modal, runActions],
  );

  const handleSubmitFolderForm = useCallback(
    async (values: FolderFormValues) => {
      if (folderForm === null) {
        return;
      }
      if (folderForm.mode === "create") {
        await actions.create({ ...values, parent_id: folderId });
        message.success(`Папка «${values.name}» создана`);
      } else {
        await actions.update(folderForm.folder.id, values);
        message.success(`Папка «${values.name}» сохранена`);
      }
      setFolderForm(null);
    },
    [actions, folderForm, folderId, message],
  );

  const handleOpenFolder = useCallback(
    (folder: FolderCardDto) => openFolder(folder.id),
    [openFolder],
  );

  const handleRenameFolder = useCallback(
    (folder: FolderCardDto) => setFolderForm({ mode: "rename", folder }),
    [],
  );

  const rows = useMemo<ProjectsTableRow[]>(() => {
    const folderRows: ProjectsTableRow[] = selection.isGlobal
      ? []
      : foldersList.folders.map((folder) => ({
          kind: "folder",
          key: `folder:${folder.id}`,
          folder,
        }));
    const projectRows: ProjectsTableRow[] = projectsList.projects.map(
      (project) => ({
        kind: "project",
        key: `project:${project.project_name}`,
        project,
      }),
    );
    return [...folderRows, ...projectRows];
  }, [foldersList.folders, projectsList.projects, selection.isGlobal]);

  const crumbs = useMemo<FolderCrumb[]>(() => {
    const root: FolderCrumb = {
      key: ROOT_CRUMB_KEY,
      folderId: null,
      title: ROOT_TITLE,
      href: folderId === null ? null : folderHref(null),
    };
    const current = folderPath.folder;
    if (current === null) {
      return [root];
    }
    return [
      root,
      ...current.path.map((ancestor) => ({
        key: `crumb:${ancestor.id}`,
        folderId: ancestor.id,
        title: ancestor.name,
        href: folderHref(ancestor.id),
      })),
      {
        key: `crumb:${current.id}`,
        folderId: current.id,
        title: current.name,
        href: null,
      },
    ];
  }, [folderHref, folderId, folderPath.folder]);

  const error = folderPath.error ?? foldersList.error ?? projectsList.error;
  const loading =
    folderPath.loading || foldersList.loading || projectsList.loading;
  const retry = folderPath.error ? folderPath.reload : reload;
  const showDelete = !selection.isGlobal && folderId !== null;

  return (
    <>
      <TableViewLayout
        toolbar={
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              gap: 12,
            }}
          >
            <FolderBreadcrumbs crumbs={crumbs} dnd={dnd} />
            <ProjectsToolbarActions
              createDisabled={!levelReady}
              globalMode={filters.globalMode}
              resetDisabled={filters.isResetDisabled}
              onCreateFolder={() => setFolderForm({ mode: "create" })}
              onToggleGlobalMode={filters.toggleGlobalMode}
              onReset={filters.reset}
            />
          </div>
        }
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            height: "100%",
            minHeight: 0,
          }}
        >
          {folderPath.notFound ? (
            <Result
              status="404"
              title="Папка не найдена"
              subTitle="Папка удалена или ссылка устарела."
              extra={<Link href={folderHref(null)}>Перейти в «{ROOT_TITLE}»</Link>}
            />
          ) : null}
          {error ? (
            <div style={{ padding: "12px 16px 0", flexShrink: 0 }}>
              <Alert
                type="error"
                showIcon
                title={error}
                action={
                  <Button size="small" onClick={retry}>
                    Повторить
                  </Button>
                }
              />
            </div>
          ) : null}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: folderPath.notFound ? "none" : "flex",
              flexDirection: "column",
            }}
          >
            <ProjectsTable
              rows={rows}
              loading={loading}
              languages={filters.languages}
              nameFilter={filters.name}
              descriptionFilter={filters.description}
              sortBy={filters.sortBy}
              sortDir={filters.sortDir}
              onLanguagesChange={filters.setLanguages}
              onNameFilterChange={filters.setName}
              onDescriptionFilterChange={filters.setDescription}
              onSortCycle={filters.cycleSort}
              onSelectProject={handleSelectProject}
              onOpenProject={(project) => void handleOpenProject(project)}
              onOpenAccesses={handleOpenAccesses}
              onShareProject={handleShareProject}
              onOpenFolder={handleOpenFolder}
              onRenameFolder={handleRenameFolder}
              onDeleteFolder={handleDeleteFolder}
              onDeleteProject={showDelete ? handleDeleteProject : undefined}
              dnd={dnd}
            />
          </div>
        </div>
      </TableViewLayout>

      <ProjectDetailDrawer
        open={selectedProject !== null}
        initialTitle={selectedProject?.name}
        project={detail.project}
        loading={detail.loading}
        error={detail.error}
        onClose={() => setSelectedProject(null)}
        onReload={detail.reload}
      />

      <ProjectAccessesDrawer
        open={accessesProject !== null}
        projectTitle={accessesProject?.name}
        accesses={accessesState.accesses}
        loading={accessesState.loading}
        error={accessesState.error}
        onClose={handleCloseAccesses}
        onReload={accessesState.reload}
        onRevoke={accessesState.revokeAccess}
        onOpenStatistics={() => setStatisticsOpen(true)}
      />

      <AccessStatisticsModal
        open={statisticsOpen && accessesProject !== null}
        projectName={accessesProject?.projectName ?? null}
        projectTitle={accessesProject?.name}
        onClose={() => setStatisticsOpen(false)}
      />

      <FolderFormModal
        open={folderForm !== null}
        mode={folderForm?.mode ?? ("create" satisfies FolderFormMode)}
        initialValues={
          folderForm?.mode === "rename"
            ? {
                name: folderForm.folder.name,
                description: folderForm.folder.description,
              }
            : EMPTY_FORM
        }
        onClose={() => setFolderForm(null)}
        onSubmit={handleSubmitFolderForm}
      />

      <ProjectDropModal
        open={projectDrop !== null}
        projectTitle={projectDrop?.projectTitle ?? ""}
        targetTitle={projectDrop?.target.title ?? ""}
        fromRoot={folderId === null}
        pending={actions.pending}
        onCopy={() => void handleProjectDropAction("copy")}
        onMove={() => void handleProjectDropAction("move")}
        onCancel={() => setProjectDrop(null)}
      />

      <ShareProjectModal
        open={shareProject !== null}
        projectTitle={shareProject?.name ?? ""}
        onClose={() => setShareProject(null)}
        onCreateAccess={handleCreateAccess}
      />
    </>
  );
}
