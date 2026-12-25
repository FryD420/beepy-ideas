"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "delete", "index.html"), "utf8");
const js = fs.readFileSync(path.join(root, "delete", "delete.js"), "utf8");
const { ENDPOINT, TEXT, normaliseCode, canSubmit, requestDeletion, dateText } = require("../delete/delete.js");

const fakeFetch = (status, body) => {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push({ url, opts });
    return { status, ok: status === 200, json: async () => { if (body instanceof Error) throw body; return body; } };
  };
  fn.calls = calls;
  return fn;
};

test("the page carries every spec line verbatim, screens 1 to 3 and the Done lines", () => {
  for (const k of ["s1Title", "s1Body", "s2Title", "s2Body", "s3Title", "s3Body", "keep", "cont", "sure", "del"]) {
    assert.ok(html.includes(TEXT[k]), "html is missing " + k + ": " + TEXT[k]);
  }
  assert.equal(TEXT.s1Title, "Delete your account?");
  assert.equal(TEXT.s1Body, "This will delete your town, all your Beepies, and everything you have collected.");
  assert.equal(TEXT.s2Title, "Are you sure?");
  assert.equal(TEXT.s2Body, "After 7 days this can NOT be undone. Your Beepies will be gone for good.");
  assert.equal(TEXT.s3Title, "Last check");
  assert.equal(TEXT.s3Body, "To delete your account, type your player name below:");
  assert.equal(TEXT.keep, "Keep my account");
  assert.equal(TEXT.cont, "Continue");
  assert.equal(TEXT.sure, "Yes, I'm sure");
  assert.equal(TEXT.del, "Delete my account");
  assert.equal(TEXT.doneTitle, "Your account will be deleted on {date}.");
  assert.equal(TEXT.doneBody, "Until then it is frozen. Changed your mind? Open Beepies before {date} and tap \"Cancel deletion\".");
  assert.equal(TEXT.ok, "OK");
  assert.equal(TEXT.codeLabel, "Your private player code (in the app, under Settings):");
  assert.equal(TEXT.slowDown, "Too many tries. Please wait an hour and try again.");
  assert.equal(TEXT.offline, "We can't reach the Beepies server right now. Please try again later.");
  // the Done screen is filled by the page from TEXT
  assert.ok(html.includes('id="doneTitle"') && html.includes('id="doneBody"') && js.includes("TEXT.doneTitle"));
  assert.ok(html.includes(TEXT.codeLabel));
});

test("keep is the big go button and the forward button is the small alert one, on every screen", () => {
  assert.equal((html.match(/class="go keep"/g) || []).length, 3);
  for (const id of ["to2", "to3", "delete"]) assert.match(html, new RegExp('class="alert" id="' + id + '"'));
});

test("screen 3 has the name field and the code field, and Delete stays off until canSubmit", () => {
  assert.match(html, /<input id="code"/);
  assert.match(html, /<input id="name"/);
  assert.match(html, /id="delete"[^>]*disabled/);
  assert.equal(canSubmit("Fry", "BX7-4KQ-M2P"), true);
  assert.equal(canSubmit("  Fry  ", "bx74kqm2p"), true);
  assert.equal(canSubmit("Fr", "BX7-4KQ-M2P"), false);
  assert.equal(canSubmit("Fry", "BX7"), false);
  assert.equal(canSubmit("Fry", "BX7-4KQ-M20"), false); // 0 is not in the alphabet
  assert.equal(canSubmit("Fry Dee", "BX7-4KQ-M2P"), false);
  assert.equal(canSubmit("Abcdefghijklm", "BX7-4KQ-M2P"), false);
  assert.equal(canSubmit(null, "BX7-4KQ-M2P"), false);
  assert.equal(canSubmit("12345", "BX7-4KQ-M2P"), false); // the server never accepts a name with no letter
  assert.equal(normaliseCode(" bx7-4kq-m2p "), "BX74KQM2P");
  assert.equal(normaliseCode(123), "");
});

test("requestDeletion posts {code, name} as JSON to the endpoint with no query string", async () => {
  const f = fakeFetch(200, { status: "scheduled", delete_at_ms: 1000, delete_at: "x" });
  const r = await requestDeletion(f, "BX74KQM2P", "Fry");
  assert.equal(ENDPOINT, "https://play.beepiesgame.com/v2/rpc/web_delete_request");
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, ENDPOINT);
  assert.ok(!f.calls[0].url.includes("?"));
  assert.equal(f.calls[0].opts.method, "POST");
  assert.equal(f.calls[0].opts.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(f.calls[0].opts.body), { code: "BX74KQM2P", name: "Fry" });
  assert.deepEqual(r, { kind: "done", deleteAtMs: 1000 });
});

test("slow_down is its own answer; the date shows in the visitor's words", async () => {
  assert.deepEqual(await requestDeletion(fakeFetch(200, { status: "slow_down" }), "A", "B"), { kind: "slow_down" });
  const ms = Date.UTC(2027, 0, 5, 12, 0, 0);
  assert.equal(dateText(ms, "en-US"), "January 5");
  assert.equal(TEXT.doneTitle.replace("{date}", dateText(ms, "en-US")), "Your account will be deleted on January 5.");
});

test("any answer but scheduled or slow_down shows exactly the one wrong-pair line", async () => {
  const bad = [{ status: "not_found" }, { status: "bad" }, {}, "garbage", null, { status: "scheduled" }, { status: "scheduled", delete_at_ms: "soon" }, new Error("not json")];
  for (const ans of bad) {
    const r = await requestDeletion(fakeFetch(200, ans), "BX74KQM2P", "Fry");
    assert.deepEqual(r, { kind: "not_found" });
  }
  assert.equal(TEXT.notFound, "We couldn't find an account with that code and name");
});

test("a failed fetch or a non-200 is offline, never not_found", async () => {
  const boom = async () => { throw new TypeError("network"); };
  assert.deepEqual(await requestDeletion(boom, "A", "B"), { kind: "offline" });
  for (const st of [400, 401, 404, 429, 500, 502]) {
    assert.deepEqual(await requestDeletion(fakeFetch(st, { status: "not_found" }), "A", "B"), { kind: "offline" });
  }
});

test("the lost-code line is on the page with a mailto link, on the first screen and on screen 3", () => {
  assert.ok(html.includes("Lost your code? Email"));
  assert.match(html, /<a [^>]*href="mailto:support@beepiesgame\.com\?subject=Lost%20code%20-%20delete%20my%20Beepies%20account"[^>]*>support@beepiesgame\.com<\/a>/);
  const s1 = html.slice(html.indexOf('id="s1"'), html.indexOf('id="s2"'));
  const s3 = html.slice(html.indexOf('id="s3"'), html.indexOf('id="done"'));
  assert.ok(s1.includes("Lost your code? Email") && s3.includes("Lost your code? Email"));
});

test("no secret is in the site: no http_key, no server_key, no key-shaped value in delete/ or privacy/", () => {
  const files = ["delete/index.html", "delete/delete.js", "privacy/index.html"].map((f) => fs.readFileSync(path.join(root, f), "utf8"));
  for (const t of files) {
    assert.ok(!/http_key|server_key|defaultkey|api[_-]?key|secret|authorization|bearer/i.test(t.replace(/Keep this secret/g, "")), "key word found");
    assert.ok(!/[?&]key=/i.test(t));
    assert.ok(!/[A-Za-z0-9_\-]{32,}/.test(t.replace(/https?:\/\/\S+/g, "")), "a long key-shaped token is in the page");
  }
  assert.ok(!js.includes("?"+"http"), "no query in the endpoint");
});

test("the delete page carries the site footer and kid-friendly words only", () => {
  assert.ok(html.includes("&copy; 2026 FryD42. Beepies&trade; is a trademark of FryD42."));
  const text = (html + " " + Object.values(TEXT).join(" ")).replace(/<[^>]+>/g, " ").toLowerCase();
  const BANNED_WHOLE = ["damn", "hell", "shit", "fuck", "fucking", "bitch", "bastard", "ass", "asshole", "crap", "piss", "dick", "cock", "pussy", "slut",
    "whore", "nigger", "faggot", "retard", "kill", "killed", "kills", "killing", "die", "dies", "dead", "death", "blood", "bloody", "gun", "guns", "knife", "murder",
    "suicide", "drug", "drugs", "beer", "booze", "cigarette", "weed", "sexy", "sex"];
  for (const w of BANNED_WHOLE) assert.ok(!new RegExp("(^|[^a-z])" + w + "($|[^a-z])").test(text), "banned word: " + w);
});
