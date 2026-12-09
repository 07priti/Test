import { z } from 'zod';

const envSchema = z.object({
    DATABASE_PATH: z.string().default('./data/pr_reviewer.db'),
    GITHUB_TOKEN: z.string().min(1),
    OPENAI_API_KEY: z.string().min(1),
    OPENAI_MODEL: z.string().default('gpt-4o'),
    PORT: z.coerce.number().default(3001),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    MAX_CONCURRENT_REVIEWS: z.coerce.number().default(5),
    BATCH_SIZE: z.coerce.number().default(10),
    MAX_FILES_PER_STAGE: z.coerce.number().default(50),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
    if (cachedEnv) return cachedEnv;

    const result = envSchema.safeParse(process.env);
    if (!result.success) {
        const errors = result.error.format();
        throw new Error(`Invalid environment configuration:\n${JSON.stringify(errors, null, 2)}`);
    }

    cachedEnv = result.data;
    return cachedEnv;
}

export function resetEnv(): void {
    cachedEnv = null;
}
