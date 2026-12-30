import { useState, type PointerEvent, type ReactNode } from "react";

interface Place {
  content: ReactNode;
  left: number;
  top: number;
}

/** A box beside what the pointer is on. Give `over` to each mark and draw `tip` once. */
export function useTip() {
  const [place, setPlace] = useState<Place>();

  const show = (event: PointerEvent, content: ReactNode) =>
    setPlace({ content, left: event.clientX, top: event.clientY });
  const over = (content: ReactNode) => ({
    onPointerMove: (event: PointerEvent) => show(event, content),
    onPointerLeave: () => setPlace(undefined),
  });

  const tip = place && (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-30 max-w-xs rounded-md bg-gray-800 px-2.5 py-1.5 text-xs text-white shadow-lg dark:bg-gray-100 dark:text-gray-900"
      style={{
        left: place.left,
        top: place.top,
        // Away from the side of the window that is near.
        transform: `translate(${place.left > window.innerWidth / 2 ? "calc(-100% - 12px)" : "12px"}, ${
          place.top > window.innerHeight / 2 ? "calc(-100% - 8px)" : "8px"
        })`,
      }}
    >
      {place.content}
    </div>
  );
  return { over, show, hide: () => setPlace(undefined), tip };
}
