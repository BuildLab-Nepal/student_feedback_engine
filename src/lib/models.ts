/** Frontend-facing shapes; all persistence is through Prisma/PostgreSQL. */
export type TeachingAssignment = { id: string; facultyKey: string; facultyName: string; photoUrl?: string; moduleName: string; moduleCode?: string; classType: string; section?: string; sections: string[]; sourceSemester?: string; createFaculty?: boolean };
export type SurveyRecord = { key: string; semester: string; academicYear: string; moduleName: string; moduleCode: string; faculty: string[]; assignments?: TeachingAssignment[]; isOpen: boolean };
