import mongoose from 'mongoose'
import User from '../src/models/user.model'

describe('User model', () => {
  afterAll(() => {
    mongoose.deleteModel('User')
  })

  it('registers the User model', () => {
    expect(User.modelName).toBe('User')
  })

  it('declares name, status and password', () => {
    const paths = User.schema.paths

    expect(paths.name.instance).toBe('String')
    expect(paths.name.options.required).toBe(true)
    expect(paths.name.options.unique).toBe(true)

    expect(paths.status.instance).toBe('Boolean')
    expect(paths.status.options.default).toBe(false)

    expect(paths.password.instance).toBe('String')
    expect(paths.password.options.required).toBe(true)
  })

  it('defaults status to false on a new document', () => {
    const doc = new User({ name: 'someone', password: 'hash' })

    expect(doc.status).toBe(false)
    expect(doc.name).toBe('someone')
  })
})
