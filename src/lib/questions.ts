/** yesno: 0–1 mark, likert: 1–5 marks, rating: 1–10 marks, text: no marks. */
export type QuestionType = "yesno" | "likert" | "rating" | "text";

export type FeedbackQuestion = {
  number: string;
  prompt: string;
  type: QuestionType;
  required: boolean;
  section: string;
};

export type FeedbackSection = { title: string; questions: FeedbackQuestion[] };
export type FeedbackFormDefinition = { version: number; label: string; sections: FeedbackSection[]; questions: FeedbackQuestion[]; maxMarks: number };

export const QUESTION_MAX_MARKS: Record<QuestionType, number> = { yesno: 1, likert: 5, rating: 10, text: 0 };
export const LIKERT_LABELS = ["Strongly Disagree", "Disagree", "Neutral", "Agree", "Strongly Agree"];

function section(title: string, type: QuestionType, prompts: [number: string, prompt: string][]): FeedbackSection {
  return { title, questions: prompts.map(([number, prompt]) => ({ number, prompt, type, required: type !== "text", section: title[0] })) };
}

/** Version 1: the original Yes/No form (26 marks). Kept unchanged so feedback
 * already submitted on it is still displayed and scored correctly. */
const FORM_V1_SECTIONS: FeedbackSection[] = [
  {
    title: "A. Teaching & Delivery",
    questions: [
      ["1", "The faculty explains concepts clearly and effectively."],
      ["2", "The faculty demonstrates good knowledge of the subject."],
      ["3", "The teaching pace is appropriate for my learning."],
      ["4", "The faculty uses relevant examples and practical applications."],
      ["5", "The faculty encourages questions and student participation."]
    ].map(([number, prompt]) => ({ number, prompt, type: "yesno", required: true, section: "A" })),
  },
  {
    title: "B. Learning Experience",
    questions: [
      ["6", "The classes help me understand the module learning outcomes."],
      ["7", "Practical activities/labs support my understanding of the subject."],
      ["8", "The learning materials and resources provided are useful."],
      ["9", "The module provides sufficient opportunities for active learning."]
    ].map(([number, prompt]) => ({ number, prompt, type: "yesno", required: true, section: "B" })),
  },
  {
    title: "C. Assessment & Feedback",
    questions: [
      ["10", "Assessment instructions and requirements are clearly explained."],
      ["11", "The assessment workload is reasonable and manageable."],
      ["12", "Feedback on assessments helps me improve my learning."]
    ].map(([number, prompt]) => ({ number, prompt, type: "yesno", required: true, section: "C" })),
  },
  {
    title: "D. Faculty Support & Professionalism",
    questions: [
      ["13", "The faculty is approachable and supportive."],
      ["14", "The faculty is punctual and well-prepared for classes."],
      ["15", "The faculty treats students fairly and respectfully."],
      ["16", "The faculty responds appropriately to student questions and concerns."]
    ].map(([number, prompt]) => ({ number, prompt, type: "yesno", required: true, section: "D" })),
  },
  {
    title: "E. Overall Evaluation",
    questions: [
      ["17", "Overall, are you satisfied with the faculty's teaching and support?"]
    ].map(([number, prompt]) => ({ number, prompt, type: "rating", required: true, section: "E" })),
  },
  {
    title: "F. Open-Ended Feedback",
    questions: [
      ["18", "What is one area where the faculty could improve?"],
      ["19", "Any additional comments or suggestions?"]
    ].map(([number, prompt]) => ({ number, prompt, type: "text", required: false, section: "F" })),
  }
];

/** Version 2: the final form, "Feedback Question Final .pdf" (100 marks). */
const FORM_V2_SECTIONS: FeedbackSection[] = [
  section("A. Teaching & Delivery", "likert", [
    ["1", "The faculty explains the module descriptor clearly and delivers the course content in accordance with the prescribed module outline."],
    ["2", "The faculty demonstrates good knowledge of the subject."],
    ["3", "The teaching pace is appropriate for my learning."],
    ["4", "The faculty uses relevant examples and practical applications."],
    ["5", "The faculty encourages questions and student participation."],
    ["6", "The faculty clearly explains course expectations (such as course activities, participation, and assignment deadlines) and how my coursework will be graded."]
  ]),
  section("B. Learning Experience", "likert", [
    ["7", "The classes help me understand the module learning outcomes."],
    ["8", "The faculty provides relevant learning materials and academic resources in a timely manner to support effective learning."],
    ["9", "The faculty fosters a positive learning community by encouraging us to work together and share diverse ideas."],
    ["10", "The faculty is accessible and responsive to questions and requests for support."],
    ["11", "The faculty explains theories and concepts in practical contexts, enhancing my understanding of the course content."]
  ]),
  section("C. Assessment & Feedback", "likert", [
    ["12", "The faculty clearly communicates assessment requirements, evaluation criteria, deadlines, and grading procedures."],
    ["13", "The faculty provides adequate guidance and clarification regarding assessment tasks and expectations."],
    ["14", "The faculty is accessible and responsive to students’ queries and concerns related to assessments."]
  ]),
  section("D. Faculty Support & Professionalism", "likert", [
    ["15", "The faculty provides timely, specific, and constructive feedback that helps improve my learning."],
    ["16", "The faculty is punctual and well-prepared for classes."],
    ["17", "The faculty treats students fairly and respectfully."],
    ["18", "The faculty responds appropriately to student questions and concerns."]
  ]),
  section("E. Overall Evaluation", "rating", [
    ["19", "Overall, how satisfied are you with the faculty’s teaching and support?"]
  ]),
  section("F. Open-Ended Feedback", "text", [
    ["20", "What is one area where the faculty could improve?"],
    ["21", "Any additional comments or suggestions?"]
  ])
];

function defineForm(version: number, label: string, sections: FeedbackSection[]): FeedbackFormDefinition {
  const questions = sections.flatMap((item) => item.questions);
  return { version, label, sections, questions, maxMarks: questions.reduce((sum, question) => sum + QUESTION_MAX_MARKS[question.type], 0) };
}

export const FEEDBACK_FORMS: FeedbackFormDefinition[] = [
  defineForm(1, "Original form (Yes/No, 26 marks)", FORM_V1_SECTIONS),
  defineForm(2, "Final form (1–5 scale, 100 marks)", FORM_V2_SECTIONS)
];

/** The form students fill in now. Never edit a form that has responses: add a new version. */
export const CURRENT_FORM = FEEDBACK_FORMS[FEEDBACK_FORMS.length - 1];

export function feedbackForm(version: number): FeedbackFormDefinition {
  const form = FEEDBACK_FORMS.find((item) => item.version === version);
  if (!form) throw new Error(`Unknown feedback form version: ${version}`);
  return form;
}

export const DEFAULT_SETTINGS = {
  semester: "Semester 4",
  academicYear: "2026",
  moduleName: "Database Management",
  moduleCode: "IT-204",
  faculty: ["Sample Teacher One", "Sample Teacher Two"]
};

export const SEMESTERS = Array.from({ length: 8 }, (_, index) => `Semester ${index + 1}`);

export function semesterKey(value: string) {
  const match = value.match(/(?:semester|sem)\s*([1-8])\b|^([1-8])$/i);
  return `semester-${match?.[1] || match?.[2] || value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}
