import { renderMarkdown } from '@/lib/markdown';
import { cn } from './cn';

/** CMS Markdown body. renderMarkdown escapes all HTML, so this is safe for admin-edited content. */
export function Prose({ markdown, className }: { markdown: string; className?: string }) {
  return <div className={cn('prose-vn', className)} dangerouslySetInnerHTML={{ __html: renderMarkdown(markdown) }} />;
}
