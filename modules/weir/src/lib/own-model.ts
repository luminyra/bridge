import type { Model } from "./api.ts";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// ownModel is the admin's own settings that weir uses for a model: those of
// "<preset>/<model>" where they have a price, else those of the model
// anywhere. Names match whatever their case, as in weir.
export function ownModel(models: Model[], model: string, preset?: string): Model | undefined {
  const at = preset ? models.find((m) => same(m.name, `${preset}/${model}`)) : undefined;
  return at?.price ? at : (models.find((m) => same(m.name, model)) ?? at);
}
