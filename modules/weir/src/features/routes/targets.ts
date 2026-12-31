import { z } from "zod";

import { required, whole } from "../../lib/schemas.ts";

export const target = z.object({ type: z.enum(["model", "route"]), provider: z.string(), model: z.string().trim(), route: z.string(), priority: whole(), weight: whole() });

type Target = z.output<typeof target>;

// untouched is a row nothing was entered in, which is no target.
const untouched = (x: Target) => x.type === "model" && !x.provider && !x.model && x.priority === undefined && x.weight === undefined;

// targets are the rows of the form. One that is half filled in is an error,
// as leaving it out would save a route without it.
export const targets = z.array(target).superRefine((rows, ctx) => {
  rows.forEach((x, i) => {
    if (untouched(x)) return;
    for (const field of x.type === "route" ? (["route"] as const) : (["provider", "model"] as const)) {
      const r = required.safeParse(x[field]);
      if (!r.success) ctx.addIssue({ code: "custom", path: [i, field], message: r.error.issues[0].message });
    }
  });
});

// targetsOf is the rows as the API takes them.
export const targetsOf = (rows: Target[]) =>
  rows.filter((x) => !untouched(x)).map((x) => ({ ...(x.type === "route" ? { route: x.route } : { provider: x.provider, model: x.model }), priority: x.priority || undefined, weight: x.weight || undefined }));
