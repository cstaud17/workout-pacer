import { expect, test } from 'vitest';
import { parseInline, parseMarkdown } from './markdown';

const t = (text: string) => ({ kind: 'text', text });

test('bold, italic and links', () => {
  expect(parseInline('**Go:** now')).toEqual([{ kind: 'strong', children: [t('Go:')] }, t(' now')]);
  expect(parseInline('*x* and _y_')).toEqual([
    { kind: 'em', children: [t('x')] }, t(' and '), { kind: 'em', children: [t('y')] },
  ]);
  expect(parseInline('see [[Note|alias]]')).toEqual([t('see '), t('alias')]);
  expect(parseInline('[v](https://example.com/a) https://example.com/b.')).toEqual([
    { kind: 'link', href: 'https://example.com/a', text: 'v' }, t(' '),
    { kind: 'link', href: 'https://example.com/b', text: 'https://example.com/b' }, t('.'),
  ]);
});

test('unsafe links and raw HTML stay plain text', () => {
  expect(parseInline('[x](javascript:1)')).toEqual([t('[x](javascript:1)')]);
  expect(parseInline('<img src=x onerror=1>')).toEqual([t('<img src=x onerror=1>')]);
});

test('ordinary symbols are left alone', () => {
  for (const text of ['3 * 4 * 5', 'snake_case_name', '2.5-5 lb', '** open']) {
    expect(parseInline(text)).toEqual([t(text)]);
  }
});

test('nested lists return to the outer level', () => {
  expect(parseMarkdown('- a\n   - b\n   - c\n- d')).toMatchObject([
    {
      kind: 'list',
      items: [
        { children: [t('a')], blocks: [{ kind: 'list', items: [{ children: [t('b')] }, { children: [t('c')] }] }] },
        { children: [t('d')], blocks: [] },
      ],
    },
  ]);
});

test('headings, paragraphs, ordered lists, tabs and wrapped lines', () => {
  expect(parseMarkdown('# T\none\ntwo\n\n3. x\n4. y\n\n* a\n\t* b')).toMatchObject([
    { kind: 'heading', children: [t('T')] },
    { kind: 'paragraph', children: [t('one two')] },
    { kind: 'list', ordered: true, start: 3, items: [{}, {}] },
    { kind: 'list', ordered: false, items: [{ blocks: [{ kind: 'list' }] }] },
  ]);
});

test('text after a list starts a new paragraph', () => {
  expect(parseMarkdown('- a\n\nafter').map((b) => b.kind)).toEqual(['list', 'paragraph']);
});
