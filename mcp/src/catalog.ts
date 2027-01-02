import type { Tool } from "@modelcontextprotocol/client";

import { type Name, names } from "../../src/places.ts";
import type { Endpoint, Upstream } from "./config.ts";
import { type Caller, Failure, type Upstreams } from "./upstream.ts";

// Operation is a tool of a service, under the name that search gives it.
export interface Operation {
  name: string;
  service: Name;
  upstream: Upstream;
  tool: Tool;
}

// Trouble is why a service offers nothing right now.
export interface Trouble {
  service: Name;
  reason: string;
}

// The service that a tool belongs to, where one process has several.
const serviceKey = "luminyra/service";

// The process that has a service beside its own.
const home: Partial<Record<Name, Name>> = { crew: "fleet", tide: "fleet", tug: "fleet", isle: "atoll" };

// ownerOf tells which of the services a tool of the upstream is shown under. A
// tool says so itself, or else its name may, as list_tug_builds does. Any
// other belongs to the service that the process is named after, or to the
// first that Deck has of it. It may be a service that Deck does not have.
export function ownerOf(tool: Tool, upstream: Upstream, peers: readonly Name[]): Name {
  const said = tool._meta?.[serviceKey];
  if (typeof said === "string" && (names as string[]).includes(said)) return said as Name;
  const main = upstream.services.map((name) => home[name] ?? name).find((name) => peers.includes(name)) ?? upstream.services[0];
  const words = tool.name.split("_");
  return peers.find((name) => home[name] === main && words.includes(name)) ?? main;
}

const freshFor = 5 * 60_000;
const downFor = 15_000;

interface Entry {
  tools?: Tool[];
  at: number;
  down?: { failure: Failure; at: number };
}

// Catalog keeps what each service offers for a few minutes, for all callers:
// the list is the same for everyone, and the service checks each call.
export class Catalog {
  readonly #upstreams: Upstreams;
  readonly #entries = new Map<Upstream, Entry>();
  readonly #now: () => number;

  constructor(upstreams: Upstreams, now = Date.now) {
    this.#upstreams = upstreams;
    this.#now = now;
  }

  // operations returns what the services offer, and what is wrong with those
  // that do not answer. Of one that answered before, it has the last list.
  async operations(endpoint: Endpoint, caller: Caller, { only, fresh = false }: { only?: Name; fresh?: boolean } = {}): Promise<{ operations: Operation[]; troubles: Trouble[] }> {
    const operations = new Map<string, Operation>();
    const troubles: Trouble[] = [];
    const asked = endpoint.upstreams.filter(({ services }) => !only || services.includes(only));
    const answers = await Promise.all(asked.map((upstream) => this.#tools(upstream, caller, fresh)));
    for (const [i, { tools, failure }] of answers.entries()) {
      const upstream = asked[i];
      const shown = upstream.services.filter((name) => !only || name === only);
      if (failure) troubles.push(...shown.map((service) => ({ service, reason: failure.reason })));
      for (const tool of tools) {
        const service = ownerOf(tool, upstream, endpoint.peers);
        const name = `${service}.${tool.name}`;
        if (shown.includes(service) && !operations.has(name)) operations.set(name, { name, service, upstream, tool });
      }
    }
    return { operations: [...operations.values()], troubles };
  }

  // find returns an operation by its name. One that is not in the list kept
  // may be new, so the service is asked again.
  async find(endpoint: Endpoint, caller: Caller, service: Name, name: string): Promise<{ operation?: Operation; trouble?: Trouble }> {
    for (const fresh of [false, true]) {
      const { operations, troubles } = await this.operations(endpoint, caller, { only: service, fresh });
      const operation = operations.find((each) => each.name === name);
      if (operation) return { operation };
      if (troubles.length) return { trouble: troubles[0] };
    }
    return {};
  }

  async #tools(upstream: Upstream, caller: Caller, fresh: boolean): Promise<{ tools: Tool[]; failure?: Failure }> {
    const entry = this.#entries.get(upstream);
    const tools = entry?.tools ?? [];
    if (!fresh && entry?.down && this.#now() - entry.down.at < downFor) return { tools, failure: entry.down.failure };
    if (!fresh && entry?.tools && this.#now() - entry.at < freshFor) return { tools };
    try {
      const listed = await this.#upstreams.list(upstream, caller);
      this.#entries.set(upstream, { tools: listed, at: this.#now() });
      return { tools: listed };
    } catch (error) {
      const failure = error instanceof Failure ? error : new Failure("it cannot list its operations: " + (error as Error).message);
      // A refusal is for this caller alone. An outage spares the others the wait.
      if (failure.outage) this.#entries.set(upstream, { tools: entry?.tools, at: entry?.at ?? 0, down: { failure, at: this.#now() } });
      return { tools, failure };
    }
  }
}
