import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'
import { QueryUsersDto, SORTABLE_COLUMNS } from './query-users.dto'

const parse = (query: Record<string, unknown>) =>
  plainToInstance(QueryUsersDto, query, { enableImplicitConversion: false })

describe('QueryUsersDto', () => {
  it('coerces the numeric query strings Express hands over', () => {
    const dto = parse({ page: '3', perPage: '25' })

    expect(dto.page).toBe(3)
    expect(dto.perPage).toBe(25)
    expect(validateSync(dto)).toHaveLength(0)
  })

  it('applies defaults when the client sends nothing', () => {
    const dto = parse({})

    expect(dto).toEqual({
      orderBy: 'name',
      order: 'asc',
      page: 1,
      perPage: 10,
    })
    expect(validateSync(dto)).toHaveLength(0)
  })

  it('rejects a column that is not on the allow-list', () => {
    // Without this, orderBy would be an arbitrary column name from the client.
    const errors = validateSync(parse({ orderBy: 'password' }))

    expect(errors.map(e => e.property)).toEqual(['orderBy'])
  })

  it.each([
    ['order', { order: 'sideways' }],
    ['page', { page: '0' }],
    ['perPage', { perPage: '-1' }],
  ])('rejects an out-of-range %s', (property, query) => {
    expect(validateSync(parse(query)).map(e => e.property)).toEqual([property])
  })

  it('allows exactly the sortable columns', () => {
    expect(SORTABLE_COLUMNS).toEqual(['name', 'status', 'createdAt'])
  })
})
