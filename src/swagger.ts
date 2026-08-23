import path from 'path'
import swaggerJSDoc from 'swagger-jsdoc'
import { port } from './config'

/**
 * swagger-jsdoc re-reads the route files from disk, so the glob has to match
 * what is actually on disk next to `app`: `.ts` under `npm run dev` (ts-node
 * runs from `src/`), `.js` under `npm start` (compiled into `dist/`).
 */
export const routeGlob = (filename: string): string =>
  `routes/*.${filename.endsWith('.ts') ? 'ts' : 'js'}`

/** The error codes every failure response carries. */
export const ERROR_CODES = {
  INVALID_PASSWORD_ERROR: 1,
  EXPIRED_TOKEN_ERROR: 2,
  EMPTY_FIELD_ERROR: 3,
  USER_DOESNT_EXIST: 4,
  INTERNAL_SERVER_ERROR: 5,
  NOT_ROOM_ADMIN: 6,
} as const

export const swaggerDefinition: swaggerJSDoc.OAS3Definition = {
  openapi: '3.0.3',
  info: {
    title: 'userdb API',
    version: '1.0.0',
    description: [
      'User directory with JWT auth and a Socket.IO presence layer.',
      '',
      '**Authentication.** `POST /login` returns a token. Send it in the',
      '`Authorization` header **verbatim — there is no `Bearer ` prefix**.',
      'Every endpoint except `POST /user` (registration) and `POST /login`',
      'requires it.',
      '',
      '**Presence.** Connect a Socket.IO client with `?token=<jwt>`; the server',
      'emits `status change` (a JSON *string*) when a user goes on- or offline,',
      'and `new user` (an object) when someone registers.',
    ].join('\n'),
  },
  servers: [
    {
      url: `http://localhost:${port}/api`,
      description: 'Local server',
    },
  ],
  tags: [
    { name: 'Auth', description: 'Login and token issuing' },
    { name: 'Users', description: 'Operations about users' },
  ],
  components: {
    securitySchemes: {
      // Not `http`/`bearer`: protectRoute reads the raw header value.
      tokenAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'Authorization',
        description: 'The raw JWT from `POST /login`, with no `Bearer ` prefix',
      },
    },
    schemas: {
      User: {
        type: 'object',
        description: 'A user as returned by the API. Never includes the hash.',
        properties: {
          _id: { type: 'string', example: '6a8a397974a91e37deb612f2' },
          name: { type: 'string', example: 'ada' },
          status: {
            type: 'boolean',
            description: 'true while the user has a live socket connection',
            example: false,
          },
          __v: { type: 'integer', example: 0 },
        },
      },
      UserSummary: {
        type: 'object',
        description: 'The projection returned by the list endpoint.',
        properties: {
          _id: { type: 'string', example: '6a8a397974a91e37deb612f2' },
          name: { type: 'string', example: 'ada' },
          status: { type: 'boolean', example: false },
        },
      },
      NewUser: {
        type: 'object',
        required: ['name', 'password'],
        properties: {
          name: {
            type: 'string',
            description: 'Unique across all users',
            example: 'ada',
          },
          password: { type: 'string', format: 'password', example: 's3cret' },
        },
      },
      UserUpdate: {
        type: 'object',
        required: ['id'],
        description: 'Every property other than `id` is applied with `$set`.',
        properties: {
          id: { type: 'string', example: '6a8a397974a91e37deb612f2' },
          name: { type: 'string', example: 'ada-renamed' },
        },
      },
      Credentials: {
        type: 'object',
        required: ['name', 'password'],
        properties: {
          name: { type: 'string', example: 'ada' },
          password: { type: 'string', format: 'password', example: 's3cret' },
        },
      },
      LoginResult: {
        type: 'object',
        properties: {
          token: {
            type: 'string',
            description: 'Valid for 10 hours',
            example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
          },
          user: { $ref: '#/components/schemas/User' },
        },
      },
      UserList: {
        type: 'object',
        properties: {
          total: {
            type: 'integer',
            description: 'Total users, ignoring pagination',
            example: 42,
          },
          users: {
            type: 'array',
            items: { $ref: '#/components/schemas/UserSummary' },
          },
        },
      },
      Error: {
        type: 'object',
        properties: {
          errorCode: {
            type: 'integer',
            description: [
              '1 invalid password, 2 expired/invalid token,',
              '3 empty required field, 4 user does not exist,',
              '5 internal error, 6 not a room admin',
            ].join(' '),
            enum: Object.values(ERROR_CODES),
            example: ERROR_CODES.EXPIRED_TOKEN_ERROR,
          },
          message: { type: 'string', example: 'Invalid token' },
        },
      },
      OperationError: {
        type: 'object',
        description: 'Returned when a database operation fails.',
        properties: {
          message: {
            type: 'string',
            description: 'The controller that failed',
            example: 'getAllUsers',
          },
          error: { type: 'object', description: 'The driver error' },
        },
      },
    },
    responses: {
      Unauthorized: {
        description: 'Token missing, or it names a user that no longer exists',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' },
            example: { errorCode: ERROR_CODES.EMPTY_FIELD_ERROR, message: 'Provide token' },
          },
        },
      },
      InvalidToken: {
        description: 'Token present but expired or malformed',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' },
            example: { errorCode: ERROR_CODES.EXPIRED_TOKEN_ERROR, message: 'jwt expired' },
          },
        },
      },
    },
  },
  security: [{ tokenAuth: [] }],
}

/**
 * Absolute glob for the route files, always forward-slashed: the underlying
 * `glob` treats a Windows backslash as an escape, not a separator, and would
 * silently match nothing.
 */
export const routeGlobPath = (basedir: string, filename: string): string =>
  path.join(basedir, routeGlob(filename)).replace(/\\/g, '/')

/** Builds the OpenAPI document by scanning the route files next to `app`. */
export const buildSpec = (basedir: string, filename: string): object =>
  swaggerJSDoc({
    definition: swaggerDefinition,
    apis: [routeGlobPath(basedir, filename)],
  })
