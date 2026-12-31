import test from "node:test";
import assert from "node:assert/strict";
import { CURRENT_FORM, feedbackForm } from "../src/lib/questions.ts";
import { remark, scoreResponses, summarizeRatings } from "../src/lib/scoring.ts";
import { parseAnswers } from "../src/lib/submission.ts";

const answersWith = (likert, overall) => Object.fromEntries(CURRENT_FORM.questions.filter((question) => question.required).map((question) => [`${question.number}_a`, question.type === "rating" ? String(overall) : String(likert)]));
const scoreOf = (likert, overall) => scoreResponses([{ answers: parseAnswers(CURRENT_FORM.questions, ["a"], answersWith(likert, overall)).rows }], CURRENT_FORM.maxMarks);

test("final form has 18 statements, one 1-10 rating, two comments and 100 marks", () => {
  const count = (type) => CURRENT_FORM.questions.filter((question) => question.type === type).length;
  assert.deepEqual([CURRENT_FORM.version, count("likert"), count("rating"), count("text"), CURRENT_FORM.maxMarks], [2, 18, 1, 2, 100]);
  assert.deepEqual(CURRENT_FORM.questions.map((question) => Number(question.number)), Array.from({ length: 21 }, (_, index) => index + 1));
});

test("original form keeps 19 questions and 26 marks", () => {
  assert.equal(feedbackForm(1).questions.length, 19);
  assert.equal(feedbackForm(1).maxMarks, 26);
});

test("scores and remarks on the 100-mark scale", () => {
  assert.equal(scoreOf(5, 10).percentage, 100);
  assert.equal(scoreOf(1, 1).percentage, 19);
  assert.deepEqual([scoreOf(4, 8).totalMarks, scoreOf(4, 8).remarks], [80, "Very Good"]);
  assert.deepEqual([90, 89.99, 70, 60, 59.99].map(remark), ["Excellent", "Very Good", "Good", "Satisfactory", "Needs Improvement"]);
  assert.deepEqual([scoreResponses([], 100).percentage, scoreResponses([], 100).remarks], [0, "No Responses"]);
});

test("rejects missing and out-of-range answers", () => {
  const parse = (change) => parseAnswers(CURRENT_FORM.questions, ["a"], { ...answersWith(4, 8), ...change });
  for (const change of [{ "1_a": "" }, { "1_a": "0" }, { "18_a": "6" }, { "1_a": "yes" }, { "1_a": "3.5" }, { "19_a": "11" }, { "19_a": "0" }, { "20_a": "x".repeat(2001) }]) assert.ok("error" in parse(change), JSON.stringify(change).slice(0, 40));
  assert.equal(parse({}).rows.length, 19);
  const comment = parse({ "20_a": " 7 " }).rows.find((row) => row.number === 20);
  assert.deepEqual([comment.rating, comment.comment], [0, "7"]);
});

test("statement summary counts each rating and treats 4 and 5 as agreement", () => {
  const summary = summarizeRatings("likert", [5, 4, 3, 1]);
  assert.deepEqual([summary.ratingCounts, summary.positiveRate, summary.averageRating], [[1, 0, 1, 1, 1], 50, 3.25]);
});
