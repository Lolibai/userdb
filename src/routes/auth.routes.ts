import express from 'express'
import * as authController from '../controllers/auth.controller'

const authRouter = express.Router()

/**
 * @openapi
 * /login:
 *   post:
 *     summary: Exchange credentials for a token
 *     description: >
 *       Returns a JWT valid for 10 hours plus the user without its password
 *       hash. Send the token back in the `Authorization` header verbatim —
 *       there is no `Bearer ` prefix.
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Credentials'
 *     responses:
 *       200:
 *         description: The token and the caller's user record
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginResult'
 *       400:
 *         description: A field was empty, the user is unknown, or the password is wrong
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             examples:
 *               emptyField:
 *                 summary: Missing name or password
 *                 value: { errorCode: 3, message: "Provide user's name" }
 *               unknownUser:
 *                 summary: No such user
 *                 value: { errorCode: 4, message: 'User with name "ghost" doesn''t exist' }
 *               wrongPassword:
 *                 summary: Password does not match
 *                 value: { errorCode: 1, message: Invalid password }
 *       500:
 *         description: The lookup itself failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *             example: { errorCode: 5, message: Internal server error }
 */
authRouter.post('/login', authController.login)

export default authRouter
