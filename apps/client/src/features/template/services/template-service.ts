import api from "@/lib/api-client";
import { IPage } from "@/features/page/types/page.types.ts";
import {
  ICreateTemplateInput,
  IDeleteTemplateInput,
  IListTemplatesParams,
  ITemplate,
  ITemplateInfoParams,
  ITemplateList,
  IUpdateTemplateInput,
  IUseTemplateInput,
} from "@/features/template/types/template.types.ts";

/**
 * Thin transport layer over the existing `/templates` RPC endpoints. Every
 * call is a JWT-authenticated POST returning HTTP 200; the api-client
 * interceptor already unwraps `{ data }`, so each function returns `.data`.
 */

export async function listTemplates(
  params: IListTemplatesParams,
): Promise<ITemplateList> {
  const req = await api.post<ITemplateList>("/templates", params);
  return req.data;
}

/** Full record including `content`; use for preview/editor hydration. */
export async function getTemplate(
  params: ITemplateInfoParams,
): Promise<ITemplate> {
  const req = await api.post<ITemplate>("/templates/info", params);
  return req.data;
}

export async function createTemplate(
  input: ICreateTemplateInput,
): Promise<ITemplate> {
  const req = await api.post<ITemplate>("/templates/create", input);
  return req.data;
}

export async function updateTemplate(
  input: IUpdateTemplateInput,
): Promise<ITemplate> {
  const req = await api.post<ITemplate>("/templates/update", input);
  return req.data;
}

export async function deleteTemplate(
  input: IDeleteTemplateInput,
): Promise<void> {
  await api.post("/templates/delete", input);
}

/** Spawn a page from a template; returns the created page for navigation. */
export async function useTemplateToCreatePage(
  input: IUseTemplateInput,
): Promise<IPage> {
  const req = await api.post<IPage>("/templates/use", input);
  return req.data;
}
