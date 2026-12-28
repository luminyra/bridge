import assert from "node:assert/strict";
import { test } from "node:test";
import { pictureSource, validPicture, validPictureTemplate } from "./profile.ts";

test("a picture is empty, an HTTPS URI or an unreserved storage key", () => {
  for (const s of ["", "a/ada_2.webp", "https://cdn.example.org/ada.png?size=90#face"]) assert.ok(validPicture(s), s);
  for (const s of ["//example.org/a", "http://example.org/a", "https:///a", "https://user@example.org/a", "https://example.org/a b", "a/../b", "a//b", "a".repeat(513)]) assert.equal(validPicture(s), false, s);
});

test("picture keys resolve only through the app's valid URL template", () => {
  for (const s of ["", "http://127.0.0.1:8080/{key}", "http://[::1]/{key}", "https://example.org?image={key}"]) assert.ok(validPictureTemplate(s), s);
  for (const s of ["https://{key}/a", "https://cdn.example.org/{key}#{key}", "https://cdn.example.org/picture", "http://cdn.example.org/{key}", "https://user@cdn.example.org/{key}"]) assert.equal(validPictureTemplate(s), false, s);
  assert.equal(pictureSource("a/b.png"), undefined);
  assert.equal(pictureSource("a/b.png", "https://example.org/?key={key}"), "https://example.org/?key=a/b.png");
  assert.equal(pictureSource("https://example.org/p.png"), "https://example.org/p.png");
});
