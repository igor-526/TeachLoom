"use client";

import { FilterOutlined } from "@ant-design/icons";
import { Alert, App, Button, Tooltip, Typography } from "antd";
import { useCallback, useState } from "react";
import type { CreateProjectAccessRequestDto } from "@/types/api/projectAccess";
import type { ProjectCardDto } from "@/types/api/projects";
import { TableViewLayout } from "@/ui";
import { useProjectAccesses } from "../hooks/useProjectAccesses";
import { useProjectDetail } from "../hooks/useProjectDetail";
import { useProjectsFilters, useProjectsList } from "../hooks/useProjectsList";
import {
  createProjectAccess,
  createTeacherEntry,
} from "../services/projectAccess";
import { resolveProjectsErrorMessage } from "../services/projects";
import { AccessStatisticsModal } from "./AccessStatisticsModal";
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
  const filters = useProjectsFilters();
  const { projects, loading, error, reload } = useProjectsList(
    filters.appliedQuery,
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
            <div data-testid="projects-toolbar-actions">
              <Tooltip title="Сбросить все фильтры">
                <Button
                  danger
                  variant="outlined"
                  icon={<FilterOutlined />}
                  disabled={filters.isResetDisabled}
                  onClick={filters.reset}
                >
                  Сбросить
                </Button>
              </Tooltip>
            </div>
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
          {error ? (
            <div style={{ padding: "12px 16px 0", flexShrink: 0 }}>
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
          ) : null}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <ProjectsTable
              projects={projects}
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

      <ShareProjectModal
        open={shareProject !== null}
        projectTitle={shareProject?.name ?? ""}
        onClose={() => setShareProject(null)}
        onCreateAccess={handleCreateAccess}
      />
    </>
  );
}
