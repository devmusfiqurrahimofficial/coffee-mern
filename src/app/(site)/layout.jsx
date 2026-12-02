import FrontendLayout from "../../components/Layout/FrontendLayout";
import Footer from "../../components/Footer";
import { getAllContent } from "../../services/content";

export default async function SiteLayout({ children }) {
  const content = await getAllContent().catch(() => ({}));
  return <FrontendLayout footer={<Footer content={content} />}>{children}</FrontendLayout>;
}
