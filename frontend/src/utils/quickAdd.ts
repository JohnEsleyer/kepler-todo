import { Project } from '../types/todo';

export interface ParsedQuickAdd {
  /** Final task title after stripping matched leading `$Project:` / `#Tag:` segments. */
  title: string;
  /** Matched project from a leading `$Name:` token, if any. */
  matchedProject: Project | null;
  /** True when the user explicitly wrote `$Inbox:` (and no project is literally named "Inbox"). */
  explicitInbox: boolean;
  /** Raw name of an unmatched leading `$Name:` token (only when it contains letters). */
  unknownProject: string | null;
  /** Deduplicated lowercase tags parsed from leading `#Tag:` segments. */
  tags: string[];
  /** True when at least one project or tag directive was consumed. */
  hasTokens: boolean;
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[\s_-]+/g, '');
}

/**
 * Matches a `$Name:` token against existing projects:
 * 1. Exact case-insensitive match (e.g. "$Kepler Notes:" -> "Kepler Notes").
 * 2. Unique normalized match ignoring spaces, hyphens, and underscores
 *    (e.g. "$ProjectA:" -> "Project A", "$kepler-notes:" -> "Kepler Notes").
 */
export function findMatchingProject(rawName: string, projects: Project[]): Project | null {
  const trimmed = rawName.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  const exact = projects.find((p) => p.name.trim().toLowerCase() === lower);
  if (exact) return exact;

  const key = normalizeKey(trimmed);
  if (key) {
    const normalized = projects.filter((p) => normalizeKey(p.name) === key);
    if (normalized.length === 1) return normalized[0];
  }

  return null;
}

/**
 * Parses leading colon-delimited quick-add directives from a task input string:
 * - `$Project: Title` -> assigns task to matching project (or `$Inbox:`)
 * - `#Tag: Title`     -> attaches normalized lowercase tag
 * - `$ProjectA: #Authentication: Title` -> combines project + tags in any order
 *
 * Parsing stops at the first non-directive segment so colons inside the task
 * title (URLs, timestamps, descriptions) are always preserved verbatim.
 * Currency-like prefixes such as `$100: coffee budget` are left untouched.
 */
export function parseQuickAddInput(input: string, projects: Project[]): ParsedQuickAdd {
  let rest = input.trimStart();
  let matchedProject: Project | null = null;
  let explicitInbox = false;
  let unknownProject: string | null = null;
  const tags: string[] = [];
  const seenTags = new Set<string>();
  let hasTokens = false;

  while (rest.startsWith('$') || rest.startsWith('#')) {
    const colonIdx = rest.indexOf(':');
    if (colonIdx === -1) break;

    const marker = rest[0];
    const rawValue = rest.slice(1, colonIdx).trim();
    const after = rest.slice(colonIdx + 1).trimStart();

    if (!rawValue) break;

    if (marker === '$') {
      // Only consume a single project directive.
      if (matchedProject || explicitInbox) break;

      const project = findMatchingProject(rawValue, projects);
      if (project) {
        matchedProject = project;
        hasTokens = true;
        rest = after;
        continue;
      }
      if (rawValue.toLowerCase() === 'inbox') {
        explicitInbox = true;
        hasTokens = true;
        rest = after;
        continue;
      }
      // Avoid flagging currency amounts like "$100: budget" as missing projects.
      if (/[a-zA-Z]/.test(rawValue)) {
        unknownProject = rawValue;
      }
      break;
    }

    // marker === '#'
    const tag = rawValue.toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!tag) break;
    if (!seenTags.has(tag)) {
      seenTags.add(tag);
      tags.push(tag);
    }
    hasTokens = true;
    rest = after;
  }

  return {
    title: rest.trim(),
    matchedProject,
    explicitInbox,
    unknownProject,
    tags,
    hasTokens,
  };
}
