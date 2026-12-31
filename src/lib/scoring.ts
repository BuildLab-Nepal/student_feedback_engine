import type { QuestionType } from "./questions";

export const remark = (percentage: number) => percentage >= 90 ? "Excellent" : percentage >= 80 ? "Very Good" : percentage >= 70 ? "Good" : percentage >= 60 ? "Satisfactory" : "Needs Improvement";

/** Totals for responses that were all given on the same form version. */
export function scoreResponses(submissions: { answers: { rating: number }[] }[], maxMarksPerResponse: number) {
  const totalMarks = submissions.reduce((sum, submission) => sum + submission.answers.reduce((marks, answer) => marks + answer.rating, 0), 0);
  return scoreTotals(submissions.length, totalMarks, maxMarksPerResponse);
}

export function scoreTotals(responses: number, totalMarks: number, maxMarksPerResponse: number) {
  const maximumMarks = responses * maxMarksPerResponse;
  const percentage = maximumMarks ? totalMarks / maximumMarks * 100 : 0;
  return { responses, totalMarks, maximumMarks, averageMarks: responses ? totalMarks / responses : 0, percentage, remarks: responses ? remark(percentage) : "No Responses" };
}

/** Per-question measures. The positive rate is Yes for yesno, and 4 or 5 for likert. */
export function summarizeRatings(type: QuestionType, ratings: number[]) {
  const responses = ratings.length;
  const yes = type === "yesno" ? ratings.filter((rating) => rating === 1).length : 0;
  const no = type === "yesno" ? responses - yes : 0;
  const ratingCounts = type === "likert" ? [1, 2, 3, 4, 5].map((value) => ratings.filter((rating) => rating === value).length) : [];
  const positive = type === "yesno" ? yes : type === "likert" ? ratingCounts[3] + ratingCounts[4] : null;
  return {
    responses, yes, no, ratingCounts,
    positiveRate: positive !== null && responses ? positive / responses * 100 : null,
    averageRating: (type === "likert" || type === "rating") && responses ? ratings.reduce((sum, rating) => sum + rating, 0) / responses : null
  };
}
