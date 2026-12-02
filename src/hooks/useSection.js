import { useGetContentQuery } from "../redux/api/contentApi/contentApi";
import { resolveSection } from "../content/sections";

export { splitAccent } from "../content/sections";

/** CMS fields of one section, for Client Components (see content/sections.js). */
export const useSection = (page, sectionId) => {
  const { data } = useGetContentQuery();
  return resolveSection(data, page, sectionId);
};
