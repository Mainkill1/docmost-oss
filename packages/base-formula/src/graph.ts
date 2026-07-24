/**
 * BaseFormulaGraph — dependency graph over formula properties.
 *
 * Nodes are property ids; a formula node carries the property ids it reads
 * (`dependencies`). Some dependencies are other formulas (graph edges), others
 * are plain data properties (leaves). Provides:
 *   - direct deps and reverse deps (dependents)
 *   - the set of formulas affected by a set of changed properties
 *   - a topological `evalOrder` for recompute (deps before dependents)
 *   - cycle detection when adding a formula (rejects circular references)
 */

export class CycleError extends Error {
  constructor(
    message: string,
    public cycle: string[],
  ) {
    super(message);
    this.name = "CycleError";
  }
}

export interface FormulaNodeInput {
  id: string;
  dependencies: string[];
}

export class BaseFormulaGraph {
  /** formula id -> its dependency property ids (order preserved, de-duped). */
  private readonly deps = new Map<string, string[]>();
  /** any property id -> set of formula ids that read it. */
  private readonly reverse = new Map<string, Set<string>>();

  /** Build from a list of formula properties (rejects any circular set). */
  static from(formulas: FormulaNodeInput[]): BaseFormulaGraph {
    const g = new BaseFormulaGraph();
    for (const f of formulas) g.addFormula(f.id, f.dependencies);
    return g;
  }

  /** Is this property id a formula tracked by the graph? */
  isFormula(id: string): boolean {
    return this.deps.has(id);
  }

  /** Direct dependency property ids of a formula (empty if unknown). */
  directDeps(id: string): string[] {
    return this.deps.get(id) ?? [];
  }

  /** Formula ids that directly depend on the given property id. */
  dependents(id: string): string[] {
    return [...(this.reverse.get(id) ?? [])];
  }

  /**
   * Add a formula property with its dependencies. Throws {@link CycleError} if
   * doing so would introduce a circular reference among formulas; the graph is
   * left unchanged in that case.
   */
  addFormula(id: string, dependencies: string[]): void {
    const deduped = [...new Set(dependencies)];
    const cycle = this.findCycle(id, deduped);
    if (cycle) {
      throw new CycleError(
        `Adding formula '${id}' creates a cycle: ${cycle.join(" -> ")}`,
        cycle,
      );
    }
    // remove any prior edges for this id, then commit.
    this.removeFormula(id);
    this.deps.set(id, deduped);
    for (const d of deduped) {
      let set = this.reverse.get(d);
      if (!set) {
        set = new Set();
        this.reverse.set(d, set);
      }
      set.add(id);
    }
  }

  /** Remove a formula and its edges (no-op if absent). */
  removeFormula(id: string): void {
    const prior = this.deps.get(id);
    if (!prior) return;
    for (const d of prior) {
      const set = this.reverse.get(d);
      if (set) {
        set.delete(id);
        if (set.size === 0) this.reverse.delete(d);
      }
    }
    this.deps.delete(id);
  }

  /**
   * Would adding `id` with `dependencies` create a cycle? Returns the offending
   * path (including `id` at both ends) or null. Considers the prospective edges
   * plus all currently-registered formula edges.
   */
  findCycle(id: string, dependencies: string[]): string[] | null {
    // DFS from each formula-dependency following existing formula edges,
    // looking for a path back to `id`.
    const target = id;
    const path: string[] = [id];
    const visited = new Set<string>();

    const dfs = (node: string): string[] | null => {
      if (node === target) return [...path, target];
      if (visited.has(node)) return null;
      visited.add(node);
      path.push(node);
      for (const next of this.deps.get(node) ?? []) {
        const found = dfs(next);
        if (found) return found;
      }
      path.pop();
      return null;
    };

    for (const dep of dependencies) {
      // only formula dependencies can participate in a cycle
      if (dep === target) return [id, id];
      if (this.deps.has(dep)) {
        const found = dfs(dep);
        if (found) return found;
      }
    }
    return null;
  }

  /**
   * All formulas transitively affected by changes to `changedPropIds`
   * (dependents, and their dependents, ...). Returned in topological
   * evaluation order so a recompute can walk the result directly.
   */
  affectedFormulas(changedPropIds: Iterable<string>): string[] {
    const affected = new Set<string>();
    const stack: string[] = [];
    for (const p of changedPropIds) {
      for (const f of this.reverse.get(p) ?? []) stack.push(f);
    }
    while (stack.length) {
      const f = stack.pop()!;
      if (affected.has(f)) continue;
      affected.add(f);
      // a formula is itself a property others may read
      for (const dep of this.reverse.get(f) ?? []) stack.push(dep);
    }
    return this.evalOrder().filter((id) => affected.has(id));
  }

  /**
   * Topological order of all formula nodes (a dependency appears before the
   * formulas that read it). Throws {@link CycleError} if a cycle exists (should
   * not happen given addFormula rejects cycles).
   */
  evalOrder(): string[] {
    const indegree = new Map<string, number>();
    for (const id of this.deps.keys()) indegree.set(id, 0);
    // edge dep(formula) -> id ; count incoming formula edges per id
    for (const [id, ds] of this.deps) {
      for (const d of ds) {
        if (this.deps.has(d)) {
          indegree.set(id, (indegree.get(id) ?? 0) + 1);
        }
      }
    }
    const queue: string[] = [];
    for (const [id, deg] of indegree) if (deg === 0) queue.push(id);
    queue.sort(); // deterministic ordering among independent nodes
    const order: string[] = [];
    while (queue.length) {
      const id = queue.shift()!;
      order.push(id);
      for (const dependent of this.reverse.get(id) ?? []) {
        if (!this.deps.has(dependent)) continue;
        const deg = (indegree.get(dependent) ?? 0) - 1;
        indegree.set(dependent, deg);
        if (deg === 0) {
          // insert keeping deterministic order
          const idx = queue.findIndex((q) => q > dependent);
          if (idx === -1) queue.push(dependent);
          else queue.splice(idx, 0, dependent);
        }
      }
    }
    if (order.length !== this.deps.size) {
      const remaining = [...this.deps.keys()].filter(
        (id) => !order.includes(id),
      );
      throw new CycleError(
        `Cycle detected among formulas: ${remaining.join(", ")}`,
        remaining,
      );
    }
    return order;
  }
}
