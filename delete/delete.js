// Logic for beepiesgame.com/delete. Plain browser JS; also loadable by node --test (see the end of the file).
// No key lives here: a Cloudflare rule adds the server's key to exactly this path on its way in.
"use strict";

var ENDPOINT = "https://play.beepiesgame.com/v2/rpc/web_delete_request";
var CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
var CODE_LENGTH = 9;

// Every line on the page. The three warnings are the same words as the app.
var TEXT = {
  s1Title: "Delete your account?",
  s1Body: "This will delete your town, all your Beepies, and everything you have collected.",
  s2Title: "Are you sure?",
  s2Body: "After 7 days this can NOT be undone. Your Beepies will be gone for good.",
  s3Title: "Last check",
  s3Body: "To delete your account, type your player name below:",
  keep: "Keep my account",
  cont: "Continue",
  sure: "Yes, I'm sure",
  del: "Delete my account",
  codeLabel: "Your private player code (in the app, under Settings):",
  nameLabel: "Your player name:",
  lostCode: "Lost your code? Email ",
  supportEmail: "support@beepiesgame.com",
  doneTitle: "Your account will be deleted on {date}.",
  doneBody: "Until then it is frozen. Changed your mind? Open Beepies before {date} and tap \"Cancel deletion\".",
  ok: "OK",
  notFound: "We couldn't find an account with that code and name",
  slowDown: "Too many tries. Please wait an hour and try again.",
  offline: "We can't reach the Beepies server right now. Please try again later."
};

// Same rule as the server: spaces and dashes out, upper case, 9 symbols from the alphabet, else "".
function normaliseCode(raw) {
  if (typeof raw !== "string") return "";
  var c = raw.replace(/[\s-]/g, "").toUpperCase();
  if (c.length !== CODE_LENGTH) return "";
  for (var i = 0; i < c.length; i++) {
    if (CODE_ALPHABET.indexOf(c.charAt(i)) < 0) return "";
  }
  return c;
}

function canSubmit(name, code) {
  var n = typeof name === "string" ? name.trim() : "";
  return /^[A-Za-z0-9]{3,12}$/.test(n) && /[A-Za-z]/.test(n) && normaliseCode(code).length === CODE_LENGTH;
}

// Answers: {kind:"done", deleteAtMs} | {kind:"not_found"} | {kind:"slow_down"} | {kind:"offline"}.
// A failed fetch or a non-200 is "offline" (never a wrong pair); any 200 answer that is not scheduled or slow_down is the one wrong-pair line.
async function requestDeletion(fetchFn, code, name) {
  var res;
  try {
    res = await fetchFn(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code, name: name })
    });
  } catch (e) {
    return { kind: "offline" };
  }
  if (!res || res.status !== 200) return { kind: "offline" };
  var ans;
  try {
    ans = await res.json();
  } catch (e) {
    return { kind: "not_found" };
  }
  if (ans && typeof ans === "object") {
    if (ans.status === "slow_down") return { kind: "slow_down" };
    if (ans.status === "scheduled" && typeof ans.delete_at_ms === "number" && isFinite(ans.delete_at_ms)) {
      return { kind: "done", deleteAtMs: ans.delete_at_ms };
    }
  }
  return { kind: "not_found" };
}

function dateText(deleteAtMs, locale) {
  return new Date(deleteAtMs).toLocaleDateString(locale, { month: "long", day: "numeric" });
}

// ---- the page (only when there is a document) ----
if (typeof document !== "undefined") {
  (function () {
    var $ = function (id) { return document.getElementById(id); };
    var screens = ["s1", "s2", "s3", "done"];
    function show(id) {
      for (var i = 0; i < screens.length; i++) $(screens[i]).hidden = screens[i] !== id;
      window.scrollTo(0, 0);
    }
    function refresh() {
      $("delete").disabled = !canSubmit($("name").value, $("code").value);
    }
    var keepUrl = "/";
    var keeps = document.querySelectorAll(".keep");
    for (var k = 0; k < keeps.length; k++) keeps[k].addEventListener("click", function () { window.location.href = keepUrl; });
    $("to2").addEventListener("click", function () { show("s2"); });
    $("to3").addEventListener("click", function () { show("s3"); $("code").focus(); });
    $("name").addEventListener("input", refresh);
    $("code").addEventListener("input", refresh);
    $("ok").addEventListener("click", function () { window.location.href = keepUrl; });
    $("delete").addEventListener("click", async function () {
      if (!canSubmit($("name").value, $("code").value)) return;
      var msg = $("msg");
      msg.textContent = "";
      $("delete").disabled = true;
      var r = await requestDeletion(window.fetch.bind(window), normaliseCode($("code").value), $("name").value.trim());
      if (r.kind === "done") {
        var d = dateText(r.deleteAtMs, undefined);
        $("doneTitle").textContent = TEXT.doneTitle.replace("{date}", d);
        $("doneBody").textContent = TEXT.doneBody.replace("{date}", d);
        show("done");
        return;
      }
      msg.textContent = r.kind === "slow_down" ? TEXT.slowDown : r.kind === "offline" ? TEXT.offline : TEXT.notFound;
      refresh();
    });
  })();
}

if (typeof module !== "undefined") {
  module.exports = { ENDPOINT: ENDPOINT, TEXT: TEXT, normaliseCode: normaliseCode, canSubmit: canSubmit, requestDeletion: requestDeletion, dateText: dateText };
}
