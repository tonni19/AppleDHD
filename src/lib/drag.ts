import type { DragEvent } from 'react';
import type { Task } from './types';

/** Our own type, so a day never lights up for a file or a piece of text dragged over it. */
export const DRAG_TYPE = 'application/x-appledhd-task';

/** Makes a task something you can pick up with a mouse and drop on another day. */
/** `on` is the day it was picked up from, which for something that takes days need not be its first. */
export const dragProps = (t: Task, on: string = t.date) => ({
  draggable: true,
  onDragStart: (e: DragEvent) => {
    e.dataTransfer.setData(DRAG_TYPE, `${t.id}|${t.date}|${on}`);
    e.dataTransfer.effectAllowed = 'move';
  },
});
