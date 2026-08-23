jest.mock('../src/services/auth.service')
jest.mock('../src/controllers/user.controller')
jest.mock('../src/controllers/auth.controller')

import { NextFunction, Request, Response } from 'express'
import request from 'supertest'
import * as authService from '../src/services/auth.service'
import * as userController from '../src/controllers/user.controller'
import * as authController from '../src/controllers/auth.controller'
import { corsHeaders, createApp, routeGlob } from '../src/app'
import { mockRequest, mockResponse } from './helpers'

const guard = authService.protectRoute as jest.Mock

/** Answers with the handler's own name so each route can be told apart. */
const stub = (name: string) => (_req: Request, res: Response) => {
  res.json({ handler: name })
}

beforeEach(() => {
  guard.mockImplementation(
    (_req: Request, _res: Response, next: NextFunction) => {
      next()
    },
  )
  ;(userController.root as jest.Mock).mockImplementation(stub('root'))
  ;(userController.getAllUsers as jest.Mock).mockImplementation(
    stub('getAllUsers'),
  )
  ;(userController.getUserById as jest.Mock).mockImplementation(
    stub('getUserById'),
  )
  ;(userController.createUser as jest.Mock).mockImplementation(
    stub('createUser'),
  )
  ;(userController.updateUser as jest.Mock).mockImplementation(
    stub('updateUser'),
  )
  ;(userController.removeUser as jest.Mock).mockImplementation(
    stub('removeUser'),
  )
  ;(userController.removeAllUsers as jest.Mock).mockImplementation(
    stub('removeAllUsers'),
  )
  ;(authController.login as jest.Mock).mockImplementation(stub('login'))
})

describe('routeGlob', () => {
  it('scans .ts sources when running from src via ts-node', () => {
    expect(routeGlob('/app/src/app.ts')).toBe('./routes/*.ts')
  })

  it('scans compiled .js when running from dist', () => {
    expect(routeGlob('/app/dist/app.js')).toBe('./routes/*.js')
  })
})

describe('corsHeaders', () => {
  it('sets the permissive CORS headers and continues', () => {
    const res = mockResponse()
    const next = jest.fn()

    corsHeaders(mockRequest(), res, next)

    expect(res.header).toHaveBeenCalledWith('Access-Control-Allow-Origin', '*')
    expect(res.header).toHaveBeenCalledWith(
      'Access-Control-Allow-Headers',
      'Origin, X-Requested-With, Content-Type, Accept',
    )
    expect(res.header).toHaveBeenCalledWith(
      'Access-Control-Allow-Methods',
      'GET, POST, OPTIONS, PUT, DELETE',
    )
    expect(next).toHaveBeenCalled()
  })
})

describe('createApp', () => {
  const app = createApp()

  it.each([
    ['get', '/api/', 'root'],
    ['get', '/api/users', 'getAllUsers'],
    ['get', '/api/user/abc', 'getUserById'],
    ['post', '/api/user', 'createUser'],
    ['put', '/api/user', 'updateUser'],
    ['delete', '/api/user/abc', 'removeUser'],
    ['delete', '/api/users', 'removeAllUsers'],
    ['post', '/api/login', 'login'],
  ])('routes %s %s to %s', async (method, path, handler) => {
    const res = await (request(app) as never as Record<string, Function>)[
      method
    ](path)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ handler })
  })

  it('guards every route except registration and login', async () => {
    await request(app).post('/api/user').send({})
    await request(app).post('/api/login').send({})

    expect(guard).not.toHaveBeenCalled()

    await request(app).get('/api/users')

    expect(guard).toHaveBeenCalledTimes(1)
  })

  it('applies the CORS headers to responses', async () => {
    const res = await request(app).get('/api/users')

    expect(res.headers['access-control-allow-origin']).toBe('*')
    expect(res.headers['access-control-allow-methods']).toBe(
      'GET, POST, OPTIONS, PUT, DELETE',
    )
  })

  it('parses a JSON body', async () => {
    await request(app).put('/api/user').send({ id: '1', name: 'renamed' })

    const [req] = (userController.updateUser as jest.Mock).mock.calls[0]
    expect(req.body).toEqual({ id: '1', name: 'renamed' })
  })

  it('parses a urlencoded body', async () => {
    await request(app).put('/api/user').type('form').send({ name: 'renamed' })

    const [req] = (userController.updateUser as jest.Mock).mock.calls[0]
    expect(req.body).toEqual({ name: 'renamed' })
  })

  it('serves the generated Swagger spec and UI', async () => {
    const spec = await request(app).get('/api-docs.json')

    expect(spec.status).toBe(200)
    expect(Object.keys(spec.body.paths)).toEqual(
      expect.arrayContaining([
        '/login',
        '/users',
        '/user/{id}',
        '/user',
      ]),
    )
    expect(Object.keys(spec.body.definitions)).toEqual(
      expect.arrayContaining(['AuthLogin', 'User', 'UserUpdate']),
    )

    const ui = await request(app).get('/api-docs')
    expect(ui.status).toBe(200)
  })
})
