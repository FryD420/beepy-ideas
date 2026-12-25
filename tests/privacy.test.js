"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "privacy", "index.html"), "utf8");
const text = html.replace(/<[^>]+>/g, " ").replace(/&copy;/g, "(c)").replace(/&trade;/g, "(tm)").replace(/\s+/g, " ");

test("privacy: no [JOE] left, the deletion section names Settings, beepiesgame.com/delete, 7 days, Cancel deletion and 30 days", () => {
  assert.ok(!/\[JOE/i.test(html));
  const i = html.indexOf("<h2>Deleting your account</h2>");
  const j = html.indexOf("<h2>Keeping it safe</h2>");
  assert.ok(i > 0 && j > i);
  const sec = html.slice(i, j).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  for (const s of ["Settings", "beepiesgame.com/delete", "7 days", "Cancel deletion", "30 days", "Delete my account", "private player code"]) {
    assert.ok(sec.includes(s), "deletion section lacks: " + s);
  }
  assert.ok(text.includes("Copies of the game's data in our backups are kept for 30 days and then deleted."));
  assert.match(html, /Last updated: (GO-LIVE-DATE|[A-Z][a-z]+ \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2})/);
});

test("privacy says the player picks a name that other players will see, and carries the lost-code email line", () => {
  assert.ok(text.includes("You pick a player name (not your real name, please)."));
  assert.ok(text.includes("When you first open the game, you pick a player name. Other players may see it, so please don't use your real name. There is no email, phone number or password."));
  assert.ok(text.includes("Settings in the game also shows a short private player code."));
  assert.ok(text.includes("Lost your private player code? Email"));
  assert.match(html, /<a [^>]*href="mailto:support@beepiesgame\.com\?subject=Lost%20code%20-%20delete%20my%20Beepies%20account"[^>]*>support@beepiesgame\.com<\/a>/);
  assert.ok(!text.includes("There is no name"));
  assert.ok(!text.includes("Email support@beepiesgame.com with the subject \"Delete my Beepies account\""));
});

test("both pages carry the site footer and kid-friendly words only", () => {
  const BANNED_WHOLE = ["damn", "hell", "shit", "fuck", "fucking", "bitch", "bastard", "ass", "asshole", "crap", "piss", "dick", "cock", "pussy", "slut",
    "whore", "nigger", "faggot", "retard", "kill", "killed", "kills", "killing", "die", "dies", "dead", "death", "blood", "bloody", "gun", "guns", "knife", "murder",
    "suicide", "drug", "drugs", "beer", "booze", "cigarette", "weed", "sexy", "sex"];
  for (const f of ["privacy/index.html", "delete/index.html"]) {
    const h = fs.readFileSync(path.join(root, f), "utf8");
    assert.ok(h.includes("&copy; 2026 FryD42. Beepies&trade; is a trademark of FryD42."), f + " footer");
    const t = h.replace(/<[^>]+>/g, " ").toLowerCase();
    for (const w of BANNED_WHOLE) assert.ok(!new RegExp("(^|[^a-z])" + w + "($|[^a-z])").test(t), f + " banned word: " + w);
  }
});

test("privacy tells kids about the hashed IP kept up to an hour, in both the connection and retention sections", () => {
  const s = "we keep a scrambled, one-way fingerprint of their internet address, with a count and a start time, for up to one hour. We only use it to stop people guessing codes. It cannot be turned back into the address.";
  assert.ok(text.includes(s));
  const k = text.indexOf("How long we keep it");
  assert.ok(text.indexOf("scrambled fingerprint of an internet address", k) > k);
});
