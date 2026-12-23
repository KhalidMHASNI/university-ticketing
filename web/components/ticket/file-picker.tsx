"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { IconButton } from "@/components/ui/button";
import { Progress } from "@/components/ui/due";
import { Icon } from "@/components/ui/icon";
import { acceptedFiles, judge, MAX_FILES, MAX_MEGABYTES, type PickedFile, sendFile } from "@/lib/files";
import { formatNumber, formatSize } from "@/lib/format";

/** The files chosen for a ticket and not there yet. `room` is how many it still takes. */
export function useFiles(room: number) {
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const lastId = useRef(0);
  const { files, ready } = judge(picked, room);

  const change = (id: number, change: Partial<PickedFile>) =>
    setPicked((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));
  const remove = (id: number) => setPicked((current) => current.filter((item) => item.id !== id));

  return {
    files,
    ready,
    remove,
    add(chosen: FileList) {
      const added = Array.from(chosen, (file) => ({ id: ++lastId.current, file }));
      setPicked((current) => [...current, ...added]);
    },
    /** One after the other; those that fail stay in the list with the reason. Returns how many got there. */
    async send(number: number, internal: boolean) {
      let sent = 0;
      for (const { id, file } of ready) {
        change(id, { problem: undefined, progress: 0 });
        const problem = await sendFile(number, file, internal, (progress) => change(id, { progress }));
        if (problem) change(id, { problem, progress: undefined });
        else {
          remove(id);
          sent++;
        }
      }
      return sent;
    },
  };
}

const never = () => () => {};

interface FilePickerProps extends Pick<ReturnType<typeof useFiles>, "files" | "add" | "remove"> {
  /** For a form that also works without JavaScript */
  name?: string;
  internal?: boolean;
  disabled: boolean;
}

export function FilePicker({ files, add, remove, name, internal, disabled }: FilePickerProps) {
  const t = useTranslations("files");
  const locale = useLocale();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isOver, setOver] = useState(false);
  // The API takes one file at a time, so a form that is sent without JavaScript must not hold several
  const hasScript = useSyncExternalStore(never, () => true, () => false);

  // A file dropped beside the field would open in place of the page, with everything typed in it
  useEffect(() => {
    const refuse = (event: DragEvent) => event.preventDefault();
    window.addEventListener("dragover", refuse);
    window.addEventListener("drop", refuse);
    return () => {
      window.removeEventListener("dragover", refuse);
      window.removeEventListener("drop", refuse);
    };
  }, []);

  return (
    <>
      <div
        onDragOver={() => setOver(!disabled)}
        onDragLeave={(event) => event.currentTarget.contains(event.relatedTarget as Node | null) || setOver(false)}
        onDrop={(event) => {
          setOver(false);
          if (!disabled) add(event.dataTransfer.files);
        }}
        className={`rounded-md border border-dashed p-3 transition-colors ${isOver ? "border-accent bg-accent-soft" : internal ? "border-note" : "border-control bg-sunken"}`}
      >
        <input
          ref={input}
          id={id}
          type="file"
          name={name}
          accept={acceptedFiles}
          multiple={hasScript}
          // With JavaScript the chosen files are in the list below and the field is empty again
          required={!hasScript}
          disabled={disabled}
          aria-describedby={`${id}-limits`}
          onChange={(event) => {
            add(event.target.files!);
            // So that the same file can be chosen again after it was removed
            event.target.value = "";
          }}
          className="peer sr-only noscript:not-sr-only noscript:mb-2 noscript:block noscript:w-full"
        />
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
          <label htmlFor={id} className={`button-secondary ${disabled ? "opacity-60" : ""}`}>
            <Icon name={internal ? "lock" : "clip"} />
            {t(internal ? "chooseInternal" : "choose")}
          </label>
          <span className="hidden text-sm pointer-fine:inline noscript:hidden" aria-hidden="true">
            {t("drop")}
          </span>
        </span>
        <p id={`${id}-limits`} className={`mt-2 text-sm ${internal ? "" : "text-muted"}`}>
          {t("limits", { max: formatNumber(MAX_MEGABYTES, locale), count: MAX_FILES, n: formatNumber(MAX_FILES, locale) })}
        </p>
      </div>
      <p role="status" className="sr-only">
        {files.length > 0 && t("chosen", { count: files.length, n: formatNumber(files.length, locale) })}
      </p>
      {files.length > 0 && (
        <ul className="mt-3 grid gap-3">
          {files.map(({ id: fileId, file, problem, progress }) => (
            <li key={fileId} className="flex items-start gap-2">
              <div className="min-w-0 grow text-sm">
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <bdi className="font-medium [overflow-wrap:anywhere]">{file.name}</bdi>
                  <span className={internal ? "" : "text-muted"}>{formatSize(file.size, locale)}</span>
                </p>
                {progress !== undefined && (
                  <span className="mt-1 grid gap-1">
                    {t("sending", { n: formatNumber(Math.round(progress * 100), locale) })}
                    <Progress value={progress} className={internal ? "fill-note" : "fill-accent"} />
                  </span>
                )}
                {problem && (
                  <strong role="alert" className="block font-semibold text-danger">
                    {t(`problems.${problem}`, { max: formatNumber(MAX_MEGABYTES, locale) })}
                  </strong>
                )}
              </div>
              {!disabled && (
                <IconButton
                  icon="close"
                  label={t("remove", { name: file.name })}
                  onClick={() => {
                    remove(fileId);
                    input.current?.focus();
                  }}
                  className="-my-1"
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
