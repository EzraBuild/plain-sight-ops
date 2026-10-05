import { describe, expect, it } from 'vitest';
import { DEFAULT_LIST_QUERY, listIncidentsParamsSchema, parseListQuery, toListSearchParams } from './list-query';

const parse = (search: string) => parseListQuery(new URLSearchParams(search));

describe('parseListQuery (untrusted URL input)', () => {
  it('returns defaults for an empty URL', () => {
    expect(parse('')).toEqual(DEFAULT_LIST_QUERY);
  });

  it('keeps a created range that is a date and time, and drops one that is not', () => {
    expect(parse('createdFrom=2026-10-03T14:00:00.000Z&createdTo=tomorrow')).toMatchObject({
      createdFrom: '2026-10-03T14:00:00.000Z',
      createdTo: '',
    });
  });

  it('drops unknown filter values and normalizes order and duplicates', () => {
    expect(parse('status=resolved,bogus,triggered,resolved&severity=CRITICAL,low')).toMatchObject({
      status: ['triggered', 'resolved'],
      severity: ['low'],
    });
  });

  it('rejects service values that are not service slugs', () => {
    expect(parse('service=payments-api,<script>,orders-api,payments-api').service).toEqual([
      'orders-api',
      'payments-api',
    ]);
  });

  it('falls back on invalid sort, order, page and page size', () => {
    expect(parse('sort=__proto__&order=sideways&page=-3&pageSize=7')).toMatchObject({
      sort: 'updatedAt',
      order: 'desc',
      page: 1,
      pageSize: 25,
    });
    expect(parse('page=1e9').page).toBe(1);
  });

  it('trims and caps the search term', () => {
    expect(parse(`q=${'  x'.repeat(300)}`).q).toHaveLength(200);
  });
});

describe('toListSearchParams', () => {
  it('omits defaults for shareable URLs and round-trips through the parser', () => {
    const query = { ...DEFAULT_LIST_QUERY, q: 'db', status: ['triggered' as const], page: 3 };
    const params = toListSearchParams(query, { omitDefaults: true });

    expect(params.toString()).toBe('q=db&status=triggered&page=3');
    expect(parseListQuery(params)).toEqual(query);
  });

  it('produces params the strict server schema accepts', () => {
    const params = toListSearchParams({ ...DEFAULT_LIST_QUERY, severity: ['critical', 'high'], service: ['cdn-edge'] });
    expect(listIncidentsParamsSchema.safeParse(Object.fromEntries(params)).success).toBe(true);
  });
});
