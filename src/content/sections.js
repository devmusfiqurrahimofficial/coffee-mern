// Pure helpers for CMS content. No React or Redux here, so Server
// Components can use them too.
import { getPageSchema } from "./pageContentSchema";
import { toImageUrl } from "../utils/imageUrl";

export const splitAccent = (title = "", accent = "") => {
  if (!accent || !title.toLowerCase().includes(accent.toLowerCase())) {
    return [{ text: title, accent: false }];
  }
  const parts = [];
  let rest = title;
  const lowerTitle = title.toLowerCase();
  const lowerAccent = accent.toLowerCase();
  let index = lowerTitle.indexOf(lowerAccent);
  while (index !== -1) {
    if (index > 0) parts.push({ text: rest.slice(0, index), accent: false });
    parts.push({ text: rest.slice(index, index + accent.length), accent: true });
    rest = rest.slice(index + accent.length);
    index = rest.toLowerCase().indexOf(lowerAccent);
  }
  if (rest) parts.push({ text: rest, accent: false });
  return parts;
};

/**
 * The fields of one CMS section: the saved value when there is one,
 * otherwise the default from the schema. Image fields become URLs.
 */
export const resolveSection = (content, page, sectionId) => {
  const schema = getPageSchema(page);
  const section = schema?.sections.find((item) => item.id === sectionId);
  const saved = content?.[page]?.[sectionId] || {};

  const fields = {};
  for (const field of section?.fields || []) {
    const savedValue = saved[field.key];
    if (field.type === "image") {
      fields[field.key] = savedValue ? toImageUrl(savedValue) : field.default;
    } else {
      fields[field.key] = typeof savedValue === "string" && savedValue.trim() !== "" ? savedValue : field.default;
    }
  }
  return fields;
};
