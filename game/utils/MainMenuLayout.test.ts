import assert from "node:assert/strict";
import { test } from "node:test";
import { MAIN_MENU_BUTTON, MAIN_MENU_COUNT, mainMenuLayout } from "./MainMenuLayout";

for (const [name, bounds] of [
  ["16:9", { left: 19, right: 941, top: 16, bottom: 524 }],
  ["20:9 phone", { left: 52, right: 902, top: 73, bottom: 472 }],
  ["asymmetric landscape cutout", { left: 115, right: 890, top: 85, bottom: 444 }],
  ["maximum safe-area inset", { left: 240, right: 720, top: 135, bottom: 405 }],
] as const) {
  test(`menu navigation and branding stay separated and inside the ${name} safe area`, () => {
    const label = { width: 178, height: 21 };
    const layout = mainMenuLayout(bounds, label);
    const b = MAIN_MENU_BUTTON;
    assert.ok(layout.menuX + b.width * layout.menuScale <= bounds.right);
    assert.ok(layout.menuY - (b.hitHeight - b.height) / 2 * layout.menuScale >= bounds.top);
    assert.ok(layout.menuY + ((MAIN_MENU_COUNT - 1) * b.pitch + (b.height + b.hitHeight) / 2) * layout.menuScale <= bounds.bottom);
    assert.ok(b.pitch > b.hitHeight);
    assert.ok(layout.versionX >= bounds.left + 4 && layout.versionY <= bounds.bottom);
    assert.ok(layout.versionX + label.width < layout.menuX);
    const labelEndsBeforeArena = layout.versionX + label.width + 4 <= layout.brandX - 136 * layout.arenaScale;
    const labelIsBelowArena = layout.versionY - label.height >= layout.arenaY + 22 * layout.arenaScale + 4;
    assert.ok(labelEndsBeforeArena || labelIsBelowArena);
    assert.ok(layout.brandX + 160 * layout.brandScale < layout.menuX);
    assert.ok(layout.brandX - 160 * layout.brandScale > bounds.left);
    assert.ok(layout.brandY - 86 * layout.brandScale > layout.coinY + 16);
    assert.ok(layout.brandY + 85 * layout.brandScale < layout.arenaY - 17);
  });
}
