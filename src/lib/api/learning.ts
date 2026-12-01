import { API_BASE_URL, ApiError, apiRequest } from "./client";
import type { Locale } from "./types";

export type LearningCourse = {
  id: string; section_id: string; title_en: string; title_fr: string | null;
  description_en: string | null; description_fr: string | null; is_published: boolean;
  course_code: string; section_code: string; academic_year: string; semester: number;
  lecturer_name: string | null;
};

export type LearningSection = {
  section_id: string; course_code: string; course_name_en: string;
  course_name_fr: string | null; section_code: string; academic_year: string; semester: number;
};

export type LearningMaterial = {
  id: string; course_id: string; title_en: string; title_fr: string | null;
  body_en: string | null; body_fr: string | null; material_type: "TEXT" | "LINK" | "FILE";
  external_link: string | null; file_name: string | null; content_type: string | null;
  byte_size: number | null; module_number: number; topic_en: string; topic_fr: string | null;
  is_required: boolean; sort_order: number; visible_from: string | null;
  visible_until: string | null; is_published: boolean;
};

export type LearningMaterialInput = Pick<LearningMaterial,
  "title_en" | "title_fr" | "body_en" | "body_fr" | "material_type" |
  "external_link" | "module_number" | "topic_en" | "topic_fr" | "is_required" |
  "sort_order" | "visible_from" | "visible_until" | "is_published"> & { material_type: "TEXT" | "LINK" };

const auth = (token: string, locale: Locale) => ({ token, locale, cache: "no-store" as const });

export const listLearningCourses = (token: string, locale: Locale) =>
  apiRequest<LearningCourse[]>("/lms/courses", auth(token, locale));
export const listLearningSections = (token: string, locale: Locale) =>
  apiRequest<LearningSection[]>("/lms/available-sections", auth(token, locale));
export const createLearningCourse = (sectionId: string, token: string, locale: Locale) =>
  apiRequest<LearningCourse>("/lms/courses", { ...auth(token, locale), method: "POST", body: { section_id: sectionId } });
export const updateLearningCourse = (course: LearningCourse, token: string, locale: Locale) =>
  apiRequest<LearningCourse>(`/lms/courses/${course.id}`, {
    ...auth(token, locale), method: "PUT",
    body: {
      title_en: course.title_en, title_fr: course.title_fr,
      description_en: course.description_en, description_fr: course.description_fr,
      is_published: course.is_published,
    },
  });
export const listLearningMaterials = (courseId: string, token: string, locale: Locale) =>
  apiRequest<LearningMaterial[]>(`/lms/courses/${courseId}/materials`, auth(token, locale));
export const listLearningFileDownloads = (courseId: string, token: string, locale: Locale) =>
  apiRequest<{ material_id: string; downloads: number }[]>(`/lms/courses/${courseId}/file-downloads`, auth(token, locale));
export const saveLearningMaterial = (
  courseId: string, input: LearningMaterialInput, token: string, locale: Locale, materialId?: string,
) => apiRequest<LearningMaterial>(`/lms/courses/${courseId}/materials${materialId ? `/${materialId}` : ""}`, {
  ...auth(token, locale), method: materialId ? "PUT" : "POST", body: input,
});

export async function uploadLearningFile(
  courseId: string, file: File, fields: {
    title_en: string; title_fr: string | null; topic_en: string; topic_fr: string | null;
    module_number: number; is_required: boolean; is_published: boolean;
    visible_from: string | null; visible_until: string | null;
  }, token: string, locale: Locale,
): Promise<LearningMaterial> {
  const body = new FormData();
  body.set("file", file);
  Object.entries(fields).forEach(([key, value]) => { if (value !== null) body.set(key, String(value)); });
  const response = await fetch(`${API_BASE_URL}/lms/courses/${courseId}/files`, {
    method: "POST", body, cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale },
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new ApiError(response.status, payload.error);
  return payload.data as LearningMaterial;
}

export async function downloadLearningFile(
  courseId: string, materialId: string, token: string, locale: Locale,
): Promise<Blob> {
  const response = await fetch(`${API_BASE_URL}/lms/courses/${courseId}/files/${materialId}`, {
    cache: "no-store", headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    if (payload?.error) throw new ApiError(response.status, payload.error);
    throw new Error(`Course file request failed (${response.status}).`);
  }
  return response.blob();
}

export const publishLearningFile = (
  courseId: string, materialId: string, isPublished: boolean, token: string, locale: Locale,
) => apiRequest<LearningMaterial>(`/lms/courses/${courseId}/files/${materialId}`, {
  ...auth(token, locale), method: "PATCH", body: { is_published: isPublished },
});

export type LearningQuestion = {
  id: string; course_id: string;
  question_type: "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "ESSAY";
  prompt_en: string; prompt_fr: string | null;
  options: { key: string; label_en: string; label_fr: string | null }[] | null;
  answer_key: { key?: string; value?: boolean } | null;
  points: string;
};
export type LearningQuestionInput = Omit<LearningQuestion, "id" | "course_id">;
export const listLearningQuestions = (courseId: string, token: string, locale: Locale) =>
  apiRequest<LearningQuestion[]>(`/lms/courses/${courseId}/questions`, auth(token, locale));
export const saveLearningQuestion = (
  courseId: string, input: LearningQuestionInput, token: string, locale: Locale, questionId?: string,
) => apiRequest<LearningQuestion>(`/lms/courses/${courseId}/questions${questionId ? `/${questionId}` : ""}`, {
  ...auth(token, locale), method: questionId ? "PUT" : "POST", body: input,
});
export const deleteLearningQuestion = (courseId: string, questionId: string, token: string, locale: Locale) =>
  apiRequest<{ id: string; deleted: boolean }>(`/lms/courses/${courseId}/questions/${questionId}`, {
    ...auth(token, locale), method: "DELETE",
  });

export type LearningQuiz = {
  id: string; course_id: string; title_en: string; title_fr: string | null;
  instructions_en: string | null; instructions_fr: string | null;
  opens_at: string; closes_at: string; duration_minutes: number;
  question_count: number; is_published: boolean;
};
export type LearningQuizInput = Omit<LearningQuiz, "id" | "course_id">;
export type LearningQuizAttempt = {
  id: string; quiz_id: string; student_record_id: string | null;
  started_at: string; expires_at: string; submitted_at: string | null;
  status: "IN_PROGRESS" | "SUBMITTED" | "GRADED";
  questions: Omit<LearningQuestion, "course_id" | "answer_key">[];
  responses: Record<string, string | boolean>;
  auto_score: string | null; manual_score: string | null; final_score: string | null;
};
export const listLearningQuizzes = (courseId: string, token: string, locale: Locale) =>
  apiRequest<LearningQuiz[]>(`/lms/courses/${courseId}/quizzes`, auth(token, locale));
export const saveLearningQuiz = (
  courseId: string, input: LearningQuizInput, token: string, locale: Locale, quizId?: string,
) => apiRequest<LearningQuiz>(`/lms/courses/${courseId}/quizzes${quizId ? `/${quizId}` : ""}`, {
  ...auth(token, locale), method: quizId ? "PUT" : "POST", body: input,
});
export const startLearningQuiz = (courseId: string, quizId: string, token: string, locale: Locale) =>
  apiRequest<LearningQuizAttempt>(`/lms/courses/${courseId}/quizzes/${quizId}/start`, {
    ...auth(token, locale), method: "POST",
  });
export const getMyLearningQuizAttempt = (courseId: string, quizId: string, token: string, locale: Locale) =>
  apiRequest<LearningQuizAttempt>(`/lms/courses/${courseId}/quizzes/${quizId}/attempt/me`, auth(token, locale));
export const saveLearningQuizAnswers = (
  courseId: string, quizId: string, responses: Record<string, string | boolean>, token: string, locale: Locale,
) => apiRequest<LearningQuizAttempt>(`/lms/courses/${courseId}/quizzes/${quizId}/attempt/me/answers`, {
  ...auth(token, locale), method: "PUT", body: { responses },
});
export const submitLearningQuiz = (
  courseId: string, quizId: string, responses: Record<string, string | boolean>, token: string, locale: Locale,
) => apiRequest<LearningQuizAttempt>(`/lms/courses/${courseId}/quizzes/${quizId}/submit`, {
  ...auth(token, locale), method: "POST", body: { responses },
});
export const listLearningQuizAttempts = (courseId: string, quizId: string, token: string, locale: Locale) =>
  apiRequest<LearningQuizAttempt[]>(`/lms/courses/${courseId}/quizzes/${quizId}/attempts`, auth(token, locale));
export const gradeLearningQuiz = (
  courseId: string, quizId: string, attemptId: string, scores: Record<string, string>, token: string, locale: Locale,
) => apiRequest<LearningQuizAttempt>(`/lms/courses/${courseId}/quizzes/${quizId}/attempts/${attemptId}/grade`, {
  ...auth(token, locale), method: "PUT", body: { scores },
});

export type LearningVirtualClass = {
  id: string; course_id: string; title_en: string; title_fr: string | null;
  starts_at: string; ends_at: string; provider: "ZOOM" | "GOOGLE_MEET" | "JITSI";
  join_url: string | null; is_published: boolean;
};
export type LearningVirtualClassInput = Pick<LearningVirtualClass,
  "title_en" | "title_fr" | "starts_at" | "ends_at" | "is_published"> & { join_url: string };
export type LearningVirtualCheckIn = {
  student_record_id: string; student_number: string; student_name: string; checked_in_at: string;
};
export const listLearningVirtualClasses = (courseId: string, token: string, locale: Locale) =>
  apiRequest<LearningVirtualClass[]>(`/lms/courses/${courseId}/virtual-classes`, auth(token, locale));
export const saveLearningVirtualClass = (
  courseId: string, input: LearningVirtualClassInput, token: string, locale: Locale, sessionId?: string,
) => apiRequest<LearningVirtualClass>(`/lms/courses/${courseId}/virtual-classes${sessionId ? `/${sessionId}` : ""}`, {
  ...auth(token, locale), method: sessionId ? "PUT" : "POST", body: input,
});
export const joinLearningVirtualClass = (courseId: string, sessionId: string, token: string, locale: Locale) =>
  apiRequest<{ join_url: string; checked_in_at: string }>(`/lms/courses/${courseId}/virtual-classes/${sessionId}/join`, {
    ...auth(token, locale), method: "POST",
  });
export const listLearningVirtualCheckIns = (courseId: string, sessionId: string, token: string, locale: Locale) =>
  apiRequest<LearningVirtualCheckIn[]>(`/lms/courses/${courseId}/virtual-classes/${sessionId}/check-ins`, auth(token, locale));

export type RubricCriterion = { label_en: string; label_fr: string | null; max_points: string };
export type LearningAssignment = {
  id: string; course_id: string; title_en: string; title_fr: string | null;
  instructions_en: string; instructions_fr: string | null; due_at: string;
  max_score: string; allowed_extensions: string[]; allow_late: boolean;
  late_penalty_percent_per_day: number; allow_resubmission: boolean;
  rubric: RubricCriterion[] | null; is_published: boolean;
};
export type LearningAssignmentInput = Omit<LearningAssignment, "id" | "course_id">;
export type LearningSubmission = {
  id: string; assignment_id: string; student_record_id: string; attempt_number: number;
  file_name: string; content_type: string; byte_size: number; submitted_at: string;
  is_late: boolean; status: "SUBMITTED" | "SUBMITTED_LATE" | "GRADED" | "RETURNED";
  raw_score: string | null; final_score: string | null;
  feedback_en: string | null; feedback_fr: string | null;
  rubric_scores: { criterion_index: number; score: string }[] | null;
  graded_at: string | null; returned_at: string | null;
  student_name: string | null; student_number: string | null;
};

export const listLearningAssignments = (courseId: string, token: string, locale: Locale) =>
  apiRequest<LearningAssignment[]>(`/lms/courses/${courseId}/assignments`, auth(token, locale));
export const saveLearningAssignment = (
  courseId: string, input: LearningAssignmentInput, token: string, locale: Locale, assignmentId?: string,
) => apiRequest<LearningAssignment>(`/lms/courses/${courseId}/assignments${assignmentId ? `/${assignmentId}` : ""}`, {
  ...auth(token, locale), method: assignmentId ? "PUT" : "POST", body: input,
});
export const listLearningSubmissions = (
  courseId: string, assignmentId: string, token: string, locale: Locale, mine: boolean,
) => apiRequest<LearningSubmission[]>(
  `/lms/courses/${courseId}/assignments/${assignmentId}/submissions${mine ? "/me" : ""}`,
  auth(token, locale),
);
export async function submitLearningAssignment(
  courseId: string, assignmentId: string, file: File, token: string, locale: Locale,
): Promise<LearningSubmission> {
  const body = new FormData(); body.set("file", file);
  const response = await fetch(`${API_BASE_URL}/lms/courses/${courseId}/assignments/${assignmentId}/submissions`, {
    method: "POST", body, cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale },
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new ApiError(response.status, payload.error);
  return payload.data as LearningSubmission;
}
export async function downloadLearningSubmission(
  courseId: string, assignmentId: string, submissionId: string, token: string, locale: Locale,
): Promise<Blob> {
  const response = await fetch(
    `${API_BASE_URL}/lms/courses/${courseId}/assignments/${assignmentId}/submissions/${submissionId}/file`,
    { cache: "no-store", headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale } },
  );
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    if (payload?.error) throw new ApiError(response.status, payload.error);
    throw new Error(`Submission download failed (${response.status}).`);
  }
  return response.blob();
}
export const gradeLearningSubmission = (
  courseId: string, assignmentId: string, submissionId: string,
  body: { raw_score: string; feedback_en: string | null; feedback_fr: string | null; rubric_scores: string[] | null },
  token: string, locale: Locale,
) => apiRequest<LearningSubmission>(
  `/lms/courses/${courseId}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
  { ...auth(token, locale), method: "PUT", body },
);
export const returnLearningSubmission = (
  courseId: string, assignmentId: string, submissionId: string, token: string, locale: Locale,
) => apiRequest<LearningSubmission>(
  `/lms/courses/${courseId}/assignments/${assignmentId}/submissions/${submissionId}/return`,
  { ...auth(token, locale), method: "POST" },
);
