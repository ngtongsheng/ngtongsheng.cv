"use client";

import { useEffect } from "react";

export function BlogScrollSpy() {
  useEffect(() => {
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.snav a[href^="#"]'));
    if (links.length === 0) return;

    const sections = links
      .map((link) => {
        const id = link.getAttribute("href")?.slice(1);
        if (!id) return null;
        const section = document.getElementById(id);
        return section ? { id, link, section } : null;
      })
      .filter(
        (
          entry,
        ): entry is {
          id: string;
          link: HTMLAnchorElement;
          section: HTMLElement;
        } => entry !== null,
      );

    if (sections.length === 0) return;

    // Scrolls only the chapter bar (a row on a phone, a side list on a wide screen), never the page.
    const reveal = (link: HTMLAnchorElement) => {
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      const target = link.getBoundingClientRect();
      for (const bar of [link.parentElement, link.closest(".snav")]) {
        if (!bar) continue;
        const box = bar.getBoundingClientRect();
        // To a place and not by a distance: the bar's snap stops then take the nearest one, not the next one onward.
        bar.scrollTo({
          left: bar.scrollLeft + target.left + target.width / 2 - (box.left + box.width / 2),
          top: bar.scrollTop + target.top + target.height / 2 - (box.top + box.height / 2),
          behavior,
        });
      }
    };

    let shownId = "";
    const setCurrent = (id: string) => {
      const changed = id !== shownId;
      shownId = id;
      for (const entry of sections) {
        const isCurrent = entry.id === id;
        entry.link.classList.toggle("is-current", isCurrent);
        if (isCurrent) {
          entry.link.setAttribute("aria-current", "location");
          if (changed) reveal(entry.link);
        } else {
          entry.link.removeAttribute("aria-current");
        }
      }
    };

    const pickCurrent = () => {
      const offset = 140;
      const first = sections[0];
      const last = sections[sections.length - 1];
      if (!first || !last) return;
      let currentId = first.id;
      for (const entry of sections) {
        const top = entry.section.getBoundingClientRect().top;
        if (top <= offset) currentId = entry.id;
      }
      // At page bottom, select the last section.
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;
      if (atBottom) currentId = last.id;
      setCurrent(currentId);
    };

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        pickCurrent();
        ticking = false;
      });
    };

    pickCurrent();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return null;
}
