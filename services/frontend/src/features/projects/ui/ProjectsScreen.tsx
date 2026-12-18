"use client";

import { Alert, App, Button, Typography } from "antd";
import { useCallback, useState } from "react";
import type { CreateProjectAccessRequestDto } from "@/types/api/projectAccess";
import type { ProjectCardDto } from "@/types/api/projects";
import { TableViewLayout } from "@/ui";
import { useProjectAccesses } from "../hooks/useProjectAccesses";
import { useProjectDetail } from "../hooks/useProjectDetail";
import { useProjectsList } from "../hooks/useProjectsList";
import {
  createProjectAccess,
  createTeacherEntry,
} from "../services/projectAccess";
import { resolveProjectsErrorMessage } from "../services/projects";
import { ProjectAccessesDrawer } from "./ProjectAccessesDrawer";
import { ProjectDetailDrawer } from "./ProjectDetailDrawer";
import { ProjectsTable } from "./ProjectsTable";
import { ShareProjectModal } from "./ShareProjectModal";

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
  const { message } = App.useApp();
  const { projects, loading, error, reload } = useProjectsList();
  const [selectedProject, setSelectedProject] =
    useState<SelectedProject | null>(null);
  const [accessesProject, setAccessesProject] =
    useState<SelectedProject | null>(null);
  const [shareProject, setShareProject] = useState<SelectedProject | null>(
    null,
  );

  const detail = useProjectDetail(selectedProject?.projectName ?? null);
  const accessesState = useProjectAccesses(accessesProject?.projectName ?? null);
  const { reload: reloadAccesses } = accessesState;

  const handleSelectProject = useCallback((project: ProjectCardDto) => {
    setAccessesProject(null);
    setSelectedProject(toSelected(project));
  }, []);

  const handleOpenAccesses = useCallback((project: ProjectCardDto) => {
    setSelectedProject(null);
    setAccessesProject(toSelected(project));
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
            <Typography.Title level={4} style={{ margin: 0 }}>
              Проекты
            </Typography.Title>
            <div data-testid="projects-toolbar-actions" aria-hidden="true" />
          </div>
        }
      >
        {error ? (
          <div style={{ padding: 16 }}>
            <Alert
              type="error"
              showIcon
              title={error}
              action={
                <Button size="small" onClick={reload}>
                  Повторить
                </Button>
              }
            />
          </div>
        ) : (
          <ProjectsTable
            projects={projects}
            loading={loading}
            onSelectProject={handleSelectProject}
            onOpenProject={(project) => void handleOpenProject(project)}
            onOpenAccesses={handleOpenAccesses}
            onShareProject={handleShareProject}
          />
        )}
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
        onClose={() => setAccessesProject(null)}
        onReload={accessesState.reload}
        onDelete={accessesState.deleteAccess}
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
