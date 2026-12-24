import type { DragEvent } from 'react';
import type { Task } from './types';

/** Our own type, so a day never lights up for a file or a piece of text dragged over it. */
export const DRAG_TYPE = 'application/x-appledhd-task';

/** Makes a task something you can pick up with a mouse and drop on another day. */
export const dragProps = (t: Task) => ({
  draggable: true,
  onDragStart: (e: DragEvent) => {
    e.dataTransfer.setData(DRAG_TYPE, `${t.id}|${t.date}`);
    e.dataTransfer.effectAllowed = 'move';
  },
});
