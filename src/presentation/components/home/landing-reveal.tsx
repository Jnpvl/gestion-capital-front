"use client";

import {
  Children,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";
import { cn } from "@/shared/lib/cn";

type LandingRevealProps = {
  children: ReactNode;
  className?: string;
  /** Stagger delay in ms when this node becomes visible. */
  delayMs?: number;
  as?: ElementType;
};

/**
 * Scroll/load reveal for the public home landing.
 * Uses IntersectionObserver; disabled when prefers-reduced-motion.
 */
export function LandingReveal({
  children,
  className,
  delayMs = 0,
  as: Tag = "div",
}: LandingRevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.16, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const style =
    delayMs > 0
      ? ({ "--landing-reveal-delay": `${delayMs}ms` } as CSSProperties)
      : undefined;

  return (
    <Tag
      ref={ref}
      className={cn("landing-reveal", visible && "landing-reveal-visible", className)}
      style={style}
      data-visible={visible ? "true" : "false"}
    >
      {children}
    </Tag>
  );
}

type LandingStaggerProps = {
  children: ReactNode;
  className?: string;
  /** Base delay between sibling items (ms). */
  stepMs?: number;
  /** Initial delay for the first item (ms). */
  startMs?: number;
  itemClassName?: string;
};

/**
 * Staggered reveal wrappers for direct children (grid-friendly).
 */
export function LandingStagger({
  children,
  className,
  stepMs = 90,
  startMs = 0,
  itemClassName,
}: LandingStaggerProps) {
  return (
    <div className={className}>
      {Children.map(children, (child, index) => (
        <LandingReveal
          key={index}
          delayMs={startMs + index * stepMs}
          className={cn("h-full", itemClassName)}
        >
          {child}
        </LandingReveal>
      ))}
    </div>
  );
}
