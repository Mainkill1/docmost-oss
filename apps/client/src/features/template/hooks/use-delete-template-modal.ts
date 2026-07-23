import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import { useDeleteTemplateMutation } from "@/features/template/queries/template-query.ts";
import { ITemplate } from "@/features/template/types/template.types.ts";

/**
 * Centered destructive confirm for template deletion (§2.1). On confirm it
 * fires the delete mutation, which removes the card from every cached list
 * slice and shows the "Template deleted" notification.
 */
export function useDeleteTemplateModal() {
  const { t } = useTranslation();
  const deleteMutation = useDeleteTemplateMutation();

  const openDeleteModal = (template: Pick<ITemplate, "id">) => {
    modals.openConfirmModal({
      title: t("Delete template"),
      children: t("Are you sure you want to delete this template?"),
      centered: true,
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => deleteMutation.mutate({ templateId: template.id }),
    });
  };

  return { openDeleteModal, isDeleting: deleteMutation.isPending } as const;
}
