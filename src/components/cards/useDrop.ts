'use client';

import { useState, type DragEvent } from 'react';
import { addDays, daysBetween } from '@/lib/date';
import { DRAG_TYPE } from '@/lib/drag';

export type DropTarget = ReturnType<typeof useDrop>;

/** Makes a day accept a dropped task. */
export function useDrop(onMoveTask: (id: string, from: string, to: string) => void) {
  const [over, setOver] = useState<string | null>(null);
  const target = (date: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (over !== date) setOver(date);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(o => (o === date ? null : o));
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const [id, from, on = from] = e.dataTransfer.getData(DRAG_TYPE).split('|');
      // Picked up by its second day, it still moves by as many days as it was carried.
      if (id && from && on !== date) onMoveTask(id, from, addDays(from, daysBetween(on, date)));
    },
  });
  return { over, target };
}
