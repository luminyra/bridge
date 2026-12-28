export const enrollmentPaths = { parley: "/v1/admin/enrollments" } as const;
export type EnrollmentService = keyof typeof enrollmentPaths;
