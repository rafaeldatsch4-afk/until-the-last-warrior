import test from "node:test";
import assert from "node:assert/strict";
import { viewportBounds } from "./AuthViewport";
test("Android keyboard uses visible height, not layout height", () => {
  assert.deepEqual(viewportBounds({offsetTop: 12, offsetLeft: 0, width: 390, height: 345},390,844),
    {top:12,left:0,width:390,height:345});
});
test("landscape keyboard uses narrowed visible area", () => {
  assert.deepEqual(viewportBounds({offsetTop: 0, offsetLeft: 0, width: 844, height: 148},844,390),
    {top:0,left:0,width:844,height:148});
});
test("normal browser falls back to window dimensions", () => {
  assert.deepEqual(viewportBounds(null,1280,720), {top:0,left:0,width:1280,height:720});
});
