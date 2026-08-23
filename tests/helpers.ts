import { Request, Response } from 'express'

export interface MockResponse extends Response {
  status: jest.Mock
  json: jest.Mock
  send: jest.Mock
  header: jest.Mock
}

/** Minimal Express response double; status/json/send/header are chainable spies. */
export const mockResponse = (): MockResponse => {
  const res = {} as MockResponse
  res.status = jest.fn().mockReturnValue(res)
  res.json = jest.fn().mockReturnValue(res)
  res.send = jest.fn().mockReturnValue(res)
  res.header = jest.fn().mockReturnValue(res)
  return res
}

export const mockRequest = (overrides: Partial<Request> = {}): Request =>
  ({ body: {}, params: {}, query: {}, headers: {}, ...overrides } as Request)
