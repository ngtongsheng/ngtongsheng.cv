/* Camera and type helpers the scene timelines call (kit/motion.py emits the calls).
   Each one measures layout once, while the timeline is built after document.fonts.ready,
   and adds ordinary tweens: every frame stays a function of timeline time.
   centerBuild is adapted from the registry component kinetic-center-build (MIT, Remocn). */
(() => {
  const $ = (sel) => document.querySelector(sel);

  // Layout position of an element inside an ancestor, ignoring transforms.
  const offsetIn = (el, ancestor) => {
    let x = 0;
    let y = 0;
    let node = el;
    while (node && node !== ancestor) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
    }
    return { x, y };
  };

  const centreIn = (el, ancestor) => {
    const p = offsetIn(el, ancestor);
    return { x: p.x + el.offsetWidth / 2, y: p.y + el.offsetHeight / 2 };
  };

  // Action-safe margins: 5% of each side of the 1920 x 1080 frame.
  const SAFE_X = 96;
  const SAFE_Y = 54;

  /* The shift along one axis that moves a point at `p` to `pull` of the way to the centre c,
     clamped so the content box [lo, hi] stays inside the action-safe area once scaled.
     With transform-origin at c, a point p lands at c + scale * (p - c) + shift. */
  const shiftFor = (p, c, scale, pull, lo, hi, safe) => {
    const wanted = (p - c) * (1 - pull - scale);
    const min = safe - (c + scale * (lo - c));
    const max = 2 * c - safe - (c + scale * (hi - c));
    return min > max ? (min + max) / 2 : Math.min(max, Math.max(min, wanted));
  };

  // Reframe onto a part: scale the camera and bring the part toward frame centre.
  const frame = (tl, camSel, targetSel, at, scale, pull) => {
    const cam = $(camSel);
    const canvas = cam.firstElementChild;
    const p = centreIn($(targetSel), canvas);
    const box = getComputedStyle(canvas);
    const w = cam.offsetWidth;
    const h = cam.offsetHeight;
    const pad = (side) => Number.parseFloat(box[`padding${side}`]);
    const x = shiftFor(
      p.x,
      w / 2,
      scale,
      pull,
      pad("Left"),
      w - pad("Right"),
      SAFE_X,
    );
    const y = shiftFor(
      p.y,
      h / 2,
      scale,
      pull,
      pad("Top"),
      h - pad("Bottom"),
      SAFE_Y,
    );
    tl.to(cam, { scale, x, y, duration: 1.1, ease: "power2.inOut" }, at);
  };

  // Pull back to the whole picture and bring every part to full strength.
  const unify = (tl, camSel, partsSel, at) => {
    tl.to(
      camSel,
      { scale: 1, x: 0, y: 0, duration: 1.0, ease: "power2.inOut" },
      at,
    );
    tl.to(partsSel, { opacity: 1, duration: 0.5, ease: "power2.inOut" }, at);
  };

  // Slide a token along its rail to sit under the target's centre (both measured from the page).
  const travel = (tl, tokenSel, targetSel, at) => {
    const token = $(tokenSel);
    const rail = token.offsetParent;
    const x =
      centreIn($(targetSel), null).x -
      offsetIn(rail, null).x -
      token.offsetLeft -
      token.offsetWidth / 2;
    tl.to(token, { x, opacity: 1, duration: 0.7, ease: "power3.inOut" }, at);
  };

  // Count a number up from 0 to the value written in the markup.
  const count = (tl, sel, at) => {
    const el = $(sel);
    const to = Number(el.textContent);
    const state = { v: 0 };
    const show = () => {
      el.textContent = String(Math.round(state.v));
    };
    tl.fromTo(
      state,
      { v: 0 },
      { v: to, duration: 0.9, ease: "power2.out", onUpdate: show },
      at,
    );
  };

  /* Words enter from the right while the phrase so far shifts left, so every
     intermediate phrase stays centred (kinetic-center-build). Shrinks the type to fit. */
  const centerBuild = (tl, stageSel, at) => {
    const stage = $(stageSel);
    const words = [...stage.querySelectorAll(".kcb-word")];
    const gap = Number.parseFloat(getComputedStyle(stage).fontSize) * 0.28;
    let widths = words.map((w) => w.offsetWidth);
    const total = (n) =>
      widths.slice(0, n).reduce((a, b) => a + b, 0) + gap * (n - 1);
    const room = stage.offsetWidth;
    if (total(words.length) > room) {
      const ratio = room / total(words.length);
      stage.style.fontSize = `${Number.parseFloat(getComputedStyle(stage).fontSize) * ratio}px`;
      widths = words.map((w) => w.offsetWidth);
    }
    const positions = (n) => {
      let cursor = -total(n) / 2;
      return widths.slice(0, n).map((w) => {
        const x = cursor + w / 2;
        cursor += w + gap;
        return x;
      });
    };
    const first = 0.33;
    const push = 0.43;
    const ease = "expo.out";
    words.forEach((word, i) => {
      const target = positions(i + 1)[i];
      const start = at + (i === 0 ? 0 : first + (i - 1) * push);
      const dur = i === 0 ? first : push;
      tl.fromTo(
        word,
        {
          x: i === 0 ? target : target + 60,
          xPercent: -50,
          yPercent: -50,
          opacity: i === 0 ? 0.35 : 0,
          filter: "blur(3.5px)",
        },
        {
          x: target,
          xPercent: -50,
          yPercent: -50,
          opacity: 1,
          filter: "blur(0px)",
          duration: dur,
          ease,
        },
        start,
      );
      for (let j = 0; j < i; j += 1) {
        tl.to(words[j], { x: positions(i + 1)[j], duration: dur, ease }, start);
      }
    });
  };

  window.kit = { frame, unify, travel, count, centerBuild };
})();
