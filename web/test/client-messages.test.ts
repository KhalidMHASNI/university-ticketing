import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { administration, everywhere } from "@/lib/client-messages";
import messages from "@/messages/fr.json";

const web = join(import.meta.dirname, "..");
const read = (file: string) => readFileSync(join(web, file), "utf8");
const slashes = (file: string) => file.replaceAll("\\", "/");

function imports(file: string): string[] {
  return [...read(file).matchAll(/^import (?!type )[^;]*?from "([^"]+)"/gm)].flatMap(([, name]) => {
    const path = name!.startsWith("@/") ? name!.slice(2) : name!.startsWith(".") ? slashes(join(dirname(file), name!)) : undefined;
    return path ? [`${path}.tsx`, `${path}.ts`].filter((candidate) => existsSync(join(web, candidate))) : [];
  });
}

/** Every file that reaches the browser through these: "use client" also counts for what such a file imports. */
function inBrowser(starts: string[]): Set<string> {
  const found = new Set<string>();
  const visit = (file: string) => {
    if (found.has(file) || read(file).includes('"use server"')) return;
    found.add(file);
    imports(file).forEach(visit);
  };
  starts.filter((file) => read(file).startsWith('"use client"')).forEach(visit);
  return found;
}

/** The first part of the keys that a file uses. */
function namespaces(file: string): string[] {
  return [...read(file).matchAll(/(\w+) = useTranslations\(([^)]*)\)/g)].flatMap(([, t, argument]) => {
    if (argument) {
      const [, namespace] = argument.match(/^"(\w+)[\w.]*"$/) ?? [];
      // A name that is only known in the browser could be any
      expect(namespace, `${file}: useTranslations(${argument})`).toBeDefined();
      return [namespace!];
    }
    const calls = read(file).split(new RegExp(`\\b${t}\\(`)).slice(1);
    // Up to the end of the call: a key can be in either branch of a condition
    return calls.flatMap((call) => [...call.split(/\)[;}\s,]/)[0]!.matchAll(/["`](\w+)(?=[."`])/g)].map(([, key]) => key!)).filter((key) => key in messages);
  });
}

test("the browser gets the texts that its components use, and no others", () => {
  const files = globSync("{app,components}/**/*.tsx", { cwd: web }).map(slashes);
  const isAdmin = (file: string) => /\/admin\//.test(file);
  const usedBy = (starts: string[]) => new Set([...inBrowser(starts)].flatMap(namespaces));
  const outside = usedBy(files.filter((file) => !isAdmin(file)));
  expect([...outside].sort()).toEqual([...everywhere]);
  expect([...usedBy(files.filter(isAdmin))].filter((name) => !outside.has(name)).sort()).toEqual([...administration]);
});
