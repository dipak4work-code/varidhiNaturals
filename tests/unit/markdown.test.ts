import { describe, expect, it } from 'vitest';
import { extractFaq, renderMarkdown } from '@/lib/markdown';

describe('renderMarkdown', () => {
  it('renders the supported subset', () => {
    const html = renderMarkdown('## Title\n\nSome **bold** and *it*.\n\n- a\n- b\n\n1. one\n2. two\n\n> note');
    expect(html).toContain('<h2>Title</h2>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>it</em>');
    expect(html).toContain('<ul><li>a</li><li>b</li></ul>');
    expect(html).toContain('<ol><li>one</li><li>two</li></ol>');
    expect(html).toContain('<blockquote><p>note</p></blockquote>');
  });

  it('escapes HTML and blocks unsafe links', () => {
    const html = renderMarkdown('<script>alert(1)</script> [x](javascript:alert(1)) [ok](/shop) [ext](https://a.b)');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<a href="/shop">ok</a>');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('cannot break out of attributes', () => {
    expect(renderMarkdown('[x](/a"onmouseover="b)')).not.toMatch(/"onmouseover=/);
  });

  it('extracts FAQ pairs from question headings', () => {
    expect(extractFaq('intro\n\n## Is it free?\n\nYes it is.\n\n## Not a question\n\nText')).toEqual([{ q: 'Is it free?', a: 'Yes it is.' }]);
  });
});
