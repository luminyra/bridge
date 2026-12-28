export const enrollmentPaths = {
  beacon: "/v1/admin/enrollments",
  parley: "/v1/admin/enrollments",
  berth: "/v1/console/enrollments",
} as const;
export type EnrollmentService = keyof typeof enrollmentPaths;
export const isEnrollmentService = (name?: string): name is EnrollmentService => !!name && Object.hasOwn(enrollmentPaths, name);
export function mayEnroll(service: EnrollmentService, operator?: { canEnroll?: boolean; can_enroll?: boolean }) {
  return service === "berth" ? operator?.canEnroll === true : operator?.can_enroll === true;
}
