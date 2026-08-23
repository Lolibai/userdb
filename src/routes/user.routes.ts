import express from 'express'
import * as userController from '../controllers/user.controller'
import { protectRoute } from '../services/auth.service'

const userRouter = express.Router()

/**
 * @openapi
 * /:
 *   get:
 *     summary: Health greeting
 *     description: Returns a fixed string. Useful for checking that a token works.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: The greeting
 *         content:
 *           text/html:
 *             schema:
 *               type: string
 *               example: HELLO WORLD
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       400:
 *         $ref: '#/components/responses/InvalidToken'
 */
userRouter.get('/', protectRoute, userController.root)

/**
 * @openapi
 * /users:
 *   get:
 *     summary: List users, paginated
 *     description: >
 *       Returns one page of users plus the unpaginated total. `page` is
 *       1-based. All four query parameters are required in practice — omitting
 *       them yields `NaN` offsets.
 *     tags: [Users]
 *     parameters:
 *       - in: query
 *         name: orderBy
 *         required: true
 *         schema: { type: string, example: name }
 *         description: Field to sort on
 *       - in: query
 *         name: order
 *         required: true
 *         schema: { type: string, enum: [asc, desc], example: asc }
 *       - in: query
 *         name: page
 *         required: true
 *         schema: { type: integer, minimum: 1, example: 1 }
 *         description: 1-based page number
 *       - in: query
 *         name: perPage
 *         required: true
 *         schema: { type: integer, minimum: 1, example: 10 }
 *     responses:
 *       200:
 *         description: One page of users
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/UserList'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       400:
 *         $ref: '#/components/responses/InvalidToken'
 */
userRouter.get('/users', protectRoute, userController.getAllUsers)

/**
 * @openapi
 * /user/{id}:
 *   get:
 *     summary: Fetch one user by id
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: Mongo ObjectId
 *     responses:
 *       200:
 *         description: The user, or `null` when no such id exists
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       400:
 *         $ref: '#/components/responses/InvalidToken'
 */
userRouter.get('/user/:id', protectRoute, userController.getUserById)

/**
 * @openapi
 * /user:
 *   post:
 *     summary: Register a new user
 *     description: >
 *       The only write endpoint that needs no token. The password is hashed
 *       with bcrypt and never echoed back. Broadcasts a `new user` socket event.
 *     tags: [Users]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/NewUser'
 *     responses:
 *       200:
 *         description: The created user, without its password hash
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       409:
 *         description: The name is already taken, or the insert failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/OperationError'
 */
userRouter.post('/user', userController.createUser)

/**
 * @openapi
 * /user:
 *   put:
 *     summary: Update a user
 *     description: Applies the whole body with `$set`, keyed by `id`.
 *     tags: [Users]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UserUpdate'
 *     responses:
 *       200:
 *         description: The updated user
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       400:
 *         description: The update failed, or the token is invalid
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/OperationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
userRouter.put('/user', protectRoute, userController.updateUser)

/**
 * @openapi
 * /user/{id}:
 *   delete:
 *     summary: Delete one user
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Confirmation of the deletion
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: The user with id 6a8a39 was deleted!
 *                 id: { type: string, example: 6a8a39 }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       400:
 *         $ref: '#/components/responses/InvalidToken'
 */
userRouter.delete('/user/:id', protectRoute, userController.removeUser)

/**
 * @openapi
 * /users:
 *   delete:
 *     summary: Delete every user
 *     description: >
 *       **Destructive and unfiltered** — empties the collection. Any valid
 *       token may call it.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: All users were deleted
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string, example: Users were deleted! }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       400:
 *         $ref: '#/components/responses/InvalidToken'
 */
userRouter.delete('/users', protectRoute, userController.removeAllUsers)

export default userRouter
