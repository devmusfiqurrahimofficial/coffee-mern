import { unstable_cache } from "next/cache";
import { CONTENT_SCHEMAS } from "@/content/pageContentSchema";
import { ApiError } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const CONTENT_CACHE_TAG = "page-content";

const MAX_TEXT_LENGTH = 3000;
const CONTENT_IMAGE_REF = /^content\/[0-9a-f-]{36}$/;

type Sections = Record<string, Record<string, string>>;
interface FieldSchema {
  key: string;
  type: string;
}
interface PageSchema {
  sections: { id: string; fields: FieldSchema[] }[];
}

const schemas = CONTENT_SCHEMAS as Record<string, PageSchema>;

export function isContentPage(page: string): boolean {
  return Object.hasOwn(schemas, page);
}

/**
 * Accepts only the sections and fields the dashboard editor knows about, as
 * plain strings. Image fields must be empty or point at an uploaded image.
 */
export function validateSections(page: string, input: unknown): Sections {
  const schema = schemas[page];
  if (!schema) throw new ApiError(404, "Unknown page");
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ApiError(400, "sections must be an object");
  }

  const cleaned: Sections = {};
  for (const [sectionId, fields] of Object.entries(input)) {
    const sectionSchema = schema.sections.find((section) => section.id === sectionId);
    if (!sectionSchema) throw new ApiError(400, `Unknown section: ${sectionId}`);
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
      throw new ApiError(400, `Section ${sectionId} must be an object`);
    }

    cleaned[sectionId] = {};
    for (const [key, value] of Object.entries(fields)) {
      const field = sectionSchema.fields.find((item) => item.key === key);
      if (!field) throw new ApiError(400, `Unknown field: ${sectionId}.${key}`);
      if (typeof value !== "string") throw new ApiError(400, `${sectionId}.${key} must be text`);

      const trimmed = value.trim();
      if (trimmed.length > MAX_TEXT_LENGTH) {
        throw new ApiError(400, `${sectionId}.${key} is too long (max ${MAX_TEXT_LENGTH} characters)`);
      }
      if (field.type === "image" && trimmed && !CONTENT_IMAGE_REF.test(trimmed)) {
        throw new ApiError(400, `${sectionId}.${key} has an invalid image reference`);
      }
      cleaned[sectionId][key] = trimmed;
    }
  }
  return cleaned;
}

export const getAllContent = unstable_cache(
  async (): Promise<Record<string, Sections>> => {
    const db = await getDb();
    const docs = await db.collection<{ _id: string; sections?: Sections }>("pageContent").find().toArray();
    const content: Record<string, Sections> = {};
    for (const doc of docs) {
      if (isContentPage(doc._id)) content[doc._id] = doc.sections ?? {};
    }
    return content;
  },
  ["page-content"],
  { tags: [CONTENT_CACHE_TAG], revalidate: 600 }
);
