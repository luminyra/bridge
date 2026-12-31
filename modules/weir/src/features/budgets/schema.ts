import { z } from "zod";

import { decimal, required } from "../../lib/schemas.ts";

// custom is the choice of a window of another length.
export const custom = "custom";

export const schema = z
  .object({
    // fresh is a new budget, which names its subject.
    fresh: z.boolean(),
    // who is a new budget's subject, kind:id, picked from one list.
    who: z.string(),
    limits: z.array(z.object({ window: z.string(), duration: z.string().trim(), max: required.pipe(decimal) })),
  })
  .superRefine((v, ctx) => {
    const who = required.safeParse(v.who);
    if (v.fresh && !who.success) ctx.addIssue({ code: "custom", path: ["who"], message: who.error.issues[0].message });
    v.limits.forEach((l, i) => {
      if (l.window !== custom) return;
      const d = required.safeParse(l.duration);
      if (!d.success) ctx.addIssue({ code: "custom", path: ["limits", i, "duration"], message: d.error.issues[0].message });
    });
  });

export type Values = z.input<typeof schema>;

// limitsOf is the form's limits as the API takes them, which replace those
// the budget has.
export const limitsOf = (v: z.output<typeof schema>) => v.limits.map((l) => ({ window: l.window === custom ? l.duration : l.window, max: l.max }));
