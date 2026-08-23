const listen = jest.fn()
const httpServer = { listen }
const createServer = jest.fn(() => httpServer)
const connect = jest.fn()
const ioInstance = { id: 'io' }
const SocketServer = jest.fn(() => ioInstance)
const createApp = jest.fn(() => ({ id: 'app' }))
const onconnect = jest.fn()

jest.mock('http', () => ({ createServer }))
jest.mock('mongoose', () => ({ __esModule: true, default: { connect } }))
jest.mock('socket.io', () => ({ Server: SocketServer }))
jest.mock('../src/app', () => ({ createApp }))
jest.mock('../src/services/sockets/websocket.service', () => ({ onconnect }))

/** Importing src/server runs startServer as a side effect, as in production. */
const loadServer = (): typeof import('../src/server') => {
  let mod: typeof import('../src/server') | undefined
  jest.isolateModules(() => {
    mod = require('../src/server')
  })
  return mod as typeof import('../src/server')
}

describe('server', () => {
  let consoleLog: jest.SpyInstance
  let consoleError: jest.SpyInstance

  beforeEach(() => {
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined)
    consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    connect.mockResolvedValue(undefined)
    createServer.mockReturnValue(httpServer)
    SocketServer.mockReturnValue(ioInstance)
    createApp.mockReturnValue({ id: 'app' })
  })

  it('wires the app, database, sockets and listener together', () => {
    loadServer()

    expect(createApp).toHaveBeenCalled()
    expect(connect).toHaveBeenCalledWith('mongodb://localhost/userdb', {
      dbName: undefined,
    })
    expect(createServer).toHaveBeenCalledWith({ id: 'app' })
    expect(SocketServer).toHaveBeenCalledWith(httpServer, {
      cors: { origin: 'http://localhost:3000' },
    })
    expect(global.io).toBe(ioInstance)
    expect(onconnect).toHaveBeenCalledWith(ioInstance)
    expect(listen).toHaveBeenCalledWith(8081, expect.any(Function))
  })

  it('announces the port once listening', () => {
    loadServer()

    const [, onListening] = listen.mock.calls[0]
    onListening()

    expect(consoleLog).toHaveBeenCalledWith('Server is listenings 8081 port')
  })

  it('logs a connection failure instead of crashing the process', async () => {
    const error = new Error('ECONNREFUSED')
    connect.mockRejectedValue(error)

    loadServer()
    await new Promise(resolve => setImmediate(resolve))

    expect(consoleError).toHaveBeenCalledWith('MongoDB connection error:', error)
    // The listener is still up: a dead database must not take the API down.
    expect(listen).toHaveBeenCalled()
  })

  it('exports startServer for a second, explicit start', () => {
    const { startServer } = loadServer()
    createServer.mockClear()

    startServer()

    expect(createServer).toHaveBeenCalledTimes(1)
  })
})
