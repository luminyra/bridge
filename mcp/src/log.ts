// Log writes one line of JSON. What goes in names operations and outcomes,
// never arguments, results or tokens.
export type Log = (msg: string, fields?: Record<string, string | number>) => void;

export const log: Log = (msg, fields) => {
  process.stdout.write(JSON.stringify({ time: new Date().toISOString(), msg, ...fields }) + "\n");
};
