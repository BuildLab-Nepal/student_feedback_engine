import type { SurveyRecord, TeachingAssignment } from "./models";

export const CLASS_TYPES = ["Lecture", "Tutorial", "Practical"] as const;

export function normalizeSection(value: string) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}

/** Keeps imported semester labels predictable without changing their saved display name. */
export function normalizeSemester(value: string) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export function facultyKey(name: string) {
  return String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function legacyAssignments(survey: SurveyRecord): TeachingAssignment[] {
  return (survey.faculty || []).map((facultyName, index) => ({ id: `legacy-${survey.key}-${index}`, facultyKey: facultyKey(facultyName), facultyName, moduleName: survey.moduleName, moduleCode: survey.moduleCode, classType: "Lecture", sections: [] }));
}

export function surveyAssignments(survey: SurveyRecord): TeachingAssignment[] {
  return survey.assignments?.length ? survey.assignments : legacyAssignments(survey);
}

export function assignmentsForSection(survey: SurveyRecord, section: string) {
  const normalized = normalizeSection(section);
  return surveyAssignments(survey).filter((item) => {
    const assignmentSection = normalizeSection(item.section || "");
    return assignmentSection ? assignmentSection === normalized : !item.sections?.length || item.sections.map(normalizeSection).includes(normalized);
  });
}

export function mergeImportedAssignments(saved: TeachingAssignment[], incoming: TeachingAssignment[], replaceTypes: boolean) {
  const moduleSection = (row: TeachingAssignment) =>
    JSON.stringify([normalizeSection(row.section || row.sections[0] || ""), row.moduleCode?.trim() || "", row.moduleName.trim()]);
  const identity = (row: TeachingAssignment) => JSON.stringify([moduleSection(row), row.facultyKey || row.facultyName.toLowerCase()]);
  const typesOf = (row: TeachingAssignment) => CLASS_TYPES.filter((type) => row.classType.includes(type));
  const byIdentity = new Map(incoming.map((row) => [identity(row), row]));
  const covered = new Map<string, Set<string>>();
  for (const row of incoming) {
    const key = moduleSection(row);
    const types = covered.get(key) || new Set<string>();
    for (const type of typesOf(row)) types.add(type);
    covered.set(key, types);
  }
  const rows: TeachingAssignment[] = [];
  for (const row of saved) {
    const key = identity(row);
    const imported = byIdentity.get(key);
    byIdentity.delete(key);
    const keep = !replaceTypes ? [] : typesOf(row).filter((type) => !covered.get(moduleSection(row))?.has(type));
    if (imported) {
      const importedTypes = typesOf(imported);
      rows.push({ ...imported, id: row.id, classType: CLASS_TYPES.filter((type) => keep.includes(type) || importedTypes.includes(type)).join(", ") });
    } else if (!replaceTypes || keep.length) rows.push(replaceTypes ? { ...row, classType: keep.join(", ") } : row);
  }
  return [...rows, ...byIdentity.values()];
}
