"use client";

import { Alert, Button, Typography } from "antd";
import { useState } from "react";
import { TableViewLayout } from "@/ui";
import { useProjectDetail } from "../hooks/useProjectDetail";
import { useProjectsList } from "../hooks/useProjectsList";
import { ProjectDetailDrawer } from "./ProjectDetailDrawer";
import { ProjectsTable } from "./ProjectsTable";

type SelectedProject = {
  projectName: string;
  name: string;
};

export function ProjectsScreen() {
  const { projects, loading, error, reload } = useProjectsList();
  const [selectedProject, setSelectedProject] =
    useState<SelectedProject | null>(null);
  const detail = useProjectDetail(selectedProject?.projectName ?? null);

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
            <div
              data-testid="projects-toolbar-actions"
              aria-hidden="true"
            />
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
            onSelectProject={(project) =>
              setSelectedProject({
                projectName: project.project_name,
                name: project.name,
              })
            }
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
    </>
  );
}
