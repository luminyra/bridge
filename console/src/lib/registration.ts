// closeSignUp at creation only disables identifiers. On servers supporting
// admission we must also close provider registration before provisioning.
export function needsClosure(app: { admission?: string; signUp?: string[] }) {
  return app.admission ? app.admission !== "closed" : app.signUp?.length !== 0;
}

export function closeRegistration(app: { admission?: string }) {
  return app.admission ? { identifiers: [], admission: "closed" } : { identifiers: [] };
}
