/** What a browser remembers about the look, each in a cookie of that name. The first value is the default. */
export const preferences = {
  theme: ["system", "light", "dark"],
  sidebar: ["open", "collapsed"],
} as const;

export type Preference = keyof typeof preferences;
export type Theme = (typeof preferences)["theme"][number];

export const YEAR_SECONDS = 31_536_000;

export function isPreference(name: string, value: unknown): name is Preference {
  return Object.hasOwn(preferences, name) && (preferences[name as Preference] as readonly unknown[]).includes(value);
}

export function readPreference<Name extends Preference>(name: Name, value: string | undefined) {
  return (isPreference(name, value) ? value : preferences[name][0]) as (typeof preferences)[Name][number];
}

/** In the browser: at once, without asking the server for the page again. */
export function applyPreference(name: Preference, value: string) {
  document.documentElement.dataset[name] = value;
  document.cookie = `${name}=${value}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
  document.dispatchEvent(new Event(CHANGED));
}

const CHANGED = "preference";

/** For useSyncExternalStore: the theme can be changed in more than one place. */
export function onPreferenceChange(changed: () => void) {
  document.addEventListener(CHANGED, changed);
  return () => document.removeEventListener(CHANGED, changed);
}
