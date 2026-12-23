export interface CreatorCommand {
  readonly label: string;
  execute(): void;
  undo(): void;
}

export class CommandBus {
  private readonly undoStack: CreatorCommand[] = [];
  private readonly redoStack: CreatorCommand[] = [];
  private readonly maxDepth: number;

  constructor(maxDepth = 120) {
    this.maxDepth = maxDepth;
  }

  public execute(cmd: CreatorCommand): void {
    cmd.execute();
    this.undoStack.push(cmd);
    if (this.undoStack.length > this.maxDepth) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  public undo(): boolean {
    const cmd = this.undoStack.pop();
    if (!cmd) return false;
    cmd.undo();
    this.redoStack.push(cmd);
    return true;
  }

  public redo(): boolean {
    const cmd = this.redoStack.pop();
    if (!cmd) return false;
    cmd.execute();
    this.undoStack.push(cmd);
    return true;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }
}