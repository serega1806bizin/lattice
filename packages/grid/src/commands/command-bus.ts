export interface Command {
  readonly label: string;
  do(): void;
  undo(): void;
}

export function compositeCommand(label: string, commands: Command[]): Command {
  return {
    label,
    do: () => {
      for (const c of commands) c.do();
    },
    undo: () => {
      for (let i = commands.length - 1; i >= 0; i--) commands[i]!.undo();
    },
  };
}

export class CommandBus {
  private readonly undoStack: Command[] = [];
  private readonly redoStack: Command[] = [];

  execute(cmd: Command): void {
    cmd.do();
    this.undoStack.push(cmd);
    this.redoStack.length = 0;
  }

  undo(): boolean {
    const cmd = this.undoStack.pop();
    if (!cmd) return false;
    cmd.undo();
    this.redoStack.push(cmd);
    return true;
  }

  redo(): boolean {
    const cmd = this.redoStack.pop();
    if (!cmd) return false;
    cmd.do();
    this.undoStack.push(cmd);
    return true;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
}
