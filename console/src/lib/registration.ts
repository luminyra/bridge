interface Registration {
  admission?: string;
  signUp?: string[];
}

// closeSignUp at creation only disables identifiers. On servers supporting
// admission we must also close provider registration before provisioning.
// Admission is the policy of every app that shares the users, though, so one
// that joins them (shared) only disables its own identifiers.
export function needsClosure(app: Registration, shared: boolean) {
  return app.admission && !shared ? app.admission !== "closed" : app.signUp?.length !== 0;
}

export function closeRegistration(app: Registration, shared: boolean) {
  return app.admission && !shared ? { identifiers: [], admission: "closed" } : { identifiers: [] };
}
