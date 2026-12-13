import { useCallback, useEffect, useState } from "react";

export function useResponsiveChartWidth(defaultWidth = 500) {
  const [container, setContainer] = useState(null);
  const containerRef = useCallback((node) => setContainer(node), []);
  const [width, setWidth] = useState(defaultWidth);

  useEffect(() => {
    if (!container) return undefined;

    const updateWidth = () => {
      const measuredWidth = Math.round(container.getBoundingClientRect().width);
      if (measuredWidth > 0) {
        setWidth((currentWidth) => currentWidth === measuredWidth ? currentWidth : measuredWidth);
      }
    };

    updateWidth();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);

  return { containerRef, width };
}
