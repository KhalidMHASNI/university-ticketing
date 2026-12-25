import "server-only";
import { notFound } from "next/navigation";
import { api, getRole, type Result } from "./api";

/**
 * How admin pages read from the API: for anybody else the page does not exist, and nothing is asked for.
 * In each page and not in a layout, which would not keep the page inside it from loading.
 */
export async function adminApi<T>(path: string): Promise<Result<T>> {
  const role = await getRole();
  // Without a role the API answers why
  if (role && role !== "ADMIN") notFound();
  return api<T>(path);
}
