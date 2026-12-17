export interface ISubsystem<TContext> {
  readonly id: string;
  tick(ctx: TContext, dt: number): void;
}

export class SafeRunner<TContext> {
  private readonly subsystems = new Map<string, ISubsystem<TContext>>();
  private readonly faulted = new Set<string>();

  public register(subsystem: ISubsystem<TContext>): void {
    this.subsystems.set(subsystem.id, subsystem);
    this.faulted.delete(subsystem.id);
  }

  public unregister(id: string): void {
    this.subsystems.delete(id);
    this.faulted.delete(id);
  }

  public tickAll(ctx: TContext, dt: number): void {
    for (const [id, sub] of this.subsystems) {
      if (this.faulted.has(id)) continue;
      try {
        sub.tick(ctx, dt);
      } catch (error) {
        this.faulted.add(id);
        console.error(`[SafeRunner] Subsystem "${id}" isolated after error:`, error);
      }
    }
  }

  public getFaultedIds(): readonly string[] {
    return Array.from(this.faulted);
  }
}