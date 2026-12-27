import type { components } from "./api-schema";

export type Attachment = components["schemas"]["Attachment"];

/** Files that requesters see and internal ones are counted apart. */
export const MAX_FILES = 20;
export const MAX_MEGABYTES = 10;
const MAX_BYTES = MAX_MEGABYTES * 1024 * 1024;
const extensions = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".docx", ".xlsx", ".odt", ".ods", ".txt", ".csv", ".log", ".md"];
export const acceptedFiles = extensions.join();

const problems = {
  400: "unreadable",
  401: "unauthorized",
  403: "forbidden",
  404: "notFound",
  409: "conflict",
  413: "tooLarge",
  415: "type",
  422: "virus",
  429: "busy",
  502: "unavailable",
} as const;

/** Each one has a message under `files.problems`. */
export type FileProblem = (typeof problems)[keyof typeof problems] | "empty" | "tooMany";

export function fileProblem(status: number): FileProblem {
  return problems[status as keyof typeof problems] ?? "unavailable";
}

/** What a page is told in its address, after a download that failed or an upload without JavaScript. */
export function isFileOutcome(value: unknown): value is FileProblem | "added" {
  return value === "added" || Object.values<unknown>(problems).includes(value);
}

/** What the API would refuse anyway, said before the file travels. It decides itself, from the content. */
export function checkFile({ name, size, type }: Pick<File, "name" | "size" | "type">): FileProblem | undefined {
  if (!type.startsWith("text/") && !extensions.some((extension) => name.toLowerCase().endsWith(extension))) return "type";
  if (size === 0) return "empty";
  if (size > MAX_BYTES) return "tooLarge";
}

export interface PickedFile {
  id: number;
  file: File;
  problem?: FileProblem;
  /** From 0 to 1, only while it is on its way */
  progress?: number;
}

/** The files that can be sent, again perhaps; those over the limit of the ticket are marked. */
export function judge(files: PickedFile[], room: number): { files: PickedFile[]; ready: PickedFile[] } {
  const ready: PickedFile[] = [];
  const judged = files.map((picked) => {
    // The API's own refusal of a type stays; other problems may be gone the next time
    const refused = checkFile(picked.file) ?? (picked.problem === "type" ? "type" : undefined);
    if (refused) return { ...picked, problem: refused };
    if (ready.length >= room) return { ...picked, problem: "tooMany" as const };
    ready.push(picked);
    return picked;
  });
  return { files: judged, ready };
}

/** In the browser. XMLHttpRequest, because fetch does not tell how much has been sent. */
export function sendFile(number: number, file: File, internal: boolean, onProgress: (progress: number) => void) {
  return new Promise<FileProblem | undefined>((resolve) => {
    const body = new FormData();
    body.set("internal", String(internal));
    body.set("file", file);
    const request = new XMLHttpRequest();
    request.upload.onprogress = ({ loaded, total }) => onProgress(loaded / total);
    request.onload = () => resolve(request.status === 204 ? undefined : fileProblem(request.status));
    request.onerror = () => resolve("unavailable");
    request.open("POST", `/api/tickets/${number}/attachments`);
    request.send(body);
  });
}
