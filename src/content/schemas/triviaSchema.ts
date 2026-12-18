import { z } from 'zod';

export type ContentValidationResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly errors: readonly string[] };

/**
 * Runtime schema validation for offline Nature Trivia questions.
 * Enforces all six required categories, 4 distinct choices, valid correctIndex,
 * authoritative source citations, YYYY-MM-DD reviewedDate, and minimum 30-question bank size.
 */

export const TRIVIA_CATEGORIES = [
  'forest_ecosystems',
  'biodiversity',
  'native_trees_habitats',
  'wildlife',
  'climate_threats',
  'conservation_actions',
] as const;

export const TRIVIA_CATEGORY_LABELS: Record<TriviaCategory, string> = {
  forest_ecosystems: 'Forest Ecosystems',
  biodiversity: 'Biodiversity',
  native_trees_habitats: 'Native Trees & Habitats',
  wildlife: 'Wildlife',
  climate_threats: 'Climate & Environmental Threats',
  conservation_actions: 'Conservation Actions',
};

export const triviaCategorySchema = z.enum(TRIVIA_CATEGORIES);
export const triviaDifficultySchema = z.enum(['easy', 'medium', 'hard']);

export type TriviaCategory = z.infer<typeof triviaCategorySchema>;
export type TriviaDifficulty = z.infer<typeof triviaDifficultySchema>;

export const MINIMUM_TRIVIA_BANK_SIZE = 30;

export const triviaQuestionSchema = z.object({
  id: z
    .string()
    .min(3, 'Question id must be at least 3 characters.')
    .regex(/^[a-z0-9_]+$/, 'Question id must use lowercase snake_case.'),
  category: triviaCategorySchema,
  difficulty: triviaDifficultySchema,
  prompt: z.string().min(12, 'Question prompt must be at least 12 characters.'),
  choices: z
    .tuple([
      z.string().min(1, 'Choice A cannot be empty.'),
      z.string().min(1, 'Choice B cannot be empty.'),
      z.string().min(1, 'Choice C cannot be empty.'),
      z.string().min(1, 'Choice D cannot be empty.'),
    ])
    .superRefine((choices, ctx) => {
      const normalized = new Set<string>();
      choices.forEach((choice, idx) => {
        const key = choice.trim().toLowerCase();
        if (normalized.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [idx],
            message: `Duplicate answer choice "${choice}".`,
          });
        }
        normalized.add(key);
      });
    }),
  correctIndex: z
    .number()
    .int('correctIndex must be an integer.')
    .min(0, 'correctIndex must be between 0 and 3.')
    .max(3, 'correctIndex must be between 0 and 3.'),
  explanation: z
    .string()
    .min(20, 'Educational explanation must be at least 20 characters.'),
  sourceTitle: z.string().min(3, 'Authoritative sourceTitle is required.'),
  sourceRef: z
    .string()
    .min(6, 'Direct source URL or stable citation is required.')
    .refine(
      (val) => val.startsWith('https://') || val.length >= 10,
      'sourceRef must be an https:// URL or a stable authoritative citation.',
    ),
  reviewedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'reviewedDate must follow YYYY-MM-DD format.'),
});

export type TriviaQuestionRecord = z.infer<typeof triviaQuestionSchema>;

const rawBankSchema = z.array(triviaQuestionSchema);

/**
 * Validates the complete Nature Trivia bank, checking:
 * - Minimum 30 valid questions
 * - Unique question IDs
 * - All 6 required categories represented
 */
export function validateTriviaBank(
  input: unknown,
): ContentValidationResult<readonly TriviaQuestionRecord[]> {
  const parsed = rawBankSchema.safeParse(input);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
      return `${path}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const questions = parsed.data;
  const errors: string[] = [];

  if (questions.length < MINIMUM_TRIVIA_BANK_SIZE) {
    errors.push(
      `bank: Expected at least ${MINIMUM_TRIVIA_BANK_SIZE} trivia questions, received ${questions.length}.`,
    );
  }

  const seenIds = new Set<string>();
  const seenCategories = new Set<TriviaCategory>();

  questions.forEach((q, idx) => {
    if (seenIds.has(q.id)) {
      errors.push(`${idx}.id: Duplicate trivia question id "${q.id}".`);
    }
    seenIds.add(q.id);
    seenCategories.add(q.category);
  });

  for (const requiredCategory of TRIVIA_CATEGORIES) {
    if (!seenCategories.has(requiredCategory)) {
      errors.push(
        `bank: Required trivia category "${requiredCategory}" has no questions.`,
      );
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: questions };
}
