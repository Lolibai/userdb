import express from 'express'
import * as authController from '../controllers/auth.controller'

const authRouter = express.Router()

/**
 * @typedef AuthLogin
 * @property {string} name.required
 * @property {string} password.required
 */
/**
 * This function logins user to system
 * @route POST /login
 * @group Auth - Operations about login
 * @param {AuthLogin.model} login.body.required - Login form
 * @returns {object} 200 - Token and user
 * @returns {Error}  default - Unexpected error
 */
authRouter.post('/login', authController.login)

export default authRouter
