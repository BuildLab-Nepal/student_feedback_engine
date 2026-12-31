import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve: (specifier, context, next) => next(specifier === "next/headers" ? "next/headers.js" : specifier, context) });
const { isAllowedStudentEmail } = await import("../src/lib/auth.ts");

test("student email domains follow STUDENT_EMAIL_DOMAINS", () => {
  process.env.STUDENT_EMAIL_DOMAINS = "example.edu, college.test";
  assert.equal(isAllowedStudentEmail("a@example.edu"), true);
  assert.equal(isAllowedStudentEmail("A@mail.College.test"), true);
  assert.equal(isAllowedStudentEmail("a@notexample.edu"), false);
  assert.equal(isAllowedStudentEmail("a@example.edu.evil.test"), false);
  process.env.STUDENT_EMAIL_DOMAINS = "";
  assert.equal(isAllowedStudentEmail("a@anything.test"), true);
  assert.equal(isAllowedStudentEmail("not-an-email"), false);
});
