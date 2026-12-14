export const FURNITURE_HISTORY_LIMIT = 50;

export function createFurnitureHistory(limit = FURNITURE_HISTORY_LIMIT) {
  const undoStack = [];
  const redoStack = [];
  let current = null;

  function observe(snapshot) {
    if (snapshot === current) return false;
    if (current !== null) {
      undoStack.push(current);
      if (undoStack.length > limit) undoStack.shift();
      redoStack.length = 0;
    }
    current = snapshot;
    return true;
  }

  function undo() {
    if (!undoStack.length) return null;
    redoStack.push(current);
    current = undoStack.pop();
    return current;
  }

  function redo() {
    if (!redoStack.length) return null;
    undoStack.push(current);
    if (undoStack.length > limit) undoStack.shift();
    current = redoStack.pop();
    return current;
  }

  return {
    observe,
    undo,
    redo,
    get canUndo() { return undoStack.length > 0; },
    get canRedo() { return redoStack.length > 0; }
  };
}

export function furnitureHistoryShortcut(event, fpvActive = false) {
  if (fpvActive || event.altKey || !(event.metaKey || event.ctrlKey)) return null;
  const target = event.target;
  if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName || '') ||
      target?.closest?.('[contenteditable="true"],input,textarea,select')) return null;
  const key = String(event.key || '').toLowerCase();
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo';
  return null;
}
