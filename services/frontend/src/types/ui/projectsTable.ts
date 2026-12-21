import type { FolderCardDto } from "@/types/api/folders";
import type { ProjectCardDto } from "@/types/api/projects";

/** Строка таблицы «Проекты»: папка текущего уровня или проект. */
export type ProjectsTableRow =
  | { kind: "folder"; key: string; folder: FolderCardDto }
  | { kind: "project"; key: string; project: ProjectCardDto };

/** Перетаскиваемый элемент таблицы. */
export type ProjectsDragItem =
  | { kind: "folder"; id: string; title: string }
  | { kind: "project"; projectName: string; title: string };

/** Цель отпускания: папка (`folderId`) или корень «Проекты» (`null`). */
export type ProjectsDropTarget = {
  key: string;
  folderId: string | null;
  title: string;
};

/** Значения формы папки до обрезки пробелов. */
export type FolderFormValues = {
  name: string;
  description: string;
};

/** Ошибки клиентской валидации формы папки по полям. */
export type FolderFormErrors = Partial<Record<keyof FolderFormValues, string>>;
