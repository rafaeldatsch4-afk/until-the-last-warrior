import test from "node:test";
import assert from "node:assert/strict";
import {
  aboutModalLayout,
  clampAboutScroll,
  computeScrollbarThumb,
  isPointInViewport,
} from "./AboutModalLayout.ts";

test("about modal, pinned header/footer, close targets, and scrollable viewport fit across desktop and compact mobile bounds", () => {
  const cases = [
    { name: "desktop-1280x720", bounds: { left: 16, right: 944, top: 16, bottom: 524 } },
    { name: "mobile-844x390", bounds: { left: 32, right: 928, top: 12, bottom: 456 } },
    { name: "mobile-667x375", bounds: { left: 24, right: 936, top: 16, bottom: 524 } },
    { name: "short-900x360", bounds: { left: 40, right: 920, top: 16, bottom: 400 } },
    { name: "asymmetric-margins", bounds: { left: 60, right: 910, top: 48, bottom: 448 } },
  ];

  for (const { name, bounds } of cases) {
    const l = aboutModalLayout(bounds);
    assert.ok(l.panelLeft >= bounds.left + 8, `${name}: left overflow`);
    assert.ok(l.panelLeft + l.panelW <= bounds.right - 8, `${name}: right overflow`);
    assert.ok(l.panelTop >= bounds.top + 8, `${name}: top overflow`);
    assert.ok(l.panelTop + l.panelH <= bounds.bottom - 8, `${name}: bottom overflow`);
    assert.ok(l.viewportHeight >= 120, `${name}: viewport too short (${l.viewportHeight})`);
    assert.ok(l.closeTouchSize >= 44, `${name}: X touch target < 44px`);
    assert.ok(l.backBtnTouchH >= 44, `${name}: Voltar touch target < 44px`);
    assert.ok(l.viewportTop > l.panelTop + l.headerH, `${name}: viewport overlaps header`);
    assert.ok(l.viewportBottom < l.panelTop + l.panelH - l.footerH, `${name}: viewport overlaps footer`);
    assert.ok(l.closeX + 16 <= l.panelLeft + l.panelW, `${name}: X button outside panel`);
  }
});

test("clampAboutScroll and scrollbar thumb handle overflow, zero overflow, and invalid numbers", () => {
  assert.equal(clampAboutScroll(-50, 500, 200), 0);
  assert.equal(clampAboutScroll(120, 500, 200), 120);
  assert.equal(clampAboutScroll(999, 500, 200), 300);
  assert.equal(clampAboutScroll(Number.NaN, 500, 200), 0);
  assert.equal(clampAboutScroll(100, 180, 200), 0);

  const hidden = computeScrollbarThumb(0, 180, 200, 100, 180);
  assert.equal(hidden.visible, false);

  const topThumb = computeScrollbarThumb(0, 600, 200, 100, 180);
  assert.equal(topThumb.visible, true);
  assert.equal(topThumb.y, 100);
  assert.ok(topThumb.height >= 26 && topThumb.height <= 180);

  const bottomThumb = computeScrollbarThumb(400, 600, 200, 100, 180);
  assert.equal(bottomThumb.visible, true);
  assert.equal(Math.round(bottomThumb.y + bottomThumb.height), 280);
});

test("isPointInViewport prevents ghost clicks on scrolled links behind header/footer", () => {
  const vp = { left: 120, right: 800, top: 100, bottom: 380 };
  assert.equal(isPointInViewport(400, 200, vp), true);
  assert.equal(isPointInViewport(400, 99, vp), false);
  assert.equal(isPointInViewport(400, 381, vp), false);
  assert.equal(isPointInViewport(119, 200, vp), false);
  assert.equal(isPointInViewport(801, 200, vp), false);
});
